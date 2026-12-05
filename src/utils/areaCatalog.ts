import type { ClosureRecord } from '../types/closure';

export const DEFAULT_TIM_SERPO_AREAS: Record<string, readonly string[]> = {
  Ketapang: [
    'Pesaguan - Kendawangan',
    'Ketapang - Pesaguan',
    'Siduk - N Sandai',
    'Ketapang - Siduk',
  ],
};

export function collapseWhitespace(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function normalizeTimSerpoName(raw: string): string {
  return collapseWhitespace(raw);
}

export function normalizeAreaName(raw: string): string {
  const collapsed = collapseWhitespace(raw);
  if (!collapsed) return '';
  return collapsed.replace(/\s+-\s+/g, ' - ');
}

export function resolveCanonicalName(raw: string, candidates: readonly string[]): string {
  const normalized = collapseWhitespace(raw);
  if (!normalized) return '';
  const lower = normalized.toLowerCase();
  const match = candidates.find((item) => item.toLowerCase() === lower);
  return match ?? normalized;
}

export function deriveSidesFromArea(area: string): { sideA: string; sideB: string } | null {
  const normalized = normalizeAreaName(area);
  if (!normalized) return null;
  const separatorMatch = normalized.match(/^(.+?)\s+(?:-|→|\/)\s+(.+)$/);
  if (!separatorMatch) return null;
  const left = collapseWhitespace(separatorMatch[1]).toUpperCase();
  const right = collapseWhitespace(separatorMatch[2]).toUpperCase();
  if (!left || !right) return null;
  return { sideA: left, sideB: right };
}

export interface TimSerpoDirectory {
  timSerpoList: string[];
  areasByTimSerpo: Record<string, string[]>;
  allAreas: string[];
}

export function buildTimSerpoDirectory(
  closures: readonly Pick<ClosureRecord, 'timSerpo' | 'area'>[],
): TimSerpoDirectory {
  const canonicalTimMap = new Map<string, string>();
  const areaMapsByTim = new Map<string, Map<string, string>>();
  const globalAreaMap = new Map<string, string>();

  const ensureTimKey = (rawTim: string): string => {
    const clean = normalizeTimSerpoName(rawTim);
    const key = clean.toLowerCase();
    const existing = canonicalTimMap.get(key);
    if (existing) return existing;
    canonicalTimMap.set(key, clean);
    areaMapsByTim.set(key, new Map<string, string>());
    return clean;
  };

  const registerArea = (timName: string | null, rawArea: string) => {
    const cleanArea = normalizeAreaName(rawArea);
    if (!cleanArea) return;
    const areaKey = cleanArea.toLowerCase();
    if (!globalAreaMap.has(areaKey)) {
      globalAreaMap.set(areaKey, cleanArea);
    }
    const canonicalArea = globalAreaMap.get(areaKey) ?? cleanArea;
    if (timName) {
      const timKey = timName.toLowerCase();
      const map = areaMapsByTim.get(timKey);
      if (map && !map.has(areaKey)) {
        map.set(areaKey, canonicalArea);
      }
    }
  };

  for (const [timName, presetAreas] of Object.entries(DEFAULT_TIM_SERPO_AREAS)) {
    const canonicalTim = ensureTimKey(timName);
    for (const area of presetAreas) {
      registerArea(canonicalTim, area);
    }
  }

  for (const closure of closures) {
    const rawTim = normalizeTimSerpoName(closure.timSerpo || '');
    const canonicalTim = rawTim ? ensureTimKey(rawTim) : null;
    registerArea(canonicalTim, closure.area);
  }

  const timSerpoList = Array.from(canonicalTimMap.values()).sort((a, b) =>
    a.localeCompare(b, 'id'),
  );

  const areasByTimSerpo: Record<string, string[]> = {};
  for (const timName of timSerpoList) {
    const map = areaMapsByTim.get(timName.toLowerCase());
    areasByTimSerpo[timName] = map ? Array.from(map.values()) : [];
  }

  const allAreas = Array.from(globalAreaMap.values());

  return {
    timSerpoList,
    areasByTimSerpo,
    allAreas,
  };
}

export function getAreaOptionsForTimSerpo(
  directory: TimSerpoDirectory,
  timSerpo: string,
): { primaryAreas: string[]; otherAreas: string[] } {
  const cleanTim = normalizeTimSerpoName(timSerpo);
  if (!cleanTim) {
    return {
      primaryAreas: directory.allAreas,
      otherAreas: [],
    };
  }

  const matchedTim = directory.timSerpoList.find(
    (item) => item.toLowerCase() === cleanTim.toLowerCase(),
  );
  const primaryAreas = matchedTim ? directory.areasByTimSerpo[matchedTim] ?? [] : [];
  const primaryKeys = new Set(primaryAreas.map((a) => a.toLowerCase()));
  const otherAreas = directory.allAreas.filter((a) => !primaryKeys.has(a.toLowerCase()));

  return { primaryAreas, otherAreas };
}

export interface TimSerpoClosureGroup {
  timSerpoKey: string;
  timSerpoLabel: string;
  hasTimSerpo: boolean;
  items: ClosureRecord[];
}

export function groupClosuresByTimSerpo(
  closures: readonly ClosureRecord[],
): TimSerpoClosureGroup[] {
  const defaultTimByLower = new Map<string, string>(
    Object.keys(DEFAULT_TIM_SERPO_AREAS).map((name) => [name.toLowerCase(), name]),
  );
  const groups = new Map<string, TimSerpoClosureGroup>();

  for (const item of closures) {
    const cleanTim = normalizeTimSerpoName(item.timSerpo || '');
    const key = cleanTim ? cleanTim.toLowerCase() : '__unassigned__';
    const canonicalLabel = cleanTim ? defaultTimByLower.get(key) ?? cleanTim : 'Tanpa Tim Serpo';
    let group = groups.get(key);
    if (!group) {
      group = {
        timSerpoKey: key,
        timSerpoLabel: canonicalLabel,
        hasTimSerpo: Boolean(cleanTim),
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.hasTimSerpo !== b.hasTimSerpo) {
      return a.hasTimSerpo ? -1 : 1;
    }
    return a.timSerpoLabel.localeCompare(b.timSerpoLabel, 'id');
  });
}

export interface SavedAreaSummary {
  areaKey: string;
  areaLabel: string;
  timSerpoLabel: string;
  closureCount: number;
  totalCores: number;
}

export interface SavedTimSerpoAreaGroup {
  timSerpoKey: string;
  timSerpoLabel: string;
  hasTimSerpo: boolean;
  areas: SavedAreaSummary[];
}

export function buildSavedAreaGroups(
  closures: readonly ClosureRecord[],
): SavedTimSerpoAreaGroup[] {
  const presetAreaByLower = new Map<string, string>();
  const presetTimByLower = new Map<string, string>();
  for (const [timName, areas] of Object.entries(DEFAULT_TIM_SERPO_AREAS)) {
    presetTimByLower.set(timName.toLowerCase(), timName);
    for (const area of areas) {
      presetAreaByLower.set(normalizeAreaName(area).toLowerCase(), normalizeAreaName(area));
    }
  }

  const timGroups = new Map<
    string,
    {
      timSerpoKey: string;
      timSerpoLabel: string;
      hasTimSerpo: boolean;
      areasMap: Map<string, SavedAreaSummary>;
    }
  >();

  for (const item of closures) {
    const cleanArea = normalizeAreaName(item.area);
    if (!cleanArea) continue;
    const areaKey = cleanArea.toLowerCase();
    const areaLabel = presetAreaByLower.get(areaKey) ?? cleanArea;

    const cleanTim = normalizeTimSerpoName(item.timSerpo || '');
    const timKey = cleanTim ? cleanTim.toLowerCase() : '__unassigned__';
    const timLabel = cleanTim ? presetTimByLower.get(timKey) ?? cleanTim : 'Tanpa Tim Serpo';

    let timGroup = timGroups.get(timKey);
    if (!timGroup) {
      timGroup = {
        timSerpoKey: timKey,
        timSerpoLabel: timLabel,
        hasTimSerpo: Boolean(cleanTim),
        areasMap: new Map<string, SavedAreaSummary>(),
      };
      timGroups.set(timKey, timGroup);
    }

    const existing = timGroup.areasMap.get(areaKey);
    if (existing) {
      existing.closureCount += 1;
      existing.totalCores += item.activeCoreCount || 0;
    } else {
      timGroup.areasMap.set(areaKey, {
        areaKey,
        areaLabel,
        timSerpoLabel: timLabel,
        closureCount: 1,
        totalCores: item.activeCoreCount || 0,
      });
    }
  }

  return Array.from(timGroups.values())
    .sort((a, b) => {
      if (a.hasTimSerpo !== b.hasTimSerpo) {
        return a.hasTimSerpo ? -1 : 1;
      }
      return a.timSerpoLabel.localeCompare(b.timSerpoLabel, 'id');
    })
    .map((group) => ({
      timSerpoKey: group.timSerpoKey,
      timSerpoLabel: group.timSerpoLabel,
      hasTimSerpo: group.hasTimSerpo,
      areas: Array.from(group.areasMap.values()).sort((a, b) =>
        a.areaLabel.localeCompare(b.areaLabel, 'id'),
      ),
    }));
}

export function filterClosuresBySelection(
  closures: readonly ClosureRecord[],
  selectedTimSerpoKey: string,
  selectedAreaKey: string,
  queryText: string,
): ClosureRecord[] {
  const q = queryText.trim().toLowerCase();
  return closures.filter((c) => {
    const cleanTimKey = normalizeTimSerpoName(c.timSerpo || '').toLowerCase() || '__unassigned__';
    const cleanAreaKey = normalizeAreaName(c.area).toLowerCase();

    if (selectedTimSerpoKey !== 'ALL' && cleanTimKey !== selectedTimSerpoKey) {
      return false;
    }
    if (selectedAreaKey !== 'ALL' && cleanAreaKey !== selectedAreaKey) {
      return false;
    }
    if (!q) return true;
    return (
      (c.timSerpo || '').toLowerCase().includes(q) ||
      c.area.toLowerCase().includes(q) ||
      c.location.toLowerCase().includes(q) ||
      c.sideA.toLowerCase().includes(q) ||
      c.sideB.toLowerCase().includes(q) ||
      c.coordinate.toLowerCase().includes(q)
    );
  });
}

