import { AppUser, Santri } from '../types';

/**
 * Returns the assigned class name for a user (if any).
 */
export function getUserAssignedClass(
  user?: AppUser | null,
  fallbackClass?: string
): string {
  return (
    user?.kelasAkses ||
    user?.assignedClass ||
    fallbackClass ||
    ''
  ).trim();
}

/**
 * Normalizes username for consistent ownership matching across devices.
 */
export function normalizeOwnerUsername(user?: AppUser | null): string {
  return (user?.username || '').trim().toLowerCase();
}

/**
 * Checks whether a Santri record belongs to the given Wali Kelas account.
 * - If the record has explicit uploader metadata (waliKelasId / waliKelasUsername / uploadedBy),
 *   it belongs ONLY to that matching Wali Kelas account.
 * - For legacy records created before ownership tracking, falls back strictly to matching
 *   the Wali Kelas's assigned class.
 */
export function doesSantriBelongToWaliKelas(
  santri: Santri,
  user?: AppUser | null
): boolean {
  if (!user || user.role !== 'walikelas') return true;

  const myId = (user.id || '').trim();
  const myUsername = normalizeOwnerUsername(user);
  const myClass = getUserAssignedClass(user).toLowerCase();

  const ownerId = (santri.waliKelasId || '').trim();
  const ownerUsername = (
    santri.waliKelasUsername ||
    santri.uploadedBy ||
    ''
  )
    .trim()
    .toLowerCase();

  if (ownerId || ownerUsername) {
    return (
      (Boolean(myId) && ownerId === myId) ||
      (Boolean(myUsername) && ownerUsername === myUsername)
    );
  }

  // Legacy data fallback: match strictly by assigned class
  if (myClass) {
    return (santri.kelasSaatIni || '').trim().toLowerCase() === myClass;
  }

  return false;
}

/**
 * Filters the global santriList according to the logged-in user's role:
 * - Admin & Guru see all santri (across classes).
 * - Wali Kelas sees ONLY their own uploaded/assigned santri.
 */
export function filterSantriForUser(
  allSantri: Santri[],
  user?: AppUser | null
): Santri[] {
  if (!user) return [];
  if (user.role === 'admin' || user.role === 'guru') {
    return allSantri;
  }
  return allSantri.filter((s) => doesSantriBelongToWaliKelas(s, user));
}

/**
 * Stamps ownership metadata onto a Santri record for the current user.
 */
export function stampSantriWithOwner(
  santri: Santri,
  user?: AppUser | null,
  fallbackClass?: string
): Santri {
  if (!user || user.role !== 'walikelas') {
    return santri;
  }

  const ownerUsername = normalizeOwnerUsername(user);
  const defaultClass = getUserAssignedClass(user, fallbackClass);

  return {
    ...santri,
    kelasSaatIni: (santri.kelasSaatIni || defaultClass).trim(),
    waliKelasId: santri.waliKelasId || user.id,
    waliKelasUsername: santri.waliKelasUsername || ownerUsername,
    uploadedBy: santri.uploadedBy || ownerUsername,
  };
}

/**
 * Merges newly imported santri into the global santriList while isolating each Wali Kelas.
 * - Other Wali Kelas's santri are ALWAYS preserved untouched.
 * - For the current Wali Kelas:
 *   - 'replace' mode replaces only this Wali Kelas's own santri with the new upload.
 *   - 'append' mode keeps existing santri for this Wali Kelas and appends the new ones.
 */
export function mergeImportedSantriForUser(
  existingAllSantri: Santri[],
  importedSantri: Santri[],
  user?: AppUser | null,
  mode: 'replace' | 'append' = 'replace',
  fallbackClass?: string
): Santri[] {
  if (!user || user.role !== 'walikelas') {
    if (mode === 'append') {
      const existingIds = new Set(existingAllSantri.map((s) => s.id));
      const newOnes = importedSantri.filter((s) => !existingIds.has(s.id));
      return [...existingAllSantri, ...newOnes];
    }
    return importedSantri;
  }

  const ownerUsername = normalizeOwnerUsername(user);
  const stampedImported = importedSantri.map((s, idx) => {
    const stamped = stampSantriWithOwner(s, user, fallbackClass);
    return {
      ...stamped,
      id:
        stamped.id && stamped.id.includes(ownerUsername || user.id)
          ? stamped.id
          : `santri-${ownerUsername || user.id}-${Date.now()}-${idx}`,
      waliKelasId: user.id,
      waliKelasUsername: ownerUsername,
      uploadedBy: ownerUsername,
    };
  });

  const otherWaliSantri = existingAllSantri.filter(
    (s) => !doesSantriBelongToWaliKelas(s, user)
  );

  if (mode === 'append') {
    const ownExisting = existingAllSantri.filter((s) =>
      doesSantriBelongToWaliKelas(s, user)
    );
    return [...otherWaliSantri, ...ownExisting, ...stampedImported];
  }

  return [...otherWaliSantri, ...stampedImported];
}
