import { Santri, NilaiSantri, RaportSettings } from '../types';

const DELETED_SANTRI_STORAGE_KEY = 'alhikmah_deleted_santri_ids';

function parseTimestamp(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function getDeletedSantriMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DELETED_SANTRI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, string>;
      }
    }
  } catch (e) {}
  return {};
}

export function markSantriDeleted(ids: string[]): void {
  if (!ids || ids.length === 0) return;
  try {
    const map = getDeletedSantriMap();
    const now = new Date().toISOString();
    ids.forEach((id) => {
      if (id) map[id] = now;
    });
    localStorage.setItem(DELETED_SANTRI_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {}
}

export function unmarkSantriDeleted(ids: string[]): void {
  if (!ids || ids.length === 0) return;
  try {
    const map = getDeletedSantriMap();
    let changed = false;
    ids.forEach((id) => {
      if (id && map[id]) {
        delete map[id];
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(DELETED_SANTRI_STORAGE_KEY, JSON.stringify(map));
    }
  } catch (e) {}
}

/**
 * Merges incoming santri list (from /api/sync-all or Firestore) with current local list
 * so newer local edits or additions are NEVER overwritten or erased on reload.
 */
export function mergeSantriLists(
  currentList: Santri[],
  incomingList: Santri[]
): Santri[] {
  if (!Array.isArray(incomingList) || incomingList.length === 0) {
    return currentList;
  }

  const deletedMap = getDeletedSantriMap();
  const byId = new Map<string, Santri>();

  currentList.forEach((s) => {
    if (s && s.id) {
      byId.set(s.id, s);
    }
  });

  incomingList.forEach((inc) => {
    if (!inc || !inc.id) return;

    const deletedAt = parseTimestamp(deletedMap[inc.id]);
    const incTime = parseTimestamp(inc.updatedAt);

    // Prevent stale server/cloud snapshots from resurrecting deliberately deleted santri
    if (deletedAt > 0 && incTime <= deletedAt) {
      return;
    }

    const existing = byId.get(inc.id);
    if (!existing) {
      byId.set(inc.id, inc);
      return;
    }

    const curTime = parseTimestamp(existing.updatedAt);
    if (incTime > curTime) {
      byId.set(inc.id, inc);
    }
  });

  return Array.from(byId.values());
}

/**
 * Merges incoming nilaiMap (from /api/sync-all or Firestore) with current local nilaiMap
 * by comparing per-student updatedAt timestamps, never dropping students or overwriting newer edits.
 */
export function mergeNilaiMaps(
  currentMap: Record<string, NilaiSantri>,
  incomingMap: Record<string, NilaiSantri>
): Record<string, NilaiSantri> {
  if (!incomingMap || typeof incomingMap !== 'object') {
    return currentMap;
  }

  const merged: Record<string, NilaiSantri> = { ...currentMap };

  Object.entries(incomingMap).forEach(([santriId, inc]) => {
    if (!inc || typeof inc !== 'object') return;
    const cur = merged[santriId];
    if (!cur) {
      merged[santriId] = inc;
      return;
    }

    const curTime = parseTimestamp(cur.updatedAt);
    const incTime = parseTimestamp(inc.updatedAt);

    if (incTime > curTime) {
      merged[santriId] = inc;
    }
  });

  return merged;
}

/**
 * Merges per-Wali-Kelas settings by updatedAt timestamp so local changes are never overwritten
 * by older or legacy (timestamp-less) snapshots on reload.
 */
export function mergeWaliSettings(
  current: RaportSettings,
  incoming: Partial<RaportSettings>
): RaportSettings {
  if (!incoming || typeof incoming !== 'object') return current;

  const curTime = parseTimestamp(current.updatedAt);
  const incTime = parseTimestamp(incoming.updatedAt);

  if (curTime > 0 && curTime >= incTime) {
    // Current local settings are newer (or incoming lacks an updatedAt timestamp); keep current values
    return {
      ...incoming,
      ...current,
      logoUrl: current.customLogoByWali
        ? (current.logoUrl ?? '')
        : current.logoUrl || incoming.logoUrl || '',
    } as RaportSettings;
  }

  // If neither has updatedAt, still keep local customized fields if current.waliCustomized is set
  if (curTime === 0 && incTime === 0 && current.waliCustomized) {
    return {
      ...incoming,
      ...current,
      logoUrl: current.customLogoByWali
        ? (current.logoUrl ?? '')
        : current.logoUrl || incoming.logoUrl || '',
    } as RaportSettings;
  }

  return {
    ...current,
    ...incoming,
    logoUrl: incoming.customLogoByWali
      ? (incoming.logoUrl ?? '')
      : current.customLogoByWali
      ? (current.logoUrl ?? '')
      : incoming.logoUrl || current.logoUrl || '',
  };
}

/**
 * Merges global school settings by updatedAt timestamp so saved Admin/default settings
 * are never overwritten by stale server INITIAL_SETTINGS or older Firestore docs.
 */
export function mergeGlobalSettings(
  current: RaportSettings,
  incoming: Partial<RaportSettings>
): RaportSettings {
  if (!incoming || typeof incoming !== 'object') return current;

  const curTime = parseTimestamp(current.updatedAt);
  const incTime = parseTimestamp(incoming.updatedAt);

  if (curTime > 0 && curTime >= incTime) {
    return {
      ...incoming,
      ...current,
    } as RaportSettings;
  }

  return {
    ...current,
    ...incoming,
  };
}
