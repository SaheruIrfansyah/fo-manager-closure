import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  BackupClosureEntry,
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from '../types/closure';
import { LIMITS } from '../utils/closureValidation';
import {
  LOCATION_PHOTO_DOC_ID,
  MAX_FILENAME_LENGTH,
} from '../utils/imageUpload';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const payloadBase = {
      displayName: (user.displayName || user.email || 'Teknisi FO').slice(0, 120),
      ...(user.email ? { email: user.email.slice(0, 180) } : {}),
      ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
    };

    if (snap.exists()) {
      await updateDoc(userRef, {
        ...payloadBase,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        ...payloadBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserTelegramChatId(uid: string): Promise<string> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return '';
    const data = snap.data();
    return typeof data.telegramChatId === 'string' ? data.telegramChatId : '';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserTelegramChatId(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      telegramChatId: chatId.trim().slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserClosures(
  uid: string,
  onData: (closures: ClosureRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = 'closures';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    orderBy('updatedAt', 'desc'),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClosureRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          ...(typeof data.timSerpo === 'string' && data.timSerpo.trim()
            ? { timSerpo: data.timSerpo.trim() }
            : {}),
          area: String(data.area ?? ''),
          location: String(data.location ?? ''),
          coordinate: String(data.coordinate ?? ''),
          sideA: String(data.sideA ?? ''),
          sideB: String(data.sideB ?? ''),
          activeCoreCount: Number(data.activeCoreCount ?? 0),
          ...(typeof data.validationStatus === 'string'
            ? { validationStatus: data.validationStatus as ClosureRecord['validationStatus'] }
            : {}),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function fetchClosureCores(
  closureId: string,
  uid: string,
): Promise<CoreConnectionRecord[]> {
  const path = `closures/${closureId}/cores`;
  try {
    const q = query(collection(db, 'closures', closureId, 'cores'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    const cores: CoreConnectionRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        closureId: String(data.closureId ?? closureId),
        ownerId: String(data.ownerId ?? uid),
        coreNumber: Number(data.coreNumber ?? 1),
        connectionType: data.connectionType as CoreConnectionRecord['connectionType'],
        tubeA: data.tubeA as CoreConnectionRecord['tubeA'],
        coreA: data.coreA as CoreConnectionRecord['coreA'],
        tubeB: data.tubeB as CoreConnectionRecord['tubeB'],
        coreB: data.coreB as CoreConnectionRecord['coreB'],
        serviceDescription: String(data.serviceDescription ?? ''),
        servicePairId: String(data.servicePairId ?? ''),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });
    return cores.sort((a, b) => a.coreNumber - b.coreNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchClosureLocationPhoto(
  closureId: string,
  uid: string,
): Promise<LocationPhotoAttachment | null> {
  const path = `closures/${closureId}/attachments`;
  try {
    const q = query(
      collection(db, 'closures', closureId, 'attachments'),
      where('ownerId', '==', uid),
    );
    const snap = await getDocs(q);
    const match = snap.docs.find((d) => d.id === LOCATION_PHOTO_DOC_ID) ?? snap.docs[0];
    if (!match) return null;
    const data = match.data();
    return {
      id: String(data.id ?? match.id),
      closureId: String(data.closureId ?? closureId),
      ownerId: String(data.ownerId ?? uid),
      fileName: String(data.fileName ?? 'lokasi.jpg'),
      mimeType: data.mimeType as LocationPhotoAttachment['mimeType'],
      dataUrl: String(data.dataUrl ?? ''),
      sizeBytes: Number(data.sizeBytes ?? 0),
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClosureWithCores(
  uid: string,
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
  cores: readonly CoreConnectionRecord[],
  isUpdate: boolean,
  locationPhoto?: LocationPhotoAttachment | null,
): Promise<void> {
  const closurePath = `closures/${closureData.id}`;
  try {
    const batch = writeBatch(db);
    const closureRef = doc(db, 'closures', closureData.id);

    const timSerpoClean = (closureData.timSerpo || '').trim().slice(0, LIMITS.TIM_SERPO_MAX);
    const sanitizedHeader = {
      ...(timSerpoClean || isUpdate ? { timSerpo: timSerpoClean } : {}),
      area: closureData.area.trim().slice(0, LIMITS.AREA_MAX),
      location: closureData.location.trim().slice(0, LIMITS.LOCATION_MAX),
      coordinate: closureData.coordinate.trim().slice(0, LIMITS.COORDINATE_MAX),
      sideA: closureData.sideA.trim().slice(0, LIMITS.SIDE_MAX),
      sideB: closureData.sideB.trim().slice(0, LIMITS.SIDE_MAX),
      activeCoreCount: Math.max(
        LIMITS.MIN_CORES,
        Math.min(LIMITS.MAX_CORES, Math.floor(closureData.activeCoreCount)),
      ),
      ...(closureData.validationStatus ? { validationStatus: closureData.validationStatus } : {}),
    };

    if (isUpdate) {
      batch.update(closureRef, {
        ...sanitizedHeader,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(closureRef, {
        id: closureData.id,
        ownerId: uid,
        ...sanitizedHeader,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const existingCoreIds = new Set<string>();
    let existingAttachmentExists = false;
    if (isUpdate) {
      const [existingSnap, existingAttachmentsSnap] = await Promise.all([
        getDocs(query(collection(db, 'closures', closureData.id, 'cores'), where('ownerId', '==', uid))),
        getDocs(query(collection(db, 'closures', closureData.id, 'attachments'), where('ownerId', '==', uid))),
      ]);
      existingSnap.docs.forEach((d) => existingCoreIds.add(d.id));
      existingAttachmentExists = existingAttachmentsSnap.docs.some(
        (d) => d.id === LOCATION_PHOTO_DOC_ID,
      );
    }

    const nextCoreIds = new Set<string>();
    for (const core of cores) {
      const coreId = core.id || `core_${core.coreNumber}`;
      nextCoreIds.add(coreId);
      const coreRef = doc(db, 'closures', closureData.id, 'cores', coreId);

      const coreFields = {
        coreNumber: core.coreNumber,
        connectionType: core.connectionType,
        tubeA: core.tubeA,
        coreA: core.coreA,
        tubeB: core.tubeB,
        coreB: core.coreB,
        serviceDescription: core.serviceDescription.trim().slice(0, LIMITS.SERVICE_MAX),
        servicePairId: (core.servicePairId || '').trim().slice(0, LIMITS.SERVICE_PAIR_ID_MAX),
        updatedAt: serverTimestamp(),
      };

      if (existingCoreIds.has(coreId)) {
        batch.update(coreRef, coreFields);
      } else {
        batch.set(coreRef, {
          id: coreId,
          closureId: closureData.id,
          ownerId: uid,
          ...coreFields,
        });
      }
    }

    for (const staleId of existingCoreIds) {
      if (!nextCoreIds.has(staleId)) {
        batch.delete(doc(db, 'closures', closureData.id, 'cores', staleId));
      }
    }

    if (locationPhoto !== undefined) {
      const attachmentRef = doc(
        db,
        'closures',
        closureData.id,
        'attachments',
        LOCATION_PHOTO_DOC_ID,
      );
      if (locationPhoto) {
        const attachmentFields = {
          fileName: locationPhoto.fileName.trim().slice(0, MAX_FILENAME_LENGTH) || 'lokasi.jpg',
          mimeType: locationPhoto.mimeType,
          dataUrl: locationPhoto.dataUrl,
          sizeBytes: Math.max(1, Math.min(350_000, Math.round(locationPhoto.sizeBytes))),
          updatedAt: serverTimestamp(),
        };
        if (existingAttachmentExists) {
          batch.update(attachmentRef, attachmentFields);
        } else {
          batch.set(attachmentRef, {
            id: LOCATION_PHOTO_DOC_ID,
            closureId: closureData.id,
            ownerId: uid,
            ...attachmentFields,
          });
        }
      } else if (existingAttachmentExists) {
        batch.delete(attachmentRef);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, closurePath);
  }
}

export async function deleteClosureWithCores(closureId: string, uid: string): Promise<void> {
  const path = `closures/${closureId}`;
  try {
    const [coresSnap, attachmentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'closures', closureId, 'cores'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'closures', closureId, 'attachments'), where('ownerId', '==', uid))),
    ]);
    const batch = writeBatch(db);
    coresSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    attachmentsSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    batch.delete(doc(db, 'closures', closureId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function exportAllClosuresWithCores(
  closures: readonly ClosureRecord[],
  uid: string,
): Promise<BackupClosureEntry[]> {
  const results: BackupClosureEntry[] = [];
  for (const closure of closures) {
    const [cores, locationPhoto] = await Promise.all([
      fetchClosureCores(closure.id, uid),
      fetchClosureLocationPhoto(closure.id, uid),
    ]);
    const { cores: _omit, ...header } = closure;
    results.push({ closure: header, cores, locationPhoto });
  }
  return results;
}
