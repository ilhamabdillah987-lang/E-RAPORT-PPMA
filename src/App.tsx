/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Santri,
  MataPelajaran,
  NilaiSantri,
  RaportSettings,
  AppUser,
} from './types';
import {
  DEFAULT_SANTRI_LIST,
  DEFAULT_MAPEL_LIST,
  DEFAULT_RAPORT_SETTINGS,
  DEFAULT_USERS,
  DEFAULT_NILAI_MAP,
} from './data/defaultData';
import { LoginView } from './views/LoginView';
import { InputNilaiView } from './views/InputNilaiView';
import { InputSikapView } from './views/InputSikapView';
import { InputEkstraView } from './views/InputEkstraView';
import { IdentitasSantriView } from './views/IdentitasSantriView';
import { ImportExportView } from './views/ImportExportView';
import { PrintRaportView } from './views/PrintRaportView';
import { UploadLogoView } from './views/UploadLogoView';
import { KenaikanKelulusanView } from './views/KenaikanKelulusanView';
import { SettingRaportView } from './views/SettingRaportView';
import { GoogleSheetSyncView } from './views/GoogleSheetSyncView';
import { UserManagementView } from './views/UserManagementView';
import { DownloadDataRaportView } from './views/DownloadDataRaportView';
import { PushSantriView } from './views/PushSantriView';
import {
  fetchSharedUsers,
  saveSharedUsers,
  syncFromUrlHash,
} from './services/cloudSync';
import {
  saveSingleSantriToGas,
  syncSantriToGas,
  isGasAutoSyncEnabled,
} from './services/googleSheetsGasService';
import { listenToAuthState, googleSignOut } from './services/googleAuth';
import {
  subscribeToSchoolData,
  syncSantriToFirestore,
  syncNilaiToFirestore,
  syncSettingsToFirestore,
  syncMapelToFirestore,
  syncUsersToFirestore,
  migrateInitialDataToFirestore,
  syncWaliSettingsToFirestore,
  subscribeToWaliSettings,
} from './services/firestoreSync';
import { saveAccountToFirestoreRegistry } from './services/accountAuthService';
import {
  filterSantriForUser,
  mergeImportedSantriForUser,
  stampSantriWithOwner,
  doesSantriBelongToWaliKelas,
  getUserAssignedClass,
  normalizeOwnerUsername,
} from './utils/santriOwnership';
import {
  mergeSantriLists,
  mergeNilaiMaps,
  mergeWaliSettings,
  mergeGlobalSettings,
  markSantriDeleted,
  unmarkSantriDeleted,
} from './utils/dataMerge';

import {
  PenTool,
  Users,
  FileSpreadsheet,
  Printer,
  Image as ImageIcon,
  UserCheck,
  Settings,
  Database,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  GraduationCap,
  Sparkles,
  Download,
  UserPlus,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
  Heart,
  Award,
} from 'lucide-react';

function normalizeMapelList(items: MataPelajaran[]): { list: MataPelajaran[]; changed: boolean } {
  let changed = false;
  const list = items.map((m) => {
    if (m && (m.id === 'en-3' || m.nama.trim().toLowerCase() === 'speaking')) {
      if (m.nama !== 'Six Step/ Speaking') {
        changed = true;
        return { ...m, nama: 'Six Step/ Speaking' };
      }
    }
    return m;
  });
  return { list, changed };
}

function normalizeUsersMapel(items: AppUser[]): { list: AppUser[]; changed: boolean } {
  let changed = false;
  const list = items.map((u) => {
    if (!u || !Array.isArray(u.mapelAkses)) return u;
    let userChanged = false;
    const nextAkses = u.mapelAkses.map((name) => {
      if (typeof name === 'string' && name.trim().toLowerCase() === 'speaking') {
        userChanged = true;
        return 'Six Step/ Speaking';
      }
      return name;
    });
    if (userChanged) {
      changed = true;
      return { ...u, mapelAkses: nextAkses };
    }
    return u;
  });
  return { list, changed };
}

export default function App() {
  // Persistence state
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const session =
        localStorage.getItem('alhikmah_current_user') ||
        sessionStorage.getItem('alhikmah_session_user');
      if (session && session !== 'undefined' && session !== 'null') {
        const parsed = JSON.parse(session);
        if (parsed && typeof parsed === 'object' && parsed.id && parsed.role) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Session load error:', e);
    }
    return null;
  });

  const [users, setUsers] = useState<AppUser[]>(() => {
    try {
      const saved = localStorage.getItem('alhikmah_users');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((u) => {
            if (!u) return u;
            let updated = u;
            if (
              u.fullName === 'Ustadz H. Ahmad Fauzi, S.Pd.I.' ||
              u.namaLengkap === 'Ustadz H. Ahmad Fauzi, S.Pd.I.'
            ) {
              updated = {
                ...updated,
                fullName: 'Wali Kelas',
                namaLengkap: '',
              };
            }
            if (updated.assignedClass && /\bMA\b/i.test(updated.assignedClass)) {
              updated = {
                ...updated,
                assignedClass: updated.assignedClass.replace(/\bMA\b/gi, 'SMA'),
              };
            }
            if (updated.kelasAkses && /\bMA\b/i.test(updated.kelasAkses)) {
              updated = {
                ...updated,
                kelasAkses: updated.kelasAkses.replace(/\bMA\b/gi, 'SMA'),
              };
            }
            if (Array.isArray(updated.mapelAkses)) {
              updated = {
                ...updated,
                mapelAkses: updated.mapelAkses.map((name: string) =>
                  typeof name === 'string' && name.trim().toLowerCase() === 'speaking'
                    ? 'Six Step/ Speaking'
                    : name
                ),
              };
            }
            return updated;
          });
        }
      }
    } catch (e) {
      console.error('Users load error:', e);
    }
    return DEFAULT_USERS;
  });

  const [settings, setSettings] = useState<RaportSettings>(() => {
    let base: RaportSettings = { ...DEFAULT_RAPORT_SETTINGS };
    try {
      const saved = localStorage.getItem('alhikmah_settings');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          base = { ...DEFAULT_RAPORT_SETTINGS, ...parsed };
          if (base.namaWaliKelas === 'Ustadz H. Ahmad Fauzi, S.Pd.I.') {
            base.namaWaliKelas = '';
          }
          if (base.nipWaliKelas === '19840512 201001 1 008') {
            base.nipWaliKelas = '';
          }
          if (base.namaKepalaKepesantrenan === 'KH. Syamsuddin Mahmud, Lc.') {
            base.namaKepalaKepesantrenan = '';
          }
          if (base.namaPesantren === 'PESANTREN MODERN AL-HIKMAH' || !base.namaPesantren) {
            base.namaPesantren = 'PONDOK PESANTREN MODERN AL-HIKMAH';
          }
          if (base.logoUrl === '/logo-alhikmah.svg' || base.logoUrl?.includes('viewBox="0 0 120 120"')) {
            base.logoUrl = '';
          }
          if (base.namaKelas && /\bMA\b/i.test(base.namaKelas)) {
            base.namaKelas = base.namaKelas.replace(/\bMA\b/gi, 'SMA');
          }
        }
      }

      if (currentUser?.role === 'walikelas') {
        const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
        const savedWali = waliKey ? localStorage.getItem(`alhikmah_settings_wali_${waliKey}`) : null;
        if (savedWali && savedWali !== 'undefined' && savedWali !== 'null') {
          const parsedWali = JSON.parse(savedWali);
          if (parsedWali && typeof parsedWali === 'object') {
            return {
              ...base,
              ...parsedWali,
              logoUrl: parsedWali.customLogoByWali
                ? (parsedWali.logoUrl ?? '')
                : (parsedWali.logoUrl || base.logoUrl || ''),
            };
          }
        }
        return {
          ...base,
          namaWaliKelas: currentUser.namaLengkap || currentUser.fullName || base.namaWaliKelas,
          nipWaliKelas: currentUser.nip || base.nipWaliKelas,
          namaKelas: getUserAssignedClass(currentUser, base.namaKelas),
        };
      }
    } catch (e) {
      console.error('Settings load error:', e);
    }
    return base;
  });

  const [santriList, setSantriList] = useState<Santri[]>(() => {
    try {
      const saved = localStorage.getItem('alhikmah_santri');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const sampleIds = ['santri-1', 'santri-2', 'santri-3', 'santri-4'];
          const sampleNames = ['wGW', 'Muhammad Zaidan Al-Fatih', 'Ahmad Faris Hidayat', 'Bilal Ramadhan'];
          return parsed
            .filter((s) => s && !sampleIds.includes(s.id) && !sampleNames.includes(s.namaLengkap))
            .map((s) => {
              let updated = { ...s };
              if (updated.kelasSaatIni && /\bMA\b/i.test(updated.kelasSaatIni)) {
                updated.kelasSaatIni = updated.kelasSaatIni.replace(/\bMA\b/gi, 'SMA');
              }
              if (updated.diterimaKelas && /\bMA\b/i.test(updated.diterimaKelas)) {
                updated.diterimaKelas = updated.diterimaKelas.replace(/\bMA\b/gi, 'SMA');
              }
              return updated;
            });
        }
      }
    } catch (e) {
      console.error('Santri load error:', e);
    }
    return DEFAULT_SANTRI_LIST;
  });

  const [mapelList, setMapelList] = useState<MataPelajaran[]>(() => {
    try {
      const saved = localStorage.getItem('alhikmah_mapel');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeMapelList(parsed).list;
        }
      }
    } catch (e) {}
    return DEFAULT_MAPEL_LIST;
  });

  const [nilaiMap, setNilaiMap] = useState<Record<string, NilaiSantri>>(() => {
    try {
      const saved = localStorage.getItem('alhikmah_nilai_map');
      if (saved && saved !== 'undefined' && saved !== 'null') {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          delete parsed['santri-1'];
          delete parsed['santri-2'];
          delete parsed['santri-3'];
          delete parsed['santri-4'];
          return parsed;
        }
      }
    } catch (e) {}
    return DEFAULT_NILAI_MAP;
  });

  // Current active menu (persisted across reloads)
  type AppMenu =
    | 'input-nilai'
    | 'input-sikap'
    | 'input-ekstra'
    | 'identitas-santri'
    | 'push-santri'
    | 'import-export'
    | 'print-raport'
    | 'upload-logo'
    | 'lulus-naik'
    | 'setting-raport'
    | 'google-sheets'
    | 'user-management'
    | 'download-raport';

  const [currentMenu, setCurrentMenu] = useState<AppMenu>(() => {
    try {
      const saved =
        sessionStorage.getItem('alhikmah_current_menu') ||
        localStorage.getItem('alhikmah_current_menu');
      if (saved) return saved as AppMenu;
    } catch (e) {}
    return 'input-nilai';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('alhikmah_current_menu', currentMenu);
      localStorage.setItem('alhikmah_current_menu', currentMenu);
    } catch (e) {}
  }, [currentMenu]);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const currentUserRef = useRef<AppUser | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Scoped santri list: Admin & Guru see all santri; Wali Kelas sees ONLY their own uploaded/assigned santri
  const scopedSantriList = useMemo(
    () => filterSantriForUser(santriList, currentUser),
    [santriList, currentUser]
  );

  // Helper to apply global school settings without overwriting a Wali Kelas's own saved settings
  const mergeGlobalSettingsRespectingWali = (
    prevSettings: RaportSettings,
    incomingGlobal: Partial<RaportSettings>,
    activeUser?: AppUser | null
  ): RaportSettings => {
    if (activeUser?.role === 'walikelas') {
      const waliKey = normalizeOwnerUsername(activeUser) || activeUser.id;
      let hasLocalWaliSettings = Boolean(prevSettings.waliCustomized || prevSettings.updatedAt);
      if (!hasLocalWaliSettings && waliKey) {
        try {
          hasLocalWaliSettings = Boolean(localStorage.getItem(`alhikmah_settings_wali_${waliKey}`));
        } catch (e) {}
      }

      if (hasLocalWaliSettings) {
        // Keep everything the Wali Kelas filled; only backfill blank global fields
        return {
          ...prevSettings,
          namaYayasan: prevSettings.namaYayasan || incomingGlobal.namaYayasan || '',
          namaPesantren: prevSettings.namaPesantren || incomingGlobal.namaPesantren || '',
          alamatPesantren: prevSettings.alamatPesantren || incomingGlobal.alamatPesantren || '',
          logoUrl: prevSettings.customLogoByWali
            ? prevSettings.logoUrl
            : prevSettings.logoUrl || incomingGlobal.logoUrl || '',
          namaKepalaKepesantrenan:
            prevSettings.namaKepalaKepesantrenan || incomingGlobal.namaKepalaKepesantrenan || '',
          semester: prevSettings.semester || incomingGlobal.semester || 'GANJIL',
          tahunPelajaran: prevSettings.tahunPelajaran || incomingGlobal.tahunPelajaran || '2025/2026',
          kotaCetak: prevSettings.kotaCetak || incomingGlobal.kotaCetak || 'Tangerang',
          tanggalCetak: prevSettings.tanggalCetak || incomingGlobal.tanggalCetak || '20 Desember 2025',
          tanggalKenaikanKelulusan:
            prevSettings.tanggalKenaikanKelulusan ||
            incomingGlobal.tanggalKenaikanKelulusan ||
            '25 Juni 2026',
        };
      }

      return {
        ...prevSettings,
        namaYayasan: incomingGlobal.namaYayasan ?? prevSettings.namaYayasan,
        namaPesantren: incomingGlobal.namaPesantren ?? prevSettings.namaPesantren,
        alamatPesantren: incomingGlobal.alamatPesantren ?? prevSettings.alamatPesantren,
        logoUrl: prevSettings.customLogoByWali
          ? prevSettings.logoUrl
          : incomingGlobal.logoUrl || prevSettings.logoUrl,
        namaKepalaKepesantrenan:
          incomingGlobal.namaKepalaKepesantrenan ?? prevSettings.namaKepalaKepesantrenan,
        semester: incomingGlobal.semester ?? prevSettings.semester,
        tahunPelajaran: incomingGlobal.tahunPelajaran ?? prevSettings.tahunPelajaran,
        kotaCetak: incomingGlobal.kotaCetak ?? prevSettings.kotaCetak,
        tanggalCetak: incomingGlobal.tanggalCetak ?? prevSettings.tanggalCetak,
        tanggalKenaikanKelulusan:
          incomingGlobal.tanggalKenaikanKelulusan ?? prevSettings.tanggalKenaikanKelulusan,
      };
    }
    return mergeGlobalSettings(prevSettings, incomingGlobal);
  };

  // Initial cleanup of old sample data from localStorage
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem('alhikmah_settings');
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        let modified = false;
        if (parsed.namaWaliKelas === 'Ustadz H. Ahmad Fauzi, S.Pd.I.') {
          parsed.namaWaliKelas = '';
          modified = true;
        }
        if (parsed.nipWaliKelas === '19840512 201001 1 008') {
          parsed.nipWaliKelas = '';
          modified = true;
        }
        if (parsed.namaKepalaKepesantrenan === 'KH. Syamsuddin Mahmud, Lc.') {
          parsed.namaKepalaKepesantrenan = '';
          modified = true;
        }
        if (parsed.namaPesantren === 'PESANTREN MODERN AL-HIKMAH' || !parsed.namaPesantren) {
          parsed.namaPesantren = 'PONDOK PESANTREN MODERN AL-HIKMAH';
          modified = true;
        }
        if (parsed.logoUrl === '/logo-alhikmah.svg' || parsed.logoUrl?.includes('viewBox="0 0 120 120"')) {
          parsed.logoUrl = '';
          modified = true;
        }
        if (modified) {
          localStorage.setItem('alhikmah_settings', JSON.stringify(parsed));
          setSettings(parsed);
        }
      }

      const savedSantri = localStorage.getItem('alhikmah_santri');
      if (savedSantri) {
        const parsed: Santri[] = JSON.parse(savedSantri);
        const sampleIds = ['santri-1', 'santri-2', 'santri-3', 'santri-4'];
        const sampleNames = ['wGW', 'Muhammad Zaidan Al-Fatih', 'Ahmad Faris Hidayat', 'Bilal Ramadhan'];
        const hasSample = parsed.some(
          (s) => sampleIds.includes(s.id) || sampleNames.includes(s.namaLengkap)
        );
        if (hasSample) {
          const cleaned = parsed.filter(
            (s) => !sampleIds.includes(s.id) && !sampleNames.includes(s.namaLengkap)
          );
          localStorage.setItem('alhikmah_santri', JSON.stringify(cleaned));
          setSantriList(cleaned);
        }
      }

      const savedUsers = localStorage.getItem('alhikmah_users');
      if (savedUsers) {
        const parsed: AppUser[] = JSON.parse(savedUsers);
        let modified = false;
        const cleanedUsers = parsed.map((u) => {
          if (
            u.fullName === 'Ustadz H. Ahmad Fauzi, S.Pd.I.' ||
            u.namaLengkap === 'Ustadz H. Ahmad Fauzi, S.Pd.I.'
          ) {
            modified = true;
            return {
              ...u,
              fullName: 'Wali Kelas',
              namaLengkap: '',
            };
          }
          return u;
        });
        if (modified) {
          localStorage.setItem('alhikmah_users', JSON.stringify(cleanedUsers));
          setUsers(cleanedUsers);
        }
      }

      const savedNilai = localStorage.getItem('alhikmah_nilai_map');
      if (savedNilai) {
        const parsed = JSON.parse(savedNilai);
        if (parsed['santri-1'] || parsed['santri-2'] || parsed['santri-3'] || parsed['santri-4']) {
          delete parsed['santri-1'];
          delete parsed['santri-2'];
          delete parsed['santri-3'];
          delete parsed['santri-4'];
          localStorage.setItem('alhikmah_nilai_map', JSON.stringify(parsed));
          setNilaiMap(parsed);
        }
      }
    } catch (e) {
      console.error('Storage cleanup error:', e);
    }
  }, []);

  // Background fetch from cloud relay and server to keep users and data synchronized across all devices & Vercel
  useEffect(() => {
    // 1. Fetch shared users across devices (Vercel, mobile, desktop)
    fetchSharedUsers().then((sharedUsers) => {
      if (sharedUsers && sharedUsers.length > 0) {
        setUsers(normalizeUsersMapel(sharedUsers).list);
      }
    });

    // 2. Check if URL contains instant sync settings
    const urlSync = syncFromUrlHash();
    if (urlSync?.settings) {
      setSettings((prev) => ({ ...prev, ...urlSync.settings }));
    }

    // 3. Background fetch from server if Express / Node backend is reachable
    fetch('/api/sync-all')
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error('Server unreachable');
      })
      .then((data) => {
        if (data) {
          if (Array.isArray(data.users) && data.users.length > 0) {
            const normalizedUsers = normalizeUsersMapel(data.users).list;
            setUsers(normalizedUsers);
            localStorage.setItem('alhikmah_users', JSON.stringify(normalizedUsers));
          }
          if (data.settings && typeof data.settings === 'object') {
            setSettings((prev) => {
              const merged = mergeGlobalSettingsRespectingWali(
                prev,
                data.settings,
                currentUserRef.current
              );
              if (currentUserRef.current?.role !== 'walikelas') {
                try {
                  localStorage.setItem('alhikmah_settings', JSON.stringify(merged));
                } catch (e) {}
              }
              return merged;
            });
          }
          if (Array.isArray(data.santriList) && data.santriList.length > 0) {
            setSantriList((prev) => {
              const merged = mergeSantriLists(prev, data.santriList);
              try {
                localStorage.setItem('alhikmah_santri', JSON.stringify(merged));
              } catch (e) {}
              return merged;
            });
          }
          if (data.nilaiMap && typeof data.nilaiMap === 'object' && Object.keys(data.nilaiMap).length > 0) {
            setNilaiMap((prev) => {
              const merged = mergeNilaiMaps(prev, data.nilaiMap);
              try {
                localStorage.setItem('alhikmah_nilai_map', JSON.stringify(merged));
              } catch (e) {}
              return merged;
            });
          }
        }
      })
      .catch(() => {
        // Fallback silently to client storage / cloud relay
      });
  }, []);

  // 1. Firebase Auth State Listener (ensures Google Auth session persists across refresh without overriding local login)
  useEffect(() => {
    const unsubAuth = listenToAuthState(
      (detectedUser) => {
        const active = currentUserRef.current;
        if (!active || active.authProvider === 'google') {
          setCurrentUser(detectedUser);
        }
      },
      () => {
        // User is signed out of Firebase Auth
      }
    );
    return () => unsubAuth();
  }, []);

  // 2. Real-time Cloud Firestore synchronization across devices (timestamp-merged)
  useEffect(() => {
    const unsubFirestore = subscribeToSchoolData({
      onSantriUpdate: (items) => {
        if (Array.isArray(items) && items.length > 0) {
          setSantriList((prev) => {
            const merged = mergeSantriLists(prev, items);
            try {
              localStorage.setItem('alhikmah_santri', JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        }
      },
      onNilaiUpdate: (items) => {
        if (items && typeof items === 'object' && Object.keys(items).length > 0) {
          setNilaiMap((prev) => {
            const merged = mergeNilaiMaps(prev, items);
            try {
              localStorage.setItem('alhikmah_nilai_map', JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        }
      },
      onSettingsUpdate: (items) => {
        if (items && typeof items === 'object') {
          setSettings((prev) => {
            const merged = mergeGlobalSettingsRespectingWali(
              prev,
              items,
              currentUserRef.current
            );
            if (currentUserRef.current?.role !== 'walikelas') {
              try {
                localStorage.setItem('alhikmah_settings', JSON.stringify(merged));
              } catch (e) {}
            }
            return merged;
          });
        }
      },
      onMapelUpdate: (items) => {
        if (Array.isArray(items) && items.length > 0) {
          const { list: normalizedMapel, changed } = normalizeMapelList(items);
          setMapelList(normalizedMapel);
          try {
            localStorage.setItem('alhikmah_mapel', JSON.stringify(normalizedMapel));
          } catch (e) {}
          if (changed) {
            syncMapelToFirestore(normalizedMapel, 'system-migration').catch(() => {});
          }
        }
      },
      onUsersUpdate: (items) => {
        if (Array.isArray(items) && items.length > 0) {
          const { list: normalizedUsers, changed } = normalizeUsersMapel(items);
          setUsers(normalizedUsers);
          try {
            localStorage.setItem('alhikmah_users', JSON.stringify(normalizedUsers));
          } catch (e) {}
          if (changed) {
            syncUsersToFirestore(normalizedUsers, 'system-migration').catch(() => {});
          }
        }
      },
    });

    return () => unsubFirestore();
  }, []);

  // 2b. Per-Wali-Kelas isolated settings listener & local restoration
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'walikelas') return;
    const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
    if (!waliKey) return;

    try {
      const savedWali = localStorage.getItem(`alhikmah_settings_wali_${waliKey}`);
      if (savedWali && savedWali !== 'undefined' && savedWali !== 'null') {
        const parsed = JSON.parse(savedWali);
        if (parsed && typeof parsed === 'object') {
          setSettings((prev) => mergeWaliSettings(prev, parsed));
        }
      } else {
        setSettings((prev) => ({
          ...prev,
          namaWaliKelas: currentUser.namaLengkap || currentUser.fullName || prev.namaWaliKelas,
          nipWaliKelas: currentUser.nip || prev.nipWaliKelas,
          namaKelas: getUserAssignedClass(currentUser, prev.namaKelas),
        }));
      }
    } catch (e) {}

    const unsubWaliSettings = subscribeToWaliSettings(waliKey, (waliSettings) => {
      if (waliSettings && typeof waliSettings === 'object') {
        setSettings((prev) => {
          const merged = mergeWaliSettings(prev, waliSettings);
          try {
            localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(merged));
          } catch (e) {}
          return merged;
        });
      }
    });

    return () => unsubWaliSettings();
  }, [currentUser?.id, currentUser?.username, currentUser?.role]);

  // 3. Auto migration: migrate local data into Cloud Firestore if Firestore is fresh
  useEffect(() => {
    if (currentUser) {
      migrateInitialDataToFirestore({
        santriList,
        nilaiMap,
        settings,
        mapelList,
        users,
        userEmail: currentUser.email,
      });
    }
  }, [currentUser]);

  // Sync to SessionStorage and LocalStorage
  useEffect(() => {
    if (currentUser) {
      sessionStorage.setItem('alhikmah_session_user', JSON.stringify(currentUser));
      localStorage.setItem('alhikmah_current_user', JSON.stringify(currentUser));
    } else {
      sessionStorage.removeItem('alhikmah_session_user');
      localStorage.removeItem('alhikmah_current_user');
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('alhikmah_users', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    if (currentUser?.role === 'walikelas') {
      const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
      if (waliKey) {
        localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(settings));
      }
    } else {
      localStorage.setItem('alhikmah_settings', JSON.stringify(settings));
    }
  }, [settings, currentUser]);

  useEffect(() => {
    localStorage.setItem('alhikmah_santri', JSON.stringify(santriList));
  }, [santriList]);

  useEffect(() => {
    localStorage.setItem('alhikmah_mapel', JSON.stringify(mapelList));
  }, [mapelList]);

  useEffect(() => {
    localStorage.setItem('alhikmah_nilai_map', JSON.stringify(nilaiMap));
  }, [nilaiMap]);

  // Handlers
  const handleLogin = (user: AppUser) => {
    setCurrentUser(user);
    if (user.role === 'admin') {
      setCurrentMenu('user-management');
    } else {
      setCurrentMenu('input-nilai');
      if (user.role === 'walikelas') {
        const waliKey = normalizeOwnerUsername(user) || user.id;
        let restored: Partial<RaportSettings> | null = null;
        let globalBase: RaportSettings = { ...DEFAULT_RAPORT_SETTINGS };
        try {
          const savedGlobal = localStorage.getItem('alhikmah_settings');
          if (savedGlobal && savedGlobal !== 'undefined' && savedGlobal !== 'null') {
            globalBase = { ...DEFAULT_RAPORT_SETTINGS, ...JSON.parse(savedGlobal) };
          }
          const savedWali = waliKey
            ? localStorage.getItem(`alhikmah_settings_wali_${waliKey}`)
            : null;
          if (savedWali && savedWali !== 'undefined' && savedWali !== 'null') {
            restored = JSON.parse(savedWali);
          }
        } catch (e) {}

        setSettings((prev) => {
          const base = prev.customLogoByWali ? globalBase : prev;
          return {
            ...base,
            ...(restored || {}),
            customLogoByWali: restored?.customLogoByWali ?? false,
            logoUrl: restored?.customLogoByWali
              ? (restored.logoUrl ?? '')
              : (restored?.logoUrl || base.logoUrl || ''),
            namaWaliKelas:
              restored?.namaWaliKelas ||
              user.namaLengkap ||
              user.fullName ||
              base.namaWaliKelas,
            nipWaliKelas: restored?.nipWaliKelas ?? user.nip ?? base.nipWaliKelas,
            namaKelas:
              restored?.namaKelas ||
              user.kelasAkses ||
              user.assignedClass ||
              base.namaKelas,
          };
        });
      }
    }
    handleRefreshData();
  };

  const handleRefreshData = async () => {
    try {
      const res = await fetch('/api/sync-all');
      if (res.ok) {
        const data = await res.json();
        if (data) {
          if (Array.isArray(data.santriList) && data.santriList.length > 0) {
            setSantriList((prev) => {
              const merged = mergeSantriLists(prev, data.santriList);
              try {
                localStorage.setItem('alhikmah_santri', JSON.stringify(merged));
              } catch (e) {}
              return merged;
            });
          }
          if (data.nilaiMap && typeof data.nilaiMap === 'object' && Object.keys(data.nilaiMap).length > 0) {
            setNilaiMap((prev) => {
              const merged = mergeNilaiMaps(prev, data.nilaiMap);
              try {
                localStorage.setItem('alhikmah_nilai_map', JSON.stringify(merged));
              } catch (e) {}
              return merged;
            });
          }
          if (data.settings && typeof data.settings === 'object') {
            setSettings((prev) =>
              mergeGlobalSettingsRespectingWali(prev, data.settings, currentUserRef.current)
            );
          }
        }
      }
    } catch (e) {
      console.error('Data refresh error:', e);
    }
  };

  const handleLogout = async () => {
    try {
      await googleSignOut();
    } catch (e) {
      console.warn('Google signout notice:', e);
    }
    setCurrentUser(null);
    sessionStorage.removeItem('alhikmah_session_user');
    localStorage.removeItem('alhikmah_current_user');
    try {
      const savedGlobal = localStorage.getItem('alhikmah_settings');
      if (savedGlobal && savedGlobal !== 'undefined' && savedGlobal !== 'null') {
        setSettings({ ...DEFAULT_RAPORT_SETTINGS, ...JSON.parse(savedGlobal), customLogoByWali: false });
      } else {
        setSettings({ ...DEFAULT_RAPORT_SETTINGS });
      }
    } catch (e) {
      setSettings({ ...DEFAULT_RAPORT_SETTINGS });
    }
  };

  const handleSaveNilai = (newNilai: NilaiSantri) => {
    const stampedNilai: NilaiSantri = {
      ...newNilai,
      updatedAt: new Date().toISOString(),
    };
    setNilaiMap((prev) => {
      const next = {
        ...prev,
        [stampedNilai.santriId]: stampedNilai,
      };
      try {
        localStorage.setItem('alhikmah_nilai_map', JSON.stringify(next));
      } catch (e) {}
      syncNilaiToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/nilai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
      return next;
    });
  };

  const syncWaliClassFromSantri = (updatedAllSantri: Santri[]) => {
    if (currentUser?.role !== 'walikelas') return;
    const ownSantri = filterSantriForUser(updatedAllSantri, currentUser);
    const uniqueClasses = Array.from(
      new Set(ownSantri.map((s) => (s.kelasSaatIni || '').trim()).filter(Boolean))
    );
    if (uniqueClasses.length === 1) {
      const detectedClass = uniqueClasses[0];
      if (detectedClass && detectedClass !== settings.namaKelas) {
        const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
        setSettings((prev) => {
          if (prev.namaKelas === detectedClass) return prev;
          const next: RaportSettings = {
            ...prev,
            namaKelas: detectedClass,
            waliCustomized: true,
            updatedAt: new Date().toISOString(),
          };
          if (waliKey) {
            try {
              localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(next));
            } catch (e) {}
            syncWaliSettingsToFirestore(waliKey, next).catch(() => {});
          }
          return next;
        });
      }
    }
  };

  const handleSaveSantri = (santri: Santri) => {
    const stampedSantri: Santri = {
      ...stampSantriWithOwner(santri, currentUser, settings.namaKelas),
      updatedAt: new Date().toISOString(),
    };
    unmarkSantriDeleted([stampedSantri.id]);
    const idx = santriList.findIndex((s) => s.id === stampedSantri.id);
    const updated =
      idx >= 0
        ? santriList.map((s, i) => (i === idx ? stampedSantri : s))
        : [...santriList, stampedSantri];

    setSantriList(updated);
    try {
      localStorage.setItem('alhikmah_santri', JSON.stringify(updated));
    } catch (e) {}
    syncSantriToFirestore(updated, currentUser?.email || currentUser?.username).catch(() => {});
    fetch('/api/santri', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).catch(() => {});

    // Auto-sync to Google Apps Script Web App database
    if (isGasAutoSyncEnabled()) {
      saveSingleSantriToGas(stampedSantri).catch((err) => {
        console.warn('Google Sheet auto-sync notification:', err);
      });
    }

    if (stampedSantri.kelasSaatIni && nilaiMap[stampedSantri.id]) {
      const existingNilai = nilaiMap[stampedSantri.id];
      if (existingNilai.kelas !== stampedSantri.kelasSaatIni) {
        const nextNilaiMap = {
          ...nilaiMap,
          [stampedSantri.id]: {
            ...existingNilai,
            kelas: stampedSantri.kelasSaatIni,
            updatedAt: new Date().toISOString(),
          },
        };
        setNilaiMap(nextNilaiMap);
        try {
          localStorage.setItem('alhikmah_nilai_map', JSON.stringify(nextNilaiMap));
        } catch (e) {}
        syncNilaiToFirestore(nextNilaiMap, currentUser?.email || currentUser?.username).catch(() => {});
      }
    }

    syncWaliClassFromSantri(updated);
  };

  const handleDeleteSantri = (id: string) => {
    markSantriDeleted([id]);
    setSantriList((prev) => {
      const updated = prev.filter((s) => {
        if (s.id !== id) return true;
        if (currentUser?.role === 'walikelas') {
          return !doesSantriBelongToWaliKelas(s, currentUser);
        }
        return false;
      });
      try {
        localStorage.setItem('alhikmah_santri', JSON.stringify(updated));
      } catch (e) {}
      syncSantriToFirestore(updated, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/santri', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      }).catch(() => {});

      if (isGasAutoSyncEnabled()) {
        syncSantriToGas(updated).catch(() => {});
      }

      return updated;
    });
  };

  const handleImportSantri = (imported: Santri[], mode: 'replace' | 'append' = 'replace') => {
    const now = new Date().toISOString();
    const stampedList = imported.map((s) => ({ ...s, updatedAt: now }));
    const merged = mergeImportedSantriForUser(
      santriList,
      stampedList,
      currentUser,
      mode,
      settings.namaKelas
    ).map((s) => (s.updatedAt ? s : { ...s, updatedAt: now }));

    if (mode === 'replace') {
      const mergedIds = new Set(merged.map((m) => m.id));
      const removedIds = santriList.filter((s) => !mergedIds.has(s.id)).map((s) => s.id);
      markSantriDeleted(removedIds);
    }
    unmarkSantriDeleted(merged.map((m) => m.id));

    setSantriList(merged);
    try {
      localStorage.setItem('alhikmah_santri', JSON.stringify(merged));
    } catch (e) {}
    syncSantriToFirestore(merged, currentUser?.email || currentUser?.username).catch(() => {});
    fetch('/api/santri', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged),
    }).catch(() => {});

    if (isGasAutoSyncEnabled()) {
      syncSantriToGas(merged).catch(() => {});
    }

    syncWaliClassFromSantri(merged);
  };

  const handleImportNilai = (importedMap: Record<string, NilaiSantri>) => {
    const now = new Date().toISOString();
    const stampedImported: Record<string, NilaiSantri> = {};
    Object.entries(importedMap).forEach(([k, v]) => {
      if (v) stampedImported[k] = { ...v, updatedAt: v.updatedAt || now };
    });

    setNilaiMap((prev) => {
      const merged = { ...prev, ...stampedImported };
      try {
        localStorage.setItem('alhikmah_nilai_map', JSON.stringify(merged));
      } catch (e) {}
      syncNilaiToFirestore(merged, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/nilai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      }).catch(() => {});
      return merged;
    });
  };

  const handleUpdateLogo = (logoUrl: string) => {
    const now = new Date().toISOString();
    if (currentUser?.role === 'walikelas') {
      const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
      setSettings((prev) => {
        const next: RaportSettings = {
          ...prev,
          logoUrl,
          customLogoByWali: true,
          waliCustomized: true,
          updatedAt: now,
        };
        if (waliKey) {
          try {
            localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(next));
          } catch (e) {}
          syncWaliSettingsToFirestore(waliKey, next).catch(() => {});
        }
        return next;
      });
      return;
    }

    setSettings((prev) => {
      const next: RaportSettings = { ...prev, logoUrl, updatedAt: now };
      try {
        localStorage.setItem('alhikmah_settings', JSON.stringify(next));
      } catch (e) {}
      syncSettingsToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
      return next;
    });
  };

  const handleToggleWatermark = (showWatermark: boolean) => {
    const now = new Date().toISOString();
    if (currentUser?.role === 'walikelas') {
      const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
      setSettings((prev) => {
        const next: RaportSettings = {
          ...prev,
          showWatermark,
          waliCustomized: true,
          updatedAt: now,
        };
        if (waliKey) {
          try {
            localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(next));
          } catch (e) {}
          syncWaliSettingsToFirestore(waliKey, next).catch(() => {});
        }
        return next;
      });
      return;
    }

    setSettings((prev) => {
      const next: RaportSettings = { ...prev, showWatermark, updatedAt: now };
      try {
        localStorage.setItem('alhikmah_settings', JSON.stringify(next));
      } catch (e) {}
      syncSettingsToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
      return next;
    });
  };

  const handleBatchUpdateSantri = (updatedSubset: Santri[]) => {
    const now = new Date().toISOString();
    const updatedById = new Map(
      updatedSubset.map((u) => [u.id, { ...u, updatedAt: now }])
    );
    const merged = santriList.map((s) => updatedById.get(s.id) || s);
    setSantriList(merged);
    try {
      localStorage.setItem('alhikmah_santri', JSON.stringify(merged));
    } catch (e) {}
    syncSantriToFirestore(merged, currentUser?.email || currentUser?.username).catch(() => {});
    fetch('/api/santri', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged),
    }).catch(() => {});
    syncWaliClassFromSantri(merged);
  };

  const handleSaveSettings = (newSettings: RaportSettings) => {
    const now = new Date().toISOString();
    const prevClass = (settings.namaKelas || '').trim();
    const nextClass = (newSettings.namaKelas || '').trim();
    const finalSettings: RaportSettings =
      currentUser?.role === 'walikelas'
        ? { ...newSettings, waliCustomized: true, updatedAt: now }
        : { ...newSettings, updatedAt: now };

    setSettings(finalSettings);
    if (currentUser?.role === 'walikelas') {
      const waliKey = normalizeOwnerUsername(currentUser) || currentUser.id;
      if (waliKey) {
        try {
          localStorage.setItem(`alhikmah_settings_wali_${waliKey}`, JSON.stringify(finalSettings));
        } catch (e) {}
        syncWaliSettingsToFirestore(waliKey, finalSettings).catch(() => {});
      }

      if (nextClass && nextClass !== prevClass) {
        let santriChanged = false;
        const updatedSantri = santriList.map((s) => {
          if (!doesSantriBelongToWaliKelas(s, currentUser)) return s;
          const cur = (s.kelasSaatIni || '').trim();
          if (!cur || cur.toLowerCase() === prevClass.toLowerCase()) {
            santriChanged = true;
            return {
              ...s,
              kelasSaatIni: nextClass,
              diterimaKelas:
                !s.diterimaKelas || s.diterimaKelas.trim().toLowerCase() === prevClass.toLowerCase()
                  ? nextClass
                  : s.diterimaKelas,
              updatedAt: now,
            };
          }
          return s;
        });
        if (santriChanged) {
          setSantriList(updatedSantri);
          try {
            localStorage.setItem('alhikmah_santri', JSON.stringify(updatedSantri));
          } catch (e) {}
          syncSantriToFirestore(updatedSantri, currentUser?.email || currentUser?.username).catch(
            () => {}
          );
          fetch('/api/santri', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedSantri),
          }).catch(() => {});
        }
      }
    } else {
      try {
        localStorage.setItem('alhikmah_settings', JSON.stringify(finalSettings));
      } catch (e) {}
      syncSettingsToFirestore(finalSettings, currentUser?.email || currentUser?.username).catch(
        () => {}
      );
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalSettings),
      }).catch(() => {});
    }
  };

  const handlePushSantriToGuru = async (targetClass: string) => {
    const pushPayload = {
      santriList,
      namaKelas: targetClass,
      pushedBy: currentUser?.namaLengkap || currentUser?.fullName || 'Wali Kelas',
    };

    await fetch('/api/santri/push-to-guru', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pushPayload),
    }).catch(() => {});

    await fetch('/api/santri', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(santriList),
    }).catch(() => {});

    syncSantriToFirestore(santriList, currentUser?.email || currentUser?.username).catch(() => {});

    if (isGasAutoSyncEnabled()) {
      syncSantriToGas(santriList).catch(() => {});
    }
  };

  const handleAddUser = (user: AppUser) => {
    setUsers((prev) => {
      const next = [...prev, user];
      try {
        localStorage.setItem('alhikmah_users', JSON.stringify(next));
      } catch (e) {}
      saveSharedUsers(next).catch(() => {});
      syncUsersToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      saveAccountToFirestoreRegistry(user, user.password).catch(() => {});
      return next;
    });

    fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user),
    }).catch((err) => console.error('Error saving user to server:', err));
  };

  const handleUpdateUser = (updatedUser: AppUser) => {
    setUsers((prev) => {
      const next = prev.map((u) => (u.id === updatedUser.id ? updatedUser : u));
      try {
        localStorage.setItem('alhikmah_users', JSON.stringify(next));
      } catch (e) {}
      saveSharedUsers(next).catch(() => {});
      syncUsersToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      saveAccountToFirestoreRegistry(updatedUser, updatedUser.password).catch(() => {});
      return next;
    });
    if (currentUser && currentUser.id === updatedUser.id) {
      setCurrentUser(updatedUser);
    }

    fetch(`/api/users/${updatedUser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedUser),
    }).catch((err) => console.error('Error updating user on server:', err));
  };

  const handleDeleteUser = (id: string) => {
    setUsers((prev) => {
      const next = prev.filter((u) => u.id !== id);
      try {
        localStorage.setItem('alhikmah_users', JSON.stringify(next));
      } catch (e) {}
      saveSharedUsers(next).catch(() => {});
      syncUsersToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      return next;
    });

    fetch(`/api/users/${id}`, {
      method: 'DELETE',
    }).catch((err) => console.error('Error deleting user on server:', err));
  };

  const handleSetActiveWaliKelas = (waliKelas: AppUser) => {
    const waliName = waliKelas.namaLengkap || waliKelas.fullName || '';
    const waliNip = waliKelas.nip || '';
    const waliKelasBinaan = waliKelas.kelasAkses || waliKelas.assignedClass || settings?.namaKelas || '7 MTS PUTRA';

    setSettings((prev) => {
      const next = {
        ...prev,
        namaWaliKelas: waliName,
        nipWaliKelas: waliNip || prev.nipWaliKelas || '',
        namaKelas: waliKelasBinaan,
      };
      syncSettingsToFirestore(next, currentUser?.email || currentUser?.username).catch(() => {});
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
      return next;
    });
  };

  const handleUpdateAllDataFromSheet = (data: {
    santriList?: Santri[];
    mapelList?: MataPelajaran[];
    nilaiMap?: Record<string, NilaiSantri>;
    settings?: RaportSettings;
    users?: AppUser[];
  }) => {
    if (data.santriList) {
      if (currentUser?.role === 'walikelas') {
        setSantriList((prev) => {
          const merged = mergeImportedSantriForUser(
            prev,
            data.santriList!,
            currentUser,
            'replace',
            settings.namaKelas
          );
          syncSantriToFirestore(merged, currentUser?.email || currentUser?.username).catch(() => {});
          fetch('/api/santri', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(merged),
          }).catch(() => {});
          return merged;
        });
      } else {
        setSantriList(data.santriList);
        syncSantriToFirestore(data.santriList, currentUser?.email || currentUser?.username).catch(
          () => {}
        );
        fetch('/api/santri', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data.santriList),
        }).catch(() => {});
      }
    }
    if (data.mapelList) setMapelList(data.mapelList);
    if (data.nilaiMap) {
      setNilaiMap((prev) => {
        const merged = mergeNilaiMaps(prev, data.nilaiMap!);
        try {
          localStorage.setItem('alhikmah_nilai_map', JSON.stringify(merged));
        } catch (e) {}
        return merged;
      });
    }
    if (data.settings) {
      setSettings((prev) => mergeGlobalSettingsRespectingWali(prev, data.settings!, currentUser));
    }
    if (data.users && currentUser?.role !== 'walikelas') {
      setUsers(data.users);
    }

    if (currentUser?.role !== 'walikelas') {
      fetch('/api/sync-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }).catch(() => {});
    }
  };

  const handleBatchSaveNilai = (updatedMap: Record<string, NilaiSantri>) => {
    const now = new Date().toISOString();
    const stampedMap: Record<string, NilaiSantri> = { ...updatedMap };
    Object.keys(stampedMap).forEach((k) => {
      if (stampedMap[k]) {
        stampedMap[k] = {
          ...stampedMap[k],
          updatedAt: stampedMap[k].updatedAt || now,
        };
      }
    });

    setNilaiMap(stampedMap);
    try {
      localStorage.setItem('alhikmah_nilai_map', JSON.stringify(stampedMap));
    } catch (e) {}

    syncNilaiToFirestore(stampedMap, currentUser?.email || currentUser?.username).catch(() => {});

    fetch('/api/nilai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stampedMap),
    }).catch(() => {});
  };

  // If not logged in, show Login Screen
  if (!currentUser) {
    return (
      <LoginView
        users={users}
        settings={settings}
        mapelList={mapelList}
        onLogin={handleLogin}
        onRegisterUser={handleAddUser}
      />
    );
  }

  // Navigation Items:
  // Role-based navigation:
  // 1. Admin: 'user-management' (Manajemen Akun Guru & Wali Kelas) & 'download-raport'
  // 2. Guru: ONLY 'input-nilai' (Input Nilai Mata Pelajaran yang Diajarkan)
  // 3. Wali Kelas: full suite of Raport tools
  const navItems =
    currentUser.role === 'admin'
      ? [
          {
            id: 'user-management' as const,
            label: 'Manajemen Akun Guru & Wali Kelas',
            icon: UserPlus,
            desc: 'Buat Akun Guru & Tentukan Mapel yang Diajarkan',
          },
          {
            id: 'upload-logo' as const,
            label: 'Upload Logo Pesantren',
            icon: ImageIcon,
            desc: 'Upload Logo untuk Login, Kop & Cover Raport',
          },
          {
            id: 'google-sheets' as const,
            label: 'Database Google Sheet (GAS)',
            icon: Database,
            desc: 'Database Script & Spreadsheet Pesantren',
          },
          {
            id: 'download-raport' as const,
            label: 'Download Data Raport',
            icon: Download,
            desc: 'Unduh Rekap Nilai, Legger & Raport',
          },
        ]
      : currentUser.role === 'guru'
      ? [
          {
            id: 'input-nilai' as const,
            label: 'Input Nilai Mata Pelajaran',
            icon: PenTool,
            desc: 'Input Nilai Sesuai Mapel yang Diajarkan',
          },
        ]
      : [
          {
            id: 'input-nilai' as const,
            label: 'Input Nilai',
            icon: PenTool,
            desc: 'Tulis, Lisan, Sikap, Ekskul, Absensi',
          },
          {
            id: 'input-sikap' as const,
            label: 'Input Sikap Santri',
            icon: Heart,
            desc: 'Sikap Spiritual & Sosial (Masal / Satuan)',
          },
          {
            id: 'input-ekstra' as const,
            label: 'Input Ekstrakurikuler',
            icon: Award,
            desc: 'Kegiatan & Predikat Ekskul (Masal / Satuan)',
          },
          {
            id: 'identitas-santri' as const,
            label: 'Input Identitas Santri',
            icon: Users,
            desc: 'Data 17 Poin Identitas Santri',
          },
          {
            id: 'push-santri' as const,
            label: 'Push Data Santri ke Guru',
            icon: Send,
            desc: 'Kirim Data Santri ke Akun Guru',
          },
          {
            id: 'import-export' as const,
            label: 'Import & Export Template',
            icon: FileSpreadsheet,
            desc: 'Download/Upload Excel Masal',
          },
          {
            id: 'print-raport' as const,
            label: 'Print Raport',
            icon: Printer,
            desc: 'Cover, Identitas, Nilai, Legger',
          },
          {
            id: 'lulus-naik' as const,
            label: 'Luluskan / Naikan Santri',
            icon: UserCheck,
            desc: 'Proses Tingkat Santri Masal',
          },
          {
            id: 'setting-raport' as const,
            label: 'Setting Raport',
            icon: Settings,
            desc: 'Kelas, Wali, Kepala, Tanggal',
          },
          {
            id: 'upload-logo' as const,
            label: 'Upload Logo Pesantren',
            icon: ImageIcon,
            desc: 'Logo Sampul, Kop & Raport Kelas',
          },
          {
            id: 'google-sheets' as const,
            label: 'Database Google Sheet',
            icon: Database,
            desc: 'Sinkronisasi Cloud Spreadsheet',
          },
        ];

  // Enforce role-based menu access
  const effectiveMenu =
    currentUser.role === 'admin'
      ? currentMenu === 'download-raport' || currentMenu === 'upload-logo' || currentMenu === 'google-sheets'
        ? currentMenu
        : 'user-management'
      : currentUser.role === 'guru'
      ? 'input-nilai'
      : currentMenu === 'user-management' || currentMenu === 'download-raport'
      ? 'input-nilai'
      : currentMenu;

  const activeNavItem = navItems.find((item) => item.id === effectiveMenu) || navItems[0];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 font-sans flex flex-col lg:flex-row print:block print:bg-white print:min-h-0 print:p-0 print:m-0 print-shell-reset">
      {/* Mobile Sidebar Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (Hidden in Print) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 bg-emerald-950 text-white border-r border-emerald-900 flex flex-col transition-all duration-200 lg:sticky lg:top-0 lg:h-screen shrink-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isSidebarCollapsed ? 'w-72 lg:w-[76px]' : 'w-72'}`}
      >
        {/* Sidebar Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-emerald-900/80 shrink-0">
          <div className={`flex items-center gap-3 min-w-0 ${isSidebarCollapsed ? 'lg:justify-center lg:w-full' : ''}`}>
            {settings.logoUrl ? (
              <div className="w-9 h-9 bg-white rounded-xl p-0.5 flex items-center justify-center shadow-xs shrink-0">
                <img
                  src={settings.logoUrl}
                  alt="Logo Pesantren"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 bg-emerald-800/80 rounded-xl flex items-center justify-center border border-emerald-700/60 shrink-0">
                <GraduationCap className="w-5 h-5 text-emerald-300" />
              </div>
            )}

            <div className={`min-w-0 ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>
              <p className="text-[10px] uppercase font-extrabold tracking-widest text-emerald-400 truncate">
                RAPORT SANTRI DIGITAL
              </p>
              <p className="text-xs font-bold text-white tracking-wide truncate">
                {settings.namaPesantren}
              </p>
            </div>
          </div>

          {/* Close button on mobile */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden p-2 text-emerald-300 hover:text-white hover:bg-emerald-900 rounded-lg cursor-pointer shrink-0"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Collapse/Expand button on desktop */}
          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(true)}
              className="hidden lg:flex p-1.5 text-emerald-300/80 hover:text-white hover:bg-emerald-900 rounded-lg cursor-pointer shrink-0 transition-colors"
              title="Perkecil Sidebar"
              aria-label="Perkecil Sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {isSidebarCollapsed && (
          <div className="hidden lg:flex justify-center py-2.5 border-b border-emerald-900/60">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(false)}
              className="p-2 text-emerald-300 hover:text-white hover:bg-emerald-900 rounded-lg cursor-pointer transition-colors"
              title="Perlebar Sidebar"
              aria-label="Perlebar Sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Sidebar Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {!isSidebarCollapsed && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-emerald-400/75">
              Menu Utama
            </p>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = effectiveMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCurrentMenu(item.id);
                  setIsMobileMenuOpen(false);
                }}
                title={isSidebarCollapsed ? `${item.label} — ${item.desc}` : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer min-h-[44px] ${
                  isSidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-100/85 hover:text-white hover:bg-emerald-900/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className={`min-w-0 flex-1 ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>
                  <div className="text-xs font-bold leading-tight truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-[10px] leading-tight truncate mt-0.5 ${
                      isActive ? 'text-emerald-100/90' : 'text-emerald-300/65'
                    }`}
                  >
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Quick Logout */}
        <div className="p-3 border-t border-emerald-900/80 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar dari Akun"
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-emerald-900/70 hover:bg-rose-900/90 text-emerald-100 hover:text-white text-xs font-bold transition-colors cursor-pointer min-h-[40px] ${
              isSidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={isSidebarCollapsed ? 'lg:hidden' : ''}>Keluar dari Akun</span>
          </button>
        </div>
      </aside>

      {/* Right Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 print:block print:w-full print:m-0 print:p-0 print:bg-white print-shell-reset">
        {/* Top Contextual Header Bar (Hidden in Print) */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          {/* Left: Mobile Drawer Button & Active Page Heading */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:text-emerald-800 hover:bg-slate-100 rounded-xl cursor-pointer shrink-0"
              aria-label="Buka Menu Sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {activeNavItem?.label || 'Raport Santri Digital'}
              </h1>
              <p className="text-[11px] text-slate-500 font-medium truncate hidden sm:block">
                {activeNavItem?.desc || settings.namaPesantren}
              </p>
            </div>
          </div>

          {/* Right: User Profile & Logout */}
          <div className="flex items-center gap-3 shrink-0">
            {currentUser.photoUrl ? (
              <img
                src={currentUser.photoUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-emerald-900 text-white flex items-center justify-center font-bold text-xs">
                {(currentUser.namaLengkap || currentUser.fullName || 'U')[0]}
              </div>
            )}

            <div className="hidden md:flex flex-col text-right">
              <span className="text-xs font-bold text-slate-900">
                {currentUser.namaLengkap || currentUser.fullName}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                {currentUser.role === 'admin'
                  ? 'Administrator'
                  : currentUser.role === 'walikelas'
                  ? `Wali Kelas · ${currentUser.email || currentUser.username} (${settings.namaKelas || currentUser.kelasAkses || currentUser.assignedClass})`
                  : `Guru Pengajar · ${currentUser.email || currentUser.username}`}
              </span>
            </div>

            <button
              type="button"
              id="btn-keluar-akun"
              onClick={handleLogout}
              className="px-3.5 py-2 bg-slate-100 hover:bg-rose-600 text-slate-700 hover:text-white rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold border border-slate-200 hover:border-rose-600 whitespace-nowrap shrink-0"
              title="Keluar dari Akun (Logout)"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Main Content View Container */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 print:p-0 print:m-0 print:max-w-none print:w-full print:bg-white">
        {effectiveMenu === 'input-nilai' && (
          <InputNilaiView
            santriList={scopedSantriList}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            settings={settings}
            currentUser={currentUser}
            onSaveNilai={handleSaveNilai}
            onBatchSaveNilai={handleBatchSaveNilai}
            onRefreshData={handleRefreshData}
          />
        )}

        {effectiveMenu === 'input-sikap' && (
          <InputSikapView
            santriList={scopedSantriList}
            nilaiMap={nilaiMap}
            settings={settings}
            currentUser={currentUser}
            onSaveNilai={handleSaveNilai}
            onBatchSaveNilai={handleBatchSaveNilai}
          />
        )}

        {effectiveMenu === 'input-ekstra' && (
          <InputEkstraView
            santriList={scopedSantriList}
            nilaiMap={nilaiMap}
            settings={settings}
            currentUser={currentUser}
            onSaveNilai={handleSaveNilai}
            onBatchSaveNilai={handleBatchSaveNilai}
          />
        )}

        {effectiveMenu === 'identitas-santri' && (
          <IdentitasSantriView
            santriList={scopedSantriList}
            settings={settings}
            currentUser={currentUser}
            onSaveSantri={handleSaveSantri}
            onDeleteSantri={handleDeleteSantri}
            onNavigateMenu={(menu) => setCurrentMenu(menu)}
          />
        )}

        {effectiveMenu === 'push-santri' && (
          <PushSantriView
            santriList={scopedSantriList}
            settings={settings}
            users={users}
            mapelList={mapelList}
            currentUser={currentUser}
            onRefreshData={handleRefreshData}
            onExecutePush={handlePushSantriToGuru}
            onNavigateMenu={(menu) => setCurrentMenu(menu)}
          />
        )}

        {effectiveMenu === 'import-export' && (
          <ImportExportView
            santriList={scopedSantriList}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            settings={settings}
            currentUser={currentUser}
            onImportSantri={handleImportSantri}
            onImportNilai={handleImportNilai}
          />
        )}

        {effectiveMenu === 'print-raport' && (
          <PrintRaportView
            santriList={scopedSantriList}
            settings={settings}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            currentUser={currentUser}
            onToggleWatermark={handleToggleWatermark}
          />
        )}

        {effectiveMenu === 'upload-logo' && (
          <UploadLogoView
            settings={settings}
            currentUser={currentUser}
            onUpdateLogo={handleUpdateLogo}
            onToggleWatermark={handleToggleWatermark}
          />
        )}

        {effectiveMenu === 'lulus-naik' && (
          <KenaikanKelulusanView
            santriList={scopedSantriList}
            settings={settings}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            onBatchUpdateSantri={handleBatchUpdateSantri}
          />
        )}

        {effectiveMenu === 'setting-raport' && (
          <SettingRaportView
            settings={settings}
            users={users}
            currentUser={currentUser}
            onSaveSettings={handleSaveSettings}
            onNavigateToUserManagement={() => setCurrentMenu('user-management')}
            onNavigateToUploadLogo={() => setCurrentMenu('upload-logo')}
          />
        )}

        {effectiveMenu === 'google-sheets' && (
          <GoogleSheetSyncView
            santriList={scopedSantriList}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            settings={settings}
            users={users}
            onUpdateAllData={handleUpdateAllDataFromSheet}
          />
        )}

        {effectiveMenu === 'user-management' && currentUser.role === 'admin' && (
          <UserManagementView
            users={users}
            currentUser={currentUser}
            settings={settings}
            mapelList={mapelList}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            onSetActiveWaliKelas={handleSetActiveWaliKelas}
          />
        )}

        {effectiveMenu === 'download-raport' && currentUser.role === 'admin' && (
          <DownloadDataRaportView
            santriList={scopedSantriList}
            mapelList={mapelList}
            nilaiMap={nilaiMap}
            settings={settings}
          />
        )}
      </main>

        {/* Footer (Hidden in print) */}
        <footer className="no-print bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-500">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              © {new Date().getFullYear()} <strong>{settings.namaPesantren}</strong> • Sistem Raport Santri Terpadu
            </span>
            <span className="text-[11px] text-slate-400">
              Terhubung ke Google Spreadsheet Database • Versi 2.5
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
