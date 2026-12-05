import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Cable,
  FolderOpen,
  LayoutDashboard,
  Menu,
  PlusSquare,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  deleteClosureWithCores,
  exportAllClosuresWithCores,
  fetchClosureCores,
  fetchClosureLocationPhoto,
  fetchUserTelegramChatId,
  saveClosureWithCores,
  saveUserTelegramChatId,
  subscribeUserClosures,
  syncUserProfile,
} from './services/closureStore';
import type {
  BackupClosureEntry,
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from './types/closure';
import { downloadClosureExcel } from './utils/excelExport';
import { AuthGate } from './components/AuthGate';
import { ClosureEditorView } from './components/ClosureEditorView';
import { DashboardView } from './components/DashboardView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OpenRecordsView } from './components/OpenRecordsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SearchDocumentationView } from './components/SearchDocumentationView';
import { SettingsView } from './components/SettingsView';

type NavSection = 'dashboard' | 'new' | 'records' | 'search' | 'settings';

const AUTOSTART_STORAGE_KEY = 'fo_closure_autostart_v1';

interface LocalAutostartStore {
  closures: ClosureRecord[];
  coresByClosure: Record<string, CoreConnectionRecord[]>;
  photosByClosure?: Record<string, LocationPhotoAttachment | null>;
  telegramChatId?: string;
}

function readAutostartStore(): LocalAutostartStore {
  try {
    const raw = localStorage.getItem(AUTOSTART_STORAGE_KEY);
    if (!raw) return { closures: [], coresByClosure: {}, photosByClosure: {}, telegramChatId: '' };
    const parsed = JSON.parse(raw) as LocalAutostartStore;
    return {
      closures: Array.isArray(parsed.closures) ? parsed.closures : [],
      coresByClosure:
        parsed.coresByClosure && typeof parsed.coresByClosure === 'object'
          ? parsed.coresByClosure
          : {},
      photosByClosure:
        parsed.photosByClosure && typeof parsed.photosByClosure === 'object'
          ? parsed.photosByClosure
          : {},
      telegramChatId: typeof parsed.telegramChatId === 'string' ? parsed.telegramChatId : '',
    };
  } catch {
    return { closures: [], coresByClosure: {}, photosByClosure: {}, telegramChatId: '' };
  }
}

function writeAutostartStore(store: LocalAutostartStore): void {
  localStorage.setItem(AUTOSTART_STORAGE_KEY, JSON.stringify(store));
}

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [authReady, setAuthReady] = useState(isAutostart);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [closures, setClosures] = useState<ClosureRecord[]>([]);
  const [loadingClosures, setLoadingClosures] = useState(!isAutostart);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [selectedClosure, setSelectedClosure] = useState<ClosureRecord | null>(null);
  const [selectedCores, setSelectedCores] = useState<CoreConnectionRecord[]>([]);
  const [selectedLocationPhoto, setSelectedLocationPhoto] =
    useState<LocationPhotoAttachment | null>(null);
  const [loadingCores, setLoadingCores] = useState(false);

  const [editingClosure, setEditingClosure] = useState<ClosureRecord | null>(null);
  const [editingCores, setEditingCores] = useState<CoreConnectionRecord[]>([]);
  const [editingLocationPhoto, setEditingLocationPhoto] =
    useState<LocationPhotoAttachment | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  const [searchShortcutQuery, setSearchShortcutQuery] = useState('');
  const [defaultTelegramChatId, setDefaultTelegramChatId] = useState('');

  const activeOwnerId = isAutostart ? 'autostart_user' : user?.uid || '';

  useEffect(() => {
    if (isAutostart) {
      const store = readAutostartStore();
      setClosures(store.closures);
      setDefaultTelegramChatId(store.telegramChatId || '');
      setLoadingClosures(false);
      return;
    }

    testFirestoreConnection();

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
          const savedChatId = await fetchUserTelegramChatId(nextUser.uid);
          setDefaultTelegramChatId(savedChatId);
        } catch (err) {
          setGlobalError(
            err instanceof Error ? err.message : 'Gagal menyinkronkan profil pengguna.',
          );
        }
      } else {
        setClosures([]);
        setDefaultTelegramChatId('');
        setLoadingClosures(false);
      }
    });

    return () => unsubAuth();
  }, [isAutostart]);

  useEffect(() => {
    if (isAutostart || !user) return;
    setLoadingClosures(true);
    const unsub = subscribeUserClosures(
      user.uid,
      (items) => {
        setClosures(items);
        setLoadingClosures(false);
        setGlobalError(null);
      },
      (err) => {
        setLoadingClosures(false);
        setGlobalError(err.message);
      },
    );
    return () => unsub();
  }, [isAutostart, user]);

  const loadCoresForClosure = useCallback(
    async (closureId: string): Promise<CoreConnectionRecord[]> => {
      if (isAutostart) {
        const store = readAutostartStore();
        return store.coresByClosure[closureId] || [];
      }
      if (!user) return [];
      return fetchClosureCores(closureId, user.uid);
    },
    [isAutostart, user],
  );

  const loadLocationPhotoForClosure = useCallback(
    async (closureId: string): Promise<LocationPhotoAttachment | null> => {
      if (isAutostart) {
        const store = readAutostartStore();
        return store.photosByClosure?.[closureId] ?? null;
      }
      if (!user) return null;
      return fetchClosureLocationPhoto(closureId, user.uid);
    },
    [isAutostart, user],
  );

  const handleSignInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      const msg = raw.includes('auth/unauthorized-domain')
        ? 'Domain ini belum didaftarkan di Firebase Console (Authentication → Settings → Authorized domains). Tambahkan domain situs Anda agar Login Google diizinkan.'
        : raw;
      setAuthError(msg);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedClosure(null);
    setEditingClosure(null);
    setActiveNav('dashboard');
  };

  const handleNavigate = (section: NavSection) => {
    setActiveNav(section);
    setMobileMenuOpen(false);
    if (section === 'new') {
      setEditingClosure(null);
      setEditingCores([]);
      setEditingLocationPhoto(null);
      setEditorKey((k) => k + 1);
    }
    if (section !== 'records') {
      setSelectedClosure(null);
      setSelectedLocationPhoto(null);
    }
  };

  const handleSaveClosure = async (
    closureData: {
      id: string;
      timSerpo?: string;
      area: string;
      location: string;
      coordinate: string;
      sideA: string;
      sideB: string;
      activeCoreCount: number;
      validationStatus?: ClosureRecord['validationStatus'];
    },
    cores: CoreConnectionRecord[],
    isUpdate: boolean,
    locationPhoto: LocationPhotoAttachment | null,
  ) => {
    if (isAutostart) {
      const store = readAutostartStore();
      const nowIso = new Date().toISOString();
      const existing = store.closures.find((c) => c.id === closureData.id);
      const savedHeader: ClosureRecord = {
        ...closureData,
        ownerId: activeOwnerId,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      const shouldUpdate = isUpdate || Boolean(existing);
      const nextClosures = shouldUpdate
        ? store.closures.map((c) => (c.id === closureData.id ? savedHeader : c))
        : [savedHeader, ...store.closures];
      const nextPhotos = { ...(store.photosByClosure || {}) };
      if (locationPhoto) {
        nextPhotos[closureData.id] = locationPhoto;
      } else {
        delete nextPhotos[closureData.id];
      }
      const nextStore: LocalAutostartStore = {
        closures: nextClosures,
        coresByClosure: {
          ...store.coresByClosure,
          [closureData.id]: cores,
        },
        photosByClosure: nextPhotos,
        telegramChatId: store.telegramChatId || '',
      };
      writeAutostartStore(nextStore);
      setClosures(nextClosures);
      if (isUpdate) {
        setEditingClosure(savedHeader);
        setEditingCores(cores);
        setEditingLocationPhoto(locationPhoto);
      }
      return;
    }

    if (!user) throw new Error('Anda harus masuk terlebih dahulu.');
    await saveClosureWithCores(user.uid, closureData, cores, isUpdate, locationPhoto);
  };

  const handleOpenClosure = async (closure: ClosureRecord) => {
    setSelectedClosure(closure);
    setSelectedLocationPhoto(null);
    setActiveNav('records');
    setMobileMenuOpen(false);
    setLoadingCores(true);
    try {
      const [cores, photo] = await Promise.all([
        loadCoresForClosure(closure.id),
        loadLocationPhotoForClosure(closure.id),
      ]);
      setSelectedCores(cores);
      setSelectedLocationPhoto(photo);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Gagal memuat data core.');
    } finally {
      setLoadingCores(false);
    }
  };

  const handleEditClosure = async (closure: ClosureRecord) => {
    setLoadingCores(true);
    try {
      const [cores, photo] = await Promise.all([
        loadCoresForClosure(closure.id),
        loadLocationPhotoForClosure(closure.id),
      ]);
      setEditingClosure(closure);
      setEditingCores(cores);
      setEditingLocationPhoto(photo);
      setEditorKey((k) => k + 1);
      setSelectedClosure(null);
      setSelectedLocationPhoto(null);
      setActiveNav('new');
      setMobileMenuOpen(false);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Gagal memuat data untuk diedit.');
    } finally {
      setLoadingCores(false);
    }
  };

  const handleDeleteClosure = async (closure: ClosureRecord) => {
    if (isAutostart) {
      const store = readAutostartStore();
      const nextClosures = store.closures.filter((c) => c.id !== closure.id);
      const { [closure.id]: _removed, ...restCores } = store.coresByClosure;
      const nextPhotos = { ...(store.photosByClosure || {}) };
      delete nextPhotos[closure.id];
      writeAutostartStore({
        closures: nextClosures,
        coresByClosure: restCores,
        photosByClosure: nextPhotos,
        telegramChatId: store.telegramChatId || '',
      });
      setClosures(nextClosures);
      if (selectedClosure?.id === closure.id) {
        setSelectedClosure(null);
        setSelectedLocationPhoto(null);
      }
      return;
    }

    if (!user) return;
    await deleteClosureWithCores(closure.id, user.uid);
    if (selectedClosure?.id === closure.id) {
      setSelectedClosure(null);
      setSelectedLocationPhoto(null);
    }
  };

  const handleQuickDownloadExcel = async (closure: ClosureRecord) => {
    const cores = await loadCoresForClosure(closure.id);
    await downloadClosureExcel(closure, cores);
  };

  const handleExportAllBackup = async (): Promise<BackupClosureEntry[]> => {
    if (isAutostart) {
      const store = readAutostartStore();
      return store.closures.map((c) => ({
        closure: c,
        cores: store.coresByClosure[c.id] || [],
        locationPhoto: store.photosByClosure?.[c.id] ?? null,
      }));
    }
    if (!user) return [];
    return exportAllClosuresWithCores(closures, user.uid);
  };

  const handleImportEntries = async (
    entries: BackupClosureEntry[],
    _overwriteExisting: boolean,
  ) => {
    if (isAutostart) {
      const store = readAutostartStore();
      const map = new Map(store.closures.map((c) => [c.id, c]));
      const coresMap = { ...store.coresByClosure };
      const photosMap = { ...(store.photosByClosure || {}) };
      for (const entry of entries) {
        const header: ClosureRecord = {
          ...entry.closure,
          ownerId: activeOwnerId,
        };
        map.set(header.id, header);
        coresMap[header.id] = entry.cores.map((core) => ({
          ...core,
          ownerId: activeOwnerId,
          closureId: header.id,
        }));
        if (entry.locationPhoto) {
          photosMap[header.id] = {
            ...entry.locationPhoto,
            ownerId: activeOwnerId,
            closureId: header.id,
          };
        }
      }
      const nextClosures = Array.from(map.values());
      writeAutostartStore({
        closures: nextClosures,
        coresByClosure: coresMap,
        photosByClosure: photosMap,
        telegramChatId: store.telegramChatId || '',
      });
      setClosures(nextClosures);
      return;
    }

    if (!user) return;
    const existingIds = new Set(closures.map((c) => c.id));
    for (const entry of entries) {
      const isUpdate = existingIds.has(entry.closure.id);
      const photoToSave = entry.locationPhoto
        ? {
            ...entry.locationPhoto,
            ownerId: user.uid,
            closureId: entry.closure.id,
          }
        : undefined;
      await saveClosureWithCores(
        user.uid,
        {
          id: entry.closure.id,
          ...(entry.closure.timSerpo ? { timSerpo: entry.closure.timSerpo } : {}),
          area: entry.closure.area,
          location: entry.closure.location,
          coordinate: entry.closure.coordinate,
          sideA: entry.closure.sideA,
          sideB: entry.closure.sideB,
          activeCoreCount: entry.closure.activeCoreCount,
          ...(entry.closure.validationStatus
            ? { validationStatus: entry.closure.validationStatus }
            : {}),
        },
        entry.cores.map((core) => ({
          ...core,
          ownerId: user.uid,
          closureId: entry.closure.id,
        })),
        isUpdate,
        photoToSave,
      );
    }
  };

  const handleSaveDefaultTelegramChatId = async (chatId: string) => {
    const trimmed = chatId.trim();
    if (isAutostart) {
      const store = readAutostartStore();
      writeAutostartStore({
        ...store,
        telegramChatId: trimmed,
      });
      setDefaultTelegramChatId(trimmed);
      return;
    }
    if (!user) return;
    await saveUserTelegramChatId(user.uid, trimmed);
    setDefaultTelegramChatId(trimmed);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">Memuat FO Closure Manager...</p>
      </div>
    );
  }

  if (!isAutostart && !user) {
    return (
      <AuthGate
        onSignInWithGoogle={handleSignInWithGoogle}
        authError={authError}
      />
    );
  }

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'new', label: 'Closure Baru', icon: <PlusSquare className="w-4 h-4" /> },
    { id: 'records', label: 'Buka Data', icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'search', label: 'Cari Dokumentasi', icon: <Search className="w-4 h-4" /> },
    { id: 'settings', label: 'Pengaturan', icon: <Settings className="w-4 h-4" /> },
  ];

  const userDisplayName = isAutostart
    ? 'Teknisi Uji Lokal'
    : user?.displayName || user?.email || 'Teknisi FO';
  const userEmail = isAutostart ? '' : user?.email || '';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800 no-print">
        <div className="flex items-center gap-2.5">
          <Cable className="w-5 h-5 text-blue-400" />
          <span className="font-bold text-sm tracking-tight whitespace-nowrap">
            FO Closure Manager
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Tutup Menu Navigasi' : 'Buka Menu Navigasi'}
          aria-expanded={mobileMenuOpen}
          className="p-2 rounded-lg text-slate-200 hover:bg-slate-800 transition-colors"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-[53px] z-20 bg-slate-900 text-white border-b border-slate-800 p-3 space-y-1 shadow-lg no-print">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="pt-2 border-t border-slate-800">
            <PWAInstallButton variant="sidebar" />
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-slate-900 text-white border-r border-slate-800 min-h-screen sticky top-0 no-print">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center shrink-0">
            <Cable className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-base tracking-tight whitespace-nowrap">
            FO Closure Manager
          </span>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs text-slate-400">
          <PWAInstallButton variant="sidebar" />
          <div>
            <p className="font-semibold text-slate-200 truncate">{userDisplayName}</p>
            <p className="truncate mt-0.5">
              {isAutostart ? 'Mode Uji Lokal' : userEmail}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px]">
        {globalError && (
          <div
            role="alert"
            className="mb-5 px-4 py-3 text-xs font-medium text-red-900 bg-red-50 border border-red-200 rounded-lg no-print"
          >
            {globalError}
          </div>
        )}

        {activeNav === 'dashboard' && (
          <DashboardView
            closures={closures}
            loading={loadingClosures}
            onNewClosure={() => handleNavigate('new')}
            onOpenClosure={handleOpenClosure}
            onEditClosure={handleEditClosure}
            onDownloadExcel={handleQuickDownloadExcel}
            onSearchShortcut={(q) => {
              setSearchShortcutQuery(q);
              setActiveNav('search');
            }}
            onGoToRecords={() => handleNavigate('records')}
          />
        )}

        {activeNav === 'new' && (
          <ClosureEditorView
            key={`editor_${editorKey}`}
            ownerId={activeOwnerId}
            existingClosures={closures}
            initialClosure={editingClosure}
            initialCores={editingCores}
            initialLocationPhoto={editingLocationPhoto}
            onSave={handleSaveClosure}
            defaultTelegramChatId={defaultTelegramChatId}
            isAutostartMode={isAutostart}
            onSaveDefaultTelegramChatId={handleSaveDefaultTelegramChatId}
            onCancel={
              editingClosure
                ? () => {
                    setEditingClosure(null);
                    setEditingLocationPhoto(null);
                    setActiveNav('records');
                  }
                : undefined
            }
          />
        )}

        {activeNav === 'records' && (
          <OpenRecordsView
            closures={closures}
            loading={loadingClosures}
            selectedClosure={selectedClosure}
            selectedCores={selectedCores}
            selectedLocationPhoto={selectedLocationPhoto}
            loadingCores={loadingCores}
            onSelectClosure={handleOpenClosure}
            onCloseDetail={() => {
              setSelectedClosure(null);
              setSelectedLocationPhoto(null);
            }}
            onEditClosure={handleEditClosure}
            onDeleteClosure={handleDeleteClosure}
            onDownloadExcel={handleQuickDownloadExcel}
            onNewClosure={() => handleNavigate('new')}
            defaultTelegramChatId={defaultTelegramChatId}
            isAutostartMode={isAutostart}
            onSaveDefaultTelegramChatId={handleSaveDefaultTelegramChatId}
          />
        )}

        {activeNav === 'search' && (
          <SearchDocumentationView
            closures={closures}
            initialQuery={searchShortcutQuery}
            onOpenClosure={handleOpenClosure}
            onEditClosure={handleEditClosure}
            onDownloadExcel={handleQuickDownloadExcel}
          />
        )}

        {activeNav === 'settings' && (
          <SettingsView
            ownerId={activeOwnerId}
            userDisplayName={userDisplayName}
            userEmail={userEmail}
            isAutostartMode={isAutostart}
            closures={closures}
            defaultTelegramChatId={defaultTelegramChatId}
            onSaveDefaultTelegramChatId={handleSaveDefaultTelegramChatId}
            onExportAllBackup={handleExportAllBackup}
            onImportEntries={handleImportEntries}
            onSignOut={handleSignOut}
          />
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}
