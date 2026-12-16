import React, { useState, useMemo, useEffect } from 'react';
import {
  Santri,
  MataPelajaran,
  NilaiSantri,
  RaportSettings,
  EkstrakurikulerItem,
  AppUser,
} from '../types';
import {
  calculateScoreLetter,
  calculateSantriRerata,
  terbilangAngka,
  isDashScore,
  parseScoreNumber,
} from '../utils/helpers';
import { KELAS_OPTIONS } from '../data/defaultData';
import {
  exportSantriTemplate,
  exportNilaiTemplate,
} from '../utils/excelTemplates';
import * as XLSX from 'xlsx';
import {
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Award,
  Heart,
  BookOpen,
  Clock,
  AlertCircle,
  Table,
  UserCheck,
  Sparkles,
  Search,
  School,
  Check,
  GraduationCap,
  RefreshCw,
  Users,
  ArrowRight,
  Download,
  Upload,
  FileSpreadsheet,
} from 'lucide-react';

interface InputNilaiViewProps {
  santriList: Santri[];
  mapelList: MataPelajaran[];
  nilaiMap: Record<string, NilaiSantri>;
  settings: RaportSettings;
  currentUser?: AppUser;
  onSaveNilai: (nilai: NilaiSantri) => void;
  onBatchSaveNilai?: (updatedMap: Record<string, NilaiSantri>) => void;
  onRefreshData?: () => Promise<void> | void;
}

export const InputNilaiView: React.FC<InputNilaiViewProps> = ({
  santriList,
  mapelList,
  nilaiMap,
  settings,
  currentUser,
  onSaveNilai,
  onBatchSaveNilai,
  onRefreshData,
}) => {
  const isGuru = currentUser?.role === 'guru';
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Available classes computed dynamically from santriList, settings, and standard list
  const availableClasses = useMemo(() => {
    const fromSantri = Array.from(
      new Set(
        santriList
          .map((s) => (s.kelasSaatIni || '').trim())
          .filter(Boolean)
      )
    );

    const combined = Array.from(
      new Set([
        ...fromSantri,
        settings.namaKelas,
        ...KELAS_OPTIONS,
      ])
    ).filter(Boolean);

    // Sort: classes that have students come first, then by official grade hierarchy
    return combined.sort((a, b) => {
      const countA = santriList.filter(
        (s) => (s.kelasSaatIni || '').trim().toLowerCase() === a.toLowerCase()
      ).length;
      const countB = santriList.filter(
        (s) => (s.kelasSaatIni || '').trim().toLowerCase() === b.toLowerCase()
      ).length;
      if (countA > 0 && countB === 0) return -1;
      if (countB > 0 && countA === 0) return 1;
      const idxA = KELAS_OPTIONS.indexOf(a);
      const idxB = KELAS_OPTIONS.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [santriList, settings.namaKelas]);

  // Santri count per class
  const studentCountPerClass = useMemo(() => {
    const counts: Record<string, number> = {};
    santriList.forEach((s) => {
      const k = (s.kelasSaatIni || settings.namaKelas || '').trim();
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [santriList, settings.namaKelas]);

  const ownerKey = (currentUser?.username || currentUser?.id || 'default').trim().toLowerCase();
  const uiStorageKey = `alhikmah_inputnilai_ui_${ownerKey}`;
  const draftsStorageKey = `alhikmah_inputnilai_drafts_${ownerKey}`;

  const savedUiState = useMemo(() => {
    try {
      const raw = localStorage.getItem(uiStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }, [uiStorageKey]);

  // Selected Class State (Prioritizes saved selection or classes that actually have inputted santri)
  const [selectedClass, setSelectedClass] = useState<string>(() => {
    if (typeof savedUiState.selectedClass === 'string' && savedUiState.selectedClass.trim()) {
      return savedUiState.selectedClass.trim();
    }
    const preferred = [
      settings.namaKelas,
      currentUser?.kelasAkses,
      currentUser?.assignedClass,
    ]
      .map((c) => (c || '').trim())
      .filter(Boolean);

    for (const p of preferred) {
      if (
        santriList.some(
          (s) => (s.kelasSaatIni || '').trim().toLowerCase() === p.toLowerCase()
        )
      ) {
        return p;
      }
    }

    const firstWithSantri = santriList.find((s) => (s.kelasSaatIni || '').trim());
    if (firstWithSantri?.kelasSaatIni) {
      return firstWithSantri.kelasSaatIni.trim();
    }
    return preferred[0] || '7 MTS PUTRA';
  });

  // Auto-align selectedClass if Wali Kelas inputted/imported santri under a new class name
  useEffect(() => {
    if (santriList.length === 0 || selectedClass === 'Semua Kelas') return;
    const hasMatch = santriList.some(
      (s) => (s.kelasSaatIni || '').trim().toLowerCase() === selectedClass.trim().toLowerCase()
    );
    if (!hasMatch) {
      const settingsMatch =
        settings.namaKelas &&
        santriList.some(
          (s) =>
            (s.kelasSaatIni || '').trim().toLowerCase() ===
            settings.namaKelas.trim().toLowerCase()
        );
      if (settingsMatch) {
        setSelectedClass(settings.namaKelas.trim());
      } else {
        const firstWithSantri = santriList.find((s) => (s.kelasSaatIni || '').trim());
        if (firstWithSantri?.kelasSaatIni) {
          setSelectedClass(firstWithSantri.kelasSaatIni.trim());
        }
      }
    }
  }, [santriList, settings.namaKelas]);

  // Filtered santri list based on selectedClass
  const displayedSantriList = useMemo(() => {
    let list = santriList;
    if (selectedClass && selectedClass !== 'all' && selectedClass !== 'Semua Kelas') {
      list = santriList.filter(
        (s) =>
          (s.kelasSaatIni || '').trim().toLowerCase() === selectedClass.trim().toLowerCase()
      );
    }
    return [...list].sort((a, b) => {
      const aNo = a.nomorUrutAbsen || 9999;
      const bNo = b.nomorUrutAbsen || 9999;
      if (aNo !== bNo) return aNo - bNo;
      return (a.namaLengkap || '').localeCompare(b.namaLengkap || '');
    });
  }, [santriList, selectedClass]);

  // Determine subjects assigned to this Guru (or all subjects if Wali Kelas/Admin)
  const assignedMapelList = useMemo(() => {
    if (!isGuru) return mapelList;

    const assignedIds = currentUser?.assignedMapelIds || [];
    const assignedNames = currentUser?.mapelAkses || [];

    if (assignedIds.length === 0 && assignedNames.length === 0) {
      return [];
    }

    return mapelList.filter(
      (m) => assignedIds.includes(m.id) || assignedNames.includes(m.nama)
    );
  }, [isGuru, currentUser, mapelList]);

  // Single-student state based on displayedSantriList
  const [selectedSantriId, setSelectedSantriId] = useState<string>(() => {
    if (
      typeof savedUiState.selectedSantriId === 'string' &&
      displayedSantriList.some((s) => s.id === savedUiState.selectedSantriId)
    ) {
      return savedUiState.selectedSantriId;
    }
    return displayedSantriList[0]?.id || '';
  });
  const [activeTab, setActiveTab] = useState<'akademik' | 'sikap' | 'ekstra' | 'kehadiran'>(() => {
    const t = savedUiState.activeTab;
    if (t === 'akademik' || t === 'sikap' || t === 'ekstra' || t === 'kehadiran') return t;
    return 'akademik';
  });
  const [toastMessage, setToastMessage] = useState<string>('');

  // Persist UI selection across reloads
  useEffect(() => {
    try {
      localStorage.setItem(
        uiStorageKey,
        JSON.stringify({ selectedClass, selectedSantriId, activeTab })
      );
    } catch (e) {}
  }, [selectedClass, selectedSantriId, activeTab, uiStorageKey]);

  // Unsaved drafts persisted across reloads & menu switches
  const [pendingDrafts, setPendingDrafts] = useState<Record<string, NilaiSantri>>(() => {
    try {
      const raw = localStorage.getItem(draftsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, NilaiSantri>;
      }
    } catch (e) {}
    return {};
  });

  useEffect(() => {
    try {
      if (Object.keys(pendingDrafts).length > 0) {
        localStorage.setItem(draftsStorageKey, JSON.stringify(pendingDrafts));
      } else {
        localStorage.removeItem(draftsStorageKey);
      }
    } catch (e) {}
  }, [pendingDrafts, draftsStorageKey]);

  // Helper to build default empty NilaiSantri
  const getInitialNilai = (sId: string): NilaiSantri => {
    if (sId && pendingDrafts[sId]) {
      return pendingDrafts[sId];
    }
    const santriObj = santriList.find((s) => s.id === sId);
    return (
      nilaiMap[sId] || {
        id: `nilai-${sId}-${settings.semester}-${settings.tahunPelajaran}`,
        santriId: sId,
        kelas:
          santriObj?.kelasSaatIni ||
          (selectedClass !== 'Semua Kelas' ? selectedClass : settings.namaKelas),
        semester: settings.semester,
        tahunPelajaran: settings.tahunPelajaran,
        akademik: {},
        sikap: {
          spiritual: '',
          sosial: '',
        },
        ekstrakurikuler: [],
        kehadiran: { sakit: 0, izin: 0, tanpaKeterangan: 0 },
        updatedAt: new Date().toISOString(),
      }
    );
  };

  // Keep selectedSantriId synced when class changes
  useEffect(() => {
    if (displayedSantriList.length > 0) {
      if (!displayedSantriList.some((s) => s.id === selectedSantriId)) {
        const nextId = displayedSantriList[0].id;
        setSelectedSantriId(nextId);
        setFormNilai(getInitialNilai(nextId));
      }
    } else {
      setSelectedSantriId('');
    }
  }, [displayedSantriList]);

  const currentSantri =
    displayedSantriList.find((s) => s.id === selectedSantriId) || displayedSantriList[0];

  const [formNilai, setFormNilai] = useState<NilaiSantri>(() =>
    getInitialNilai(currentSantri?.id || '')
  );

  // Sync incoming nilaiMap (from Firestore / server / other views) when current student has NO unsaved local draft
  useEffect(() => {
    const activeId = currentSantri?.id;
    if (!activeId) return;
    if (pendingDrafts[activeId]) return;
    if (nilaiMap[activeId]) {
      setFormNilai(nilaiMap[activeId]);
    } else if (formNilai.santriId !== activeId) {
      setFormNilai(getInitialNilai(activeId));
    }
  }, [nilaiMap, currentSantri?.id]);

  // Wrapper to update formNilai AND record unsaved draft in localStorage immediately
  const updateFormNilai = (updater: React.SetStateAction<NilaiSantri>) => {
    setFormNilai((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const targetId = next.santriId || currentSantri?.id;
      if (targetId) {
        setPendingDrafts((dPrev) => ({
          ...dPrev,
          [targetId]: { ...next, santriId: targetId },
        }));
      }
      return next;
    });
  };

  // Sync data handler from Wali Kelas
  const handleSyncData = async () => {
    setIsRefreshing(true);
    try {
      if (onRefreshData) {
        await onRefreshData();
      }
      setToastMessage('Data santri & nilai berhasil disinkronkan dengan input Wali Kelas!');
    } catch {
      setToastMessage('Gagal menyinkronkan data.');
    } finally {
      setIsRefreshing(false);
      setTimeout(() => setToastMessage(''), 3500);
    }
  };

  // When selected student changes in single mode
  const handleSelectSantri = (id: string) => {
    setSelectedSantriId(id);
    setFormNilai(getInitialNilai(id));
  };

  // When score changes in single mode (supports numbers 0-100 or '-')
  const handleScoreChange = (
    mapelId: string,
    field: 'tulis' | 'lisan',
    valueStr: string,
    kkm: number
  ) => {
    const trimmed = valueStr.trim();
    let nextSkor: number | string = 0;
    let letter = '-';

    if (trimmed === '-') {
      nextSkor = '-';
      letter = '-';
    } else if (trimmed === '') {
      nextSkor = 0;
      letter = '-';
    } else {
      const cleanedDigits = trimmed.replace(/[^0-9]/g, '');
      if (!cleanedDigits) {
        nextSkor = 0;
        letter = '-';
      } else {
        const num = Math.min(100, Math.max(0, Number(cleanedDigits) || 0));
        nextSkor = num;
        letter = calculateScoreLetter(num, kkm);
      }
    }

    updateFormNilai((prev) => {
      const existing = prev.akademik[mapelId] || {
        tulis: { skor: 0, huruf: '-' },
        lisan: { skor: 0, huruf: '-' },
      };

      return {
        ...prev,
        akademik: {
          ...prev.akademik,
          [mapelId]: {
            ...existing,
            [field]: {
              skor: nextSkor,
              huruf: letter,
            },
          },
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleAddEkstra = () => {
    const newItem: EkstrakurikulerItem = {
      id: 'ek-' + Date.now(),
      kegiatan: '',
      keterangan: 'Aktif mengikuti kegiatan dengan baik dan bersemangat.',
    };
    updateFormNilai((prev) => ({
      ...prev,
      ekstrakurikuler: [...prev.ekstrakurikuler, newItem],
    }));
  };

  const handleRemoveEkstra = (id: string) => {
    updateFormNilai((prev) => ({
      ...prev,
      ekstrakurikuler: prev.ekstrakurikuler.filter((e) => e.id !== id),
    }));
  };

  const handleSaveSingle = () => {
    if (!currentSantri) return;

    // Merge with existing nilai in map to preserve other subjects
    const existing = nilaiMap[currentSantri.id] || formNilai;
    const merged: NilaiSantri = {
      ...existing,
      akademik: {
        ...existing.akademik,
        ...formNilai.akademik,
      },
      // If wali kelas, also save sikap, ekstra, kehadiran
      ...(!isGuru
        ? {
            sikap: formNilai.sikap,
            ekstrakurikuler: formNilai.ekstrakurikuler,
            kehadiran: formNilai.kehadiran,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    onSaveNilai(merged);
    setPendingDrafts((prev) => {
      const next = { ...prev };
      delete next[currentSantri.id];
      return next;
    });
    setToastMessage(`Nilai untuk santri "${currentSantri.namaLengkap}" berhasil disimpan!`);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const currentIndex = displayedSantriList.findIndex((s) => s.id === selectedSantriId);
  const handlePrev = () => {
    if (currentIndex > 0) {
      handleSelectSantri(displayedSantriList[currentIndex - 1].id);
    }
  };
  const handleNext = () => {
    if (currentIndex < displayedSantriList.length - 1) {
      handleSelectSantri(displayedSantriList[currentIndex + 1].id);
    }
  };

  const handleSaveAndNext = () => {
    handleSaveSingle();
    if (currentIndex < displayedSantriList.length - 1) {
      handleSelectSantri(displayedSantriList[currentIndex + 1].id);
    }
  };

  const activeSubjects = isGuru ? assignedMapelList : mapelList;
  const categories = Array.from(new Set(activeSubjects.map((m) => m.kategori)));
  const rerata = calculateSantriRerata(formNilai, activeSubjects);

  // Download official template matching user requests and screenshots
  const handleDownloadNilaiTemplate = () => {
    try {
      const targetMapels = isGuru ? assignedMapelList : mapelList;
      exportNilaiTemplate(targetMapels, displayedSantriList, nilaiMap, selectedClass);
      setToastMessage(`✓ Template Nilai (${selectedClass}) berhasil diunduh!`);
      setTimeout(() => setToastMessage(''), 3500);
    } catch (err: any) {
      setToastMessage(`Gagal mengunduh template nilai: ${err.message || err}`);
      setTimeout(() => setToastMessage(''), 3500);
    }
  };

  const handleDownloadSantriTemplate = () => {
    try {
      exportSantriTemplate(displayedSantriList, selectedClass);
      setToastMessage(`✓ Template Data Santri (${selectedClass}) berhasil diunduh!`);
      setTimeout(() => setToastMessage(''), 3500);
    } catch (err: any) {
      setToastMessage(`Gagal mengunduh template data santri: ${err.message || err}`);
      setTimeout(() => setToastMessage(''), 3500);
    }
  };

  // If role is guru and admin hasn't assigned any subjects yet
  if (isGuru && assignedMapelList.length === 0) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto py-8">
        <div className="bg-white rounded-3xl border border-amber-200 shadow-sm p-8 text-center space-y-4">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <AlertCircle className="w-8 h-8" />
          </div>
          <div>
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900">
              Mata Pelajaran Belum Ditentukan
            </span>
            <h2 className="text-xl font-black text-slate-900 uppercase mt-2">
              Akun Guru Belum Diberikan Penugasan Mapel
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
              Halo <strong>{currentUser?.namaLengkap || currentUser?.fullName}</strong>.
              Administrator Pondok Pesantren belum menentukan mata pelajaran yang Anda ajarkan.
            </p>
          </div>

          <div className="p-4 bg-amber-50/80 rounded-2xl border border-amber-200 text-xs text-amber-900 text-left space-y-1.5 max-w-md mx-auto">
            <p className="font-bold flex items-center gap-1.5">
              <School className="w-4 h-4 text-amber-700" />
              Langkah Penyelesaian:
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-[11px] text-amber-800">
              <li>Hubungi Administrator atau Kepala Kepesantrenan.</li>
              <li>Minta Admin membuka menu <strong>"Manajemen Akun Guru & Akses"</strong>.</li>
              <li>Klik tombol <strong>Edit</strong> pada akun Anda dan centang mata pelajaran yang Anda ampu.</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-emerald-500 animate-in fade-in slide-in-from-bottom-4">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="font-bold text-xs">{toastMessage}</span>
        </div>
      )}

      {/* Guru Header Info Banner */}
      {isGuru && (
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800">
                Portal Guru Pengajar
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-semibold text-slate-600">
                {currentUser?.namaLengkap || currentUser?.fullName}
              </span>
            </div>
            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">
              Input Nilai Mata Pelajaran yang Diajarkan
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span className="text-[11px] font-bold text-slate-500">Mata Pelajaran Anda:</span>
              {assignedMapelList.map((m) => (
                <span
                  key={m.id}
                  className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200"
                >
                  {m.nama} (KKM: {m.kkm})
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PILIHAN KELAS & SINKRONISASI DATA SANTRI WALI KELAS */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Label & Dropdown */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-slate-700">
              <GraduationCap className={`w-4 h-4 ${isGuru ? 'text-blue-600' : 'text-emerald-600'}`} />
              <label className="text-xs font-black uppercase tracking-wide">
                Pilih Kelas yang Dinilai:
              </label>
            </div>

            <div className="relative">
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className={`px-3.5 py-2 pr-8 rounded-xl text-xs font-black border-2 cursor-pointer shadow-xs transition-all ${
                  isGuru
                    ? 'bg-blue-50/80 border-blue-300 text-blue-950 focus:ring-2 focus:ring-blue-600'
                    : 'bg-emerald-50/80 border-emerald-300 text-emerald-950 focus:ring-2 focus:ring-emerald-600'
                }`}
              >
                <option value="Semua Kelas">Semua Kelas (Total {santriList.length} Santri)</option>
                <optgroup label="Daftar Kelas:">
                  {availableClasses.map((cls) => {
                    const count = studentCountPerClass[cls] || 0;
                    return (
                      <option key={cls} value={cls}>
                        {cls} — ({count} Santri{count > 0 ? ' ✓' : ''})
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            </div>

            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {displayedSantriList.length} Santri{' '}
                {selectedClass !== 'Semua Kelas' ? `di ${selectedClass}` : 'Total'}
              </span>
            </span>
          </div>

          {/* Action Buttons: Template Download, Excel Upload, and Sync */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Download Template Nilai (.xlsx) */}
            <button
              type="button"
              onClick={handleDownloadNilaiTemplate}
              className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-xs border ${
                isGuru
                  ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
              }`}
              title={`Unduh template Excel format resmi untuk kelas ${selectedClass}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template Nilai (.xlsx)</span>
            </button>

            {/* Download Template Data Santri (.xlsx) */}
            <button
              type="button"
              onClick={handleDownloadSantriTemplate}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-xs border border-slate-200"
              title={`Unduh template buku induk santri kelas ${selectedClass}`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
              <span>Template Santri (.xlsx)</span>
            </button>

            {/* Sync Button from Wali Kelas */}
            <button
              type="button"
              onClick={handleSyncData}
              disabled={isRefreshing}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-xs border border-slate-200"
              title="Perbarui data santri terbaru yang diinput oleh Wali Kelas"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Menyinkronkan...' : 'Sinkron Data Wali Kelas'}</span>
            </button>
          </div>
        </div>

        {/* Quick Class Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 mr-1 flex items-center gap-1">
            <School className="w-3 h-3 text-slate-400" />
            Pilih Cepat:
          </span>
          {availableClasses
            .filter((cls) => (studentCountPerClass[cls] || 0) > 0)
            .map((cls) => {
              const count = studentCountPerClass[cls] || 0;
              const isSelected = selectedClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass(cls)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? isGuru
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <span>{cls}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

          {santriList.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedClass('Semua Kelas')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedClass === 'Semua Kelas'
                  ? isGuru
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <span>Semua Santri</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                  selectedClass === 'Semua Kelas'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {santriList.length}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* TAMPILAN PENILAIAN SESUAI NAMA SANTRI */}
      {displayedSantriList.length === 0 ? (
            <div className="bg-white rounded-3xl border border-amber-200 shadow-sm p-8 text-center space-y-4">
              <div className="w-14 h-14 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase">
                  Belum Ada Data Santri di Kelas {selectedClass}
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto mt-1 leading-relaxed">
                  Data santri yang diinput oleh <strong>Wali Kelas {selectedClass}</strong> (melalui menu Identitas Santri atau Import Excel) akan otomatis muncul di sini untuk dinilai per santri.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {availableClasses
                  .filter((c) => (studentCountPerClass[c] || 0) > 0)
                  .map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedClass(c)}
                      className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-xl text-xs font-bold border border-blue-200 cursor-pointer transition-all"
                    >
                      Buka {c} ({studentCountPerClass[c]} Santri)
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => setSelectedClass('Semua Kelas')}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-200 cursor-pointer transition-all"
                >
                  Tampilkan Semua Santri ({santriList.length})
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Student Dropdown Selector Card */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  htmlFor="select-nama-santri"
                  className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2 shrink-0"
                >
                  <Users className={`w-4 h-4 ${isGuru ? 'text-blue-600' : 'text-emerald-600'}`} />
                  <span>
                    Pilih Nama Santri ({displayedSantriList.length} Santri di {selectedClass}):
                  </span>
                </label>

                <div className="flex-1 sm:max-w-md">
                  <select
                    id="select-nama-santri"
                    value={selectedSantriId}
                    onChange={(e) => handleSelectSantri(e.target.value)}
                    className={`w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 cursor-pointer ${
                      isGuru ? 'focus:ring-blue-600' : 'focus:ring-emerald-600'
                    }`}
                  >
                    {displayedSantriList.map((s, idx) => {
                      const sNilai = nilaiMap[s.id];
                      const isGraded =
                        activeSubjects.length > 0 &&
                        activeSubjects.every((m) => {
                          const score = sNilai?.akademik?.[m.id];
                          const t = score?.tulis?.skor;
                          const l = score?.lisan?.skor;
                          return (
                            isDashScore(t) ||
                            (parseScoreNumber(t) || 0) > 0 ||
                            isDashScore(l) ||
                            (parseScoreNumber(l) || 0) > 0
                          );
                        });

                      return (
                        <option key={s.id} value={s.id}>
                          {s.nomorUrutAbsen ? `${s.nomorUrutAbsen}. ` : `${idx + 1}. `}
                          {s.namaLengkap} ({s.nis || 'No NIS'}){isGraded ? ' — ✓ Sudah Dinilai' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Header Selector Card */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg ${
                      isGuru ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {currentSantri?.nomorUrutAbsen || currentIndex + 1}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-black text-slate-900 uppercase">
                        {currentSantri?.namaLengkap}
                      </h2>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
                        NIS: {currentSantri?.nis || '-'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Kelas:{' '}
                      <span className={`font-bold ${isGuru ? 'text-blue-700' : 'text-emerald-700'}`}>
                        {currentSantri?.kelasSaatIni || selectedClass || settings.namaKelas}
                      </span>{' '}
                      • Semester:{' '}
                      <span className={`font-bold ${isGuru ? 'text-blue-700' : 'text-emerald-700'}`}>
                        {settings.semester}
                      </span>{' '}
                      • TA: {settings.tahunPelajaran}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Prev / Next Santri */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrev}
                      disabled={currentIndex <= 0}
                      className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Santri Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4 text-slate-600" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-500 px-1 whitespace-nowrap">
                      {currentIndex + 1} / {displayedSantriList.length}
                    </span>
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={currentIndex >= displayedSantriList.length - 1}
                      className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Santri Selanjutnya"
                    >
                      <ChevronRight className="w-4 h-4 text-slate-600" />
                    </button>
                  </div>

                  {/* Save Button */}
                  <button
                    type="button"
                    onClick={handleSaveSingle}
                    className={`flex items-center gap-2 px-4 py-2.5 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer ${
                      isGuru
                        ? 'bg-blue-700 hover:bg-blue-800 shadow-blue-900/10'
                        : 'bg-emerald-700 hover:bg-emerald-800 shadow-emerald-900/10'
                    }`}
                  >
                    <Save className="w-4 h-4" />
                    Simpan Nilai
                  </button>

                  {/* Save & Next Button */}
                  {currentIndex < displayedSantriList.length - 1 && (
                    <button
                      type="button"
                      onClick={handleSaveAndNext}
                      className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-900/10 transition-all cursor-pointer"
                      title="Simpan nilai santri ini dan langsung buka santri nomor berikutnya"
                    >
                      <span>Simpan & Lanjut</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

          {/* Tabs Navigation (For Wali Kelas: 4 tabs, For Guru: only Nilai Akademik) */}
          {!isGuru && (
            <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('akademik')}
                className={`flex items-center gap-2 px-5 py-3 font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'akademik'
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 rounded-t-xl'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                A. Nilai Akademik (Tulis & Lisan)
                <span className="ml-1 text-[11px] px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-extrabold">
                  Rerata: {rerata.toFixed(1)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('sikap')}
                className={`flex items-center gap-2 px-5 py-3 font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'sikap'
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 rounded-t-xl'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Heart className="w-4 h-4" />
                B. Nilai Sikap (Spiritual & Sosial)
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ekstra')}
                className={`flex items-center gap-2 px-5 py-3 font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'ekstra'
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 rounded-t-xl'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Award className="w-4 h-4" />
                C. Ekstrakurikuler ({formNilai.ekstrakurikuler?.length || 0})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('kehadiran')}
                className={`flex items-center gap-2 px-5 py-3 font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'kehadiran'
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50 rounded-t-xl'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="w-4 h-4" />
                D. Kehadiran / Absensi
              </button>
            </div>
          )}

          {/* TAB 1: NILAI AKADEMIK (TULIS & LISAN) */}
          {(activeTab === 'akademik' || isGuru) && (
            <div className="space-y-6">
              {isGuru && (
                <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-2xl flex items-center justify-between text-xs text-blue-900">
                  <span className="font-bold">
                    Menampilkan {activeSubjects.length} Mata Pelajaran yang Anda Ampu
                  </span>
                  <span className="text-[11px] font-semibold text-blue-700">
                    Nilai otomatis tersinkronisasi ke Raport Kelas
                  </span>
                </div>
              )}

              {categories.map((kategori) => {
                const mapelInCat = activeSubjects.filter((m) => m.kategori === kategori);
                return (
                  <div
                    key={kategori}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                  >
                    <div
                      className={`px-5 py-3 text-white flex items-center justify-between ${
                        isGuru
                          ? 'bg-linear-to-r from-blue-900 to-indigo-900'
                          : 'bg-linear-to-r from-emerald-900 to-teal-900'
                      }`}
                    >
                      <h3 className="font-black text-xs uppercase tracking-wider">
                        {kategori}
                      </h3>
                      <span className="text-[11px] font-bold text-white/80">
                        {mapelInCat.length} Pelajaran
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {mapelInCat.map((mapel) => {
                        const nilaiItem = formNilai.akademik?.[mapel.id];
                        const tulisRaw = nilaiItem?.tulis?.skor ?? 0;
                        const lisanRaw = nilaiItem?.lisan?.skor ?? 0;
                        const tulisIsDash = isDashScore(tulisRaw);
                        const lisanIsDash = isDashScore(lisanRaw);
                        const tulisNum = parseScoreNumber(tulisRaw);
                        const lisanNum = parseScoreNumber(lisanRaw);

                        let rerataMapel: number | null = null;
                        if (tulisNum !== null && lisanNum !== null) {
                          rerataMapel =
                            tulisNum > 0 || lisanNum > 0
                              ? Math.round((tulisNum + lisanNum) / 2)
                              : 0;
                        } else if (tulisNum !== null) {
                          rerataMapel = tulisNum;
                        } else if (lisanNum !== null) {
                          rerataMapel = lisanNum;
                        }

                        const tulisInputVal = tulisIsDash
                          ? '-'
                          : tulisNum && tulisNum > 0
                          ? String(tulisNum)
                          : '';
                        const lisanInputVal = lisanIsDash
                          ? '-'
                          : lisanNum && lisanNum > 0
                          ? String(lisanNum)
                          : '';

                        return (
                          <div
                            key={mapel.id}
                            className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                          >
                            <div className="flex items-center gap-3 md:w-1/3">
                              <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                                {mapel.nomorUrut}
                              </span>
                              <div>
                                <h4 className="font-bold text-xs sm:text-sm text-slate-800">
                                  {mapel.nama}
                                </h4>
                                <span className="text-[10px] text-slate-400 font-semibold">
                                  KKM: {mapel.kkm}
                                </span>
                              </div>
                            </div>

                            {/* Inputs: Tulis & Lisan */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:w-2/3 items-center">
                              {/* 1. Nilai Tulis */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-extrabold uppercase text-slate-500">
                                  Tulis (0-100 / -)
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    inputMode="text"
                                    maxLength={3}
                                    value={tulisInputVal}
                                    placeholder="0 / -"
                                    onChange={(e) =>
                                      handleScoreChange(
                                        mapel.id,
                                        'tulis',
                                        e.target.value,
                                        mapel.kkm
                                      )
                                    }
                                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-bold text-xs focus:bg-white focus:ring-2 focus:ring-emerald-600"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleScoreChange(
                                        mapel.id,
                                        'tulis',
                                        tulisIsDash ? '' : '-',
                                        mapel.kkm
                                      )
                                    }
                                    title="Isi atau hapus strip (-)"
                                    className={`px-2 py-2 rounded-lg text-xs font-black border cursor-pointer transition-colors shrink-0 ${
                                      tulisIsDash
                                        ? 'bg-emerald-700 text-white border-emerald-700'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    -
                                  </button>
                                  <span className="text-xs font-mono font-bold text-emerald-800 w-5 text-center">
                                    {tulisIsDash ? '-' : nilaiItem?.tulis?.huruf || '-'}
                                  </span>
                                </div>
                                <div className="text-[9px] text-slate-400 truncate">
                                  {terbilangAngka(tulisRaw)}
                                </div>
                              </div>

                              {/* 2. Nilai Lisan */}
                              <div className="space-y-1">
                                <label className="text-[10px] font-extrabold uppercase text-slate-500">
                                  Lisan (0-100 / -)
                                </label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    inputMode="text"
                                    maxLength={3}
                                    value={lisanInputVal}
                                    placeholder="0 / -"
                                    onChange={(e) =>
                                      handleScoreChange(
                                        mapel.id,
                                        'lisan',
                                        e.target.value,
                                        mapel.kkm
                                      )
                                    }
                                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-bold text-xs focus:bg-white focus:ring-2 focus:ring-emerald-600"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleScoreChange(
                                        mapel.id,
                                        'lisan',
                                        lisanIsDash ? '' : '-',
                                        mapel.kkm
                                      )
                                    }
                                    title="Isi atau hapus strip (-)"
                                    className={`px-2 py-2 rounded-lg text-xs font-black border cursor-pointer transition-colors shrink-0 ${
                                      lisanIsDash
                                        ? 'bg-emerald-700 text-white border-emerald-700'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    -
                                  </button>
                                  <span className="text-xs font-mono font-bold text-emerald-800 w-5 text-center">
                                    {lisanIsDash ? '-' : nilaiItem?.lisan?.huruf || '-'}
                                  </span>
                                </div>
                                <div className="text-[9px] text-slate-400 truncate">
                                  {terbilangAngka(lisanRaw)}
                                </div>
                              </div>

                              {/* 3. Nilai Akhir / Rerata */}
                              <div className="space-y-1 text-center bg-slate-50 p-2 rounded-xl border border-slate-100">
                                <span className="text-[10px] font-extrabold uppercase text-slate-500 block">
                                  Nilai Akhir
                                </span>
                                <span className="text-sm font-black text-slate-800">
                                  {rerataMapel !== null && rerataMapel > 0 ? rerataMapel : '-'}
                                </span>
                              </div>

                              {/* 4. Status Predikat */}
                              <div className="space-y-1 text-center bg-emerald-50/50 p-2 rounded-xl border border-emerald-100">
                                <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
                                  Predikat
                                </span>
                                <span className="text-xs font-black text-emerald-700">
                                  {rerataMapel === null
                                    ? '-'
                                    : rerataMapel >= mapel.kkm
                                    ? 'Tuntas'
                                    : 'Remidi'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: SIKAP (KHUSUS WALI KELAS) */}
          {!isGuru && activeTab === 'sikap' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-6">
              <h3 className="text-sm font-black uppercase text-slate-800 flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-600" />
                Penilaian Sikap Spiritual & Sosial
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    Deskripsi Sikap Spiritual
                  </label>
                  <textarea
                    rows={4}
                    value={formNilai.sikap?.spiritual || ''}
                    onChange={(e) =>
                      updateFormNilai((prev) => ({
                        ...prev,
                        sikap: { ...prev.sikap, spiritual: e.target.value },
                      }))
                    }
                    placeholder="Contoh: Selalu taat menjalankan ibadah sholat fardhu berjamaah dan istiqomah tilawah Al-Qur'an..."
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    Deskripsi Sikap Sosial
                  </label>
                  <textarea
                    rows={4}
                    value={formNilai.sikap?.sosial || ''}
                    onChange={(e) =>
                      updateFormNilai((prev) => ({
                        ...prev,
                        sikap: { ...prev.sikap, sosial: e.target.value },
                      }))
                    }
                    placeholder="Contoh: Menunjukkan sikap santun, hormat kepada asatidz, dan peduli terhadap teman asrama..."
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EKSTRAKURIKULER (KHUSUS WALI KELAS) */}
          {!isGuru && activeTab === 'ekstra' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase text-slate-800 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-600" />
                  Kegiatan Ekstrakurikuler Santri
                </h3>
                <button
                  type="button"
                  onClick={handleAddEkstra}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Kegiatan
                </button>
              </div>

              <div className="space-y-3">
                {formNilai.ekstrakurikuler?.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Belum ada kegiatan ekstrakurikuler yang ditambahkan untuk santri ini.
                  </p>
                ) : (
                  formNilai.ekstrakurikuler?.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3"
                    >
                      <span className="text-xs font-bold text-slate-400 w-5 text-center">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={item.kegiatan}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateFormNilai((prev) => ({
                            ...prev,
                            ekstrakurikuler: prev.ekstrakurikuler.map((ek) =>
                              ek.id === item.id ? { ...ek, kegiatan: val } : ek
                            ),
                          }));
                        }}
                        placeholder="Nama Kegiatan (contoh: Pramuka / Muhadharah)"
                        className="w-1/3 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={item.keterangan}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateFormNilai((prev) => ({
                            ...prev,
                            ekstrakurikuler: prev.ekstrakurikuler.map((ek) =>
                              ek.id === item.id ? { ...ek, keterangan: val } : ek
                            ),
                          }));
                        }}
                        placeholder="Keterangan / Predikat capaian"
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveEkstra(item.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Hapus"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: KEHADIRAN / ABSENSI (KHUSUS WALI KELAS) */}
          {!isGuru && activeTab === 'kehadiran' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-6">
              <h3 className="text-sm font-black uppercase text-slate-800 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                Catatan Kehadiran / Ketidakhadiran (Hari)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-lg">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-slate-700">
                    Sakit (Hari)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formNilai.kehadiran?.sakit ?? 0}
                    onChange={(e) =>
                      updateFormNilai((prev) => ({
                        ...prev,
                        kehadiran: {
                          ...prev.kehadiran,
                          sakit: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-bold text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-slate-700">
                    Izin (Hari)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formNilai.kehadiran?.izin ?? 0}
                    onChange={(e) =>
                      updateFormNilai((prev) => ({
                        ...prev,
                        kehadiran: {
                          ...prev.kehadiran,
                          izin: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-bold text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-slate-700">
                    Tanpa Keterangan
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formNilai.kehadiran?.tanpaKeterangan ?? 0}
                    onChange={(e) =>
                      updateFormNilai((prev) => ({
                        ...prev,
                        kehadiran: {
                          ...prev.kehadiran,
                          tanpaKeterangan: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-bold text-sm"
                  />
                </div>
              </div>
            </div>
          )}
            </>
          )}
    </div>
  );
};
