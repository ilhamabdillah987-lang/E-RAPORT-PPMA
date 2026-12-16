import React, { useState, useMemo, useEffect } from 'react';
import {
  Santri,
  NilaiSantri,
  RaportSettings,
  EkstrakurikulerItem,
  AppUser,
} from '../types';
import { KELAS_OPTIONS, createEmptyNilaiSantri } from '../data/defaultData';
import {
  Award,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Users,
  User,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Sparkles,
  Search,
  CheckSquare,
  Square,
  School,
  ListChecks,
  CopyCheck,
} from 'lucide-react';

interface InputEkstraViewProps {
  santriList: Santri[];
  nilaiMap: Record<string, NilaiSantri>;
  settings: RaportSettings;
  currentUser?: AppUser;
  onSaveNilai: (nilai: NilaiSantri) => void;
  onBatchSaveNilai: (updatedMap: Record<string, NilaiSantri>) => void;
}

const PRESET_KEGIATAN: { kegiatan: string; keterangan: string }[] = [
  {
    kegiatan: 'Pramuka',
    keterangan: 'Sangat baik dalam kedisiplinan, kepemimpinan, dan kerja sama regu.',
  },
  {
    kegiatan: 'Muhadharah (Latihan Pidato)',
    keterangan: 'Baik dan percaya diri dalam menyampaikan pidato serta retorika dakwah.',
  },
  {
    kegiatan: "Tahfidz Al-Qur'an",
    keterangan: 'Tekun dalam menambah hafalan dan menjaga kelancaran murojaah.',
  },
  {
    kegiatan: 'Hadroh / Marawis',
    keterangan: 'Aktif berlatih dan kompak dalam seni musik islami pesantren.',
  },
  {
    kegiatan: 'Kaligrafi / Khat',
    keterangan: 'Terampil dan rapi dalam penulisan seni kaligrafi Arab.',
  },
  {
    kegiatan: 'Pencak Silat / Olahraga',
    keterangan: 'Aktif, sportif, dan memiliki ketahanan fisik yang baik.',
  },
];

const QUICK_PREDIKAT = [
  { label: 'Sangat Baik', text: 'Sangat Baik — Aktif, disiplin, dan berprestasi.' },
  { label: 'Baik', text: 'Baik — Mengikuti kegiatan dengan tertib dan antusias.' },
  { label: 'Cukup', text: 'Cukup — Perlu meningkatkan kehadiran dan keaktifan.' },
];

function makeEkstraId(seed = ''): string {
  return `eks-${seed}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function cloneItems(items?: EkstrakurikulerItem[]): EkstrakurikulerItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    id: item.id || makeEkstraId(),
    kegiatan: item.kegiatan || '',
    keterangan: item.keterangan || '',
  }));
}

export const InputEkstraView: React.FC<InputEkstraViewProps> = ({
  santriList,
  nilaiMap,
  settings,
  currentUser,
  onSaveNilai,
  onBatchSaveNilai,
}) => {
  const ownerKey = (currentUser?.username || currentUser?.id || 'default').trim().toLowerCase();
  const uiStorageKey = `alhikmah_ekstra_ui_${ownerKey}`;
  const templateStorageKey = `alhikmah_ekstra_template_${ownerKey}`;
  const draftsStorageKey = `alhikmah_ekstra_drafts_${ownerKey}`;

  const savedUi = useMemo(() => {
    try {
      const raw = localStorage.getItem(uiStorageKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }, [uiStorageKey]);

  const [mode, setMode] = useState<'masal' | 'satuan'>(
    savedUi?.mode === 'satuan' ? 'satuan' : 'masal'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string>('');

  // Available classes dynamically from santriList + settings + standard options
  const availableClasses = useMemo(() => {
    const fromSantri = Array.from(
      new Set(santriList.map((s) => (s.kelasSaatIni || '').trim()).filter(Boolean))
    );
    const combined = Array.from(
      new Set([...fromSantri, settings.namaKelas, ...KELAS_OPTIONS])
    ).filter(Boolean);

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

  const studentCountPerClass = useMemo(() => {
    const counts: Record<string, number> = {};
    santriList.forEach((s) => {
      const k = (s.kelasSaatIni || settings.namaKelas || '').trim();
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [santriList, settings.namaKelas]);

  const [selectedClass, setSelectedClass] = useState<string>(() => {
    if (typeof savedUi?.selectedClass === 'string' && savedUi.selectedClass.trim()) {
      return savedUi.selectedClass.trim();
    }
    if (santriList.length > 0) {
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
      return 'Semua Kelas';
    }
    return settings.namaKelas || 'Semua Kelas';
  });

  useEffect(() => {
    if (santriList.length === 0 || selectedClass === 'Semua Kelas') return;
    const hasMatch = santriList.some(
      (s) => (s.kelasSaatIni || '').trim().toLowerCase() === selectedClass.trim().toLowerCase()
    );
    if (!hasMatch) {
      const firstWithSantri = santriList.find((s) => (s.kelasSaatIni || '').trim());
      if (firstWithSantri?.kelasSaatIni) {
        setSelectedClass(firstWithSantri.kelasSaatIni.trim());
      }
    }
  }, [santriList, settings.namaKelas]);

  const classSantriList = useMemo(() => {
    let list = santriList;
    if (selectedClass && selectedClass !== 'Semua Kelas') {
      list = santriList.filter(
        (s) => (s.kelasSaatIni || '').trim().toLowerCase() === selectedClass.trim().toLowerCase()
      );
    }
    return [...list].sort((a, b) => {
      const aNo = a.nomorUrutAbsen || 9999;
      const bNo = b.nomorUrutAbsen || 9999;
      if (aNo !== bNo) return aNo - bNo;
      return (a.namaLengkap || '').localeCompare(b.namaLengkap || '');
    });
  }, [santriList, selectedClass]);

  const displayedSantriList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classSantriList;
    return classSantriList.filter(
      (s) =>
        (s.namaLengkap || '').toLowerCase().includes(q) ||
        (s.nis || '').toLowerCase().includes(q)
    );
  }, [classSantriList, searchQuery]);

  // Template and draft keys initialized above for ownerKey

  const initialPendingDrafts = useMemo(() => {
    try {
      const raw = localStorage.getItem(draftsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, EkstrakurikulerItem[]>;
        }
      }
    } catch (e) {}
    return {};
  }, [draftsStorageKey]);

  // Draft map keyed by santri.id
  const [drafts, setDrafts] = useState<Record<string, EkstrakurikulerItem[]>>(() => {
    const initial: Record<string, EkstrakurikulerItem[]> = {};
    santriList.forEach((s) => {
      initial[s.id] = initialPendingDrafts[s.id]
        ? cloneItems(initialPendingDrafts[s.id])
        : cloneItems(nilaiMap[s.id]?.ekstrakurikuler);
    });
    return initial;
  });
  const [dirtyIds, setDirtyIds] = useState<Record<string, boolean>>(() => {
    const flags: Record<string, boolean> = {};
    Object.keys(initialPendingDrafts).forEach((id) => {
      flags[id] = true;
    });
    return flags;
  });

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, EkstrakurikulerItem[]> = { ...prev };
      santriList.forEach((s) => {
        if (!dirtyIds[s.id]) {
          next[s.id] = cloneItems(nilaiMap[s.id]?.ekstrakurikuler);
        }
      });
      return next;
    });
  }, [santriList, nilaiMap]);

  useEffect(() => {
    try {
      const pending: Record<string, EkstrakurikulerItem[]> = {};
      Object.keys(dirtyIds).forEach((id) => {
        if (dirtyIds[id] && drafts[id]) {
          pending[id] = drafts[id];
        }
      });
      if (Object.keys(pending).length > 0) {
        localStorage.setItem(draftsStorageKey, JSON.stringify(pending));
      } else {
        localStorage.removeItem(draftsStorageKey);
      }
    } catch (e) {}
  }, [drafts, dirtyIds, draftsStorageKey]);

  // Bulk template builder state (persisted per Wali Kelas)
  const [bulkItems, setBulkItems] = useState<EkstrakurikulerItem[]>(() => {
    try {
      const raw = localStorage.getItem(templateStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return cloneItems(parsed);
        }
      }
    } catch (e) {}
    return [{ id: makeEkstraId('tpl'), kegiatan: '', keterangan: '' }];
  });

  useEffect(() => {
    try {
      localStorage.setItem(templateStorageKey, JSON.stringify(bulkItems));
    } catch (e) {}
  }, [bulkItems, templateStorageKey]);

  const [bulkApplyStrategy, setBulkApplyStrategy] = useState<'merge' | 'replace'>('merge');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    const validSet = new Set(classSantriList.map((s) => s.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [classSantriList]);

  // Single-student mode state
  const [selectedSantriId, setSelectedSantriId] = useState<string>(() => {
    if (
      typeof savedUi?.selectedSantriId === 'string' &&
      classSantriList.some((s) => s.id === savedUi.selectedSantriId)
    ) {
      return savedUi.selectedSantriId;
    }
    return classSantriList[0]?.id || '';
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        uiStorageKey,
        JSON.stringify({ mode, selectedClass, selectedSantriId })
      );
    } catch (e) {}
  }, [mode, selectedClass, selectedSantriId, uiStorageKey]);

  useEffect(() => {
    if (classSantriList.length > 0) {
      if (!classSantriList.some((s) => s.id === selectedSantriId)) {
        setSelectedSantriId(classSantriList[0].id);
      }
    } else {
      setSelectedSantriId('');
    }
  }, [classSantriList]);

  const currentSingleIndex = Math.max(
    0,
    classSantriList.findIndex((s) => s.id === selectedSantriId)
  );
  const currentSingleSantri = classSantriList[currentSingleIndex] || classSantriList[0];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const getDraftFor = (santriId: string): EkstrakurikulerItem[] => {
    if (drafts[santriId]) return drafts[santriId];
    return cloneItems(nilaiMap[santriId]?.ekstrakurikuler);
  };

  const setDraftFor = (santriId: string, items: EkstrakurikulerItem[]) => {
    setDrafts((prev) => ({
      ...prev,
      [santriId]: items,
    }));
    setDirtyIds((prev) => ({ ...prev, [santriId]: true }));
  };

  const handleAddRowItem = (
    santriId: string,
    preset?: { kegiatan: string; keterangan: string }
  ) => {
    const current = getDraftFor(santriId);
    if (
      preset &&
      current.some(
        (it) => it.kegiatan.trim().toLowerCase() === preset.kegiatan.trim().toLowerCase()
      )
    ) {
      showToast(`Kegiatan "${preset.kegiatan}" sudah ada di daftar santri ini.`);
      return;
    }
    setDraftFor(santriId, [
      ...current,
      {
        id: makeEkstraId(santriId),
        kegiatan: preset?.kegiatan || '',
        keterangan: preset?.keterangan || '',
      },
    ]);
  };

  const handleUpdateRowItem = (
    santriId: string,
    itemId: string,
    field: 'kegiatan' | 'keterangan',
    value: string
  ) => {
    const current = getDraftFor(santriId);
    setDraftFor(
      santriId,
      current.map((it) => (it.id === itemId ? { ...it, [field]: value } : it))
    );
  };

  const handleRemoveRowItem = (santriId: string, itemId: string) => {
    const current = getDraftFor(santriId);
    setDraftFor(
      santriId,
      current.filter((it) => it.id !== itemId)
    );
  };

  const sanitizeItemsForSave = (items: EkstrakurikulerItem[]): EkstrakurikulerItem[] => {
    return items
      .map((it) => ({
        id: it.id || makeEkstraId(),
        kegiatan: (it.kegiatan || '').trim(),
        keterangan: (it.keterangan || '').trim(),
      }))
      .filter((it) => it.kegiatan !== '' || it.keterangan !== '');
  };

  const buildUpdatedNilaiRecord = (
    santri: Santri,
    items: EkstrakurikulerItem[]
  ): NilaiSantri => {
    const existing = nilaiMap[santri.id];
    const base =
      existing ||
      createEmptyNilaiSantri(
        santri.id,
        santri.kelasSaatIni || settings.namaKelas
      );
    return {
      ...base,
      id: existing?.id || `nilai-${santri.id}-${settings.semester}-${settings.tahunPelajaran}`,
      santriId: santri.id,
      kelas: existing?.kelas || santri.kelasSaatIni || settings.namaKelas,
      semester: settings.semester,
      tahunPelajaran: settings.tahunPelajaran,
      ekstrakurikuler: sanitizeItemsForSave(items),
      updatedAt: new Date().toISOString(),
    };
  };

  const handleApplyBulk = (target: 'all' | 'empty' | 'selected') => {
    const validBulkItems = sanitizeItemsForSave(bulkItems);
    if (validBulkItems.length === 0) {
      showToast('Isi minimal 1 kegiatan ekstrakurikuler pada template terlebih dahulu.');
      return;
    }

    const candidates =
      target === 'selected'
        ? displayedSantriList.filter((s) => selectedIds.includes(s.id))
        : displayedSantriList;

    if (candidates.length === 0) {
      showToast(
        target === 'selected'
          ? 'Centang minimal 1 santri terlebih dahulu.'
          : 'Tidak ada data santri yang cocok.'
      );
      return;
    }

    let appliedCount = 0;
    const nextDrafts = { ...drafts };
    const nextDirty = { ...dirtyIds };

    candidates.forEach((s) => {
      const current = sanitizeItemsForSave(nextDrafts[s.id] || getDraftFor(s.id));
      if (target === 'empty' && current.length > 0) {
        return;
      }

      if (bulkApplyStrategy === 'replace' || target === 'empty') {
        nextDrafts[s.id] = validBulkItems.map((it, idx) => ({
          id: makeEkstraId(`${s.id}-${idx}`),
          kegiatan: it.kegiatan,
          keterangan: it.keterangan,
        }));
      } else {
        // Merge by kegiatan name (update existing matching name, append new ones)
        const merged = [...current];
        validBulkItems.forEach((incoming, idx) => {
          const matchIdx = merged.findIndex(
            (m) => m.kegiatan.trim().toLowerCase() === incoming.kegiatan.trim().toLowerCase()
          );
          if (matchIdx >= 0) {
            merged[matchIdx] = {
              ...merged[matchIdx],
              kegiatan: incoming.kegiatan,
              keterangan: incoming.keterangan,
            };
          } else {
            merged.push({
              id: makeEkstraId(`${s.id}-m${idx}`),
              kegiatan: incoming.kegiatan,
              keterangan: incoming.keterangan,
            });
          }
        });
        nextDrafts[s.id] = merged;
      }
      nextDirty[s.id] = true;
      appliedCount++;
    });

    setDrafts(nextDrafts);
    setDirtyIds(nextDirty);

    if (appliedCount === 0) {
      showToast('Semua santri sudah memiliki kegiatan ekstrakurikuler.');
    } else {
      showToast(
        `Template diterapkan ke ${appliedCount} santri. Klik "Simpan Semua Ekskul" untuk menyimpan.`
      );
    }
  };

  const handleSaveAllBulk = () => {
    if (classSantriList.length === 0) return;

    const updatedMap: Record<string, NilaiSantri> = { ...nilaiMap };
    const normalizedDrafts: Record<string, EkstrakurikulerItem[]> = { ...drafts };

    classSantriList.forEach((s) => {
      const items = sanitizeItemsForSave(getDraftFor(s.id));
      normalizedDrafts[s.id] = items;
      updatedMap[s.id] = buildUpdatedNilaiRecord(s, items);
    });

    setDrafts(normalizedDrafts);
    onBatchSaveNilai(updatedMap);

    const clearedDirty = { ...dirtyIds };
    classSantriList.forEach((s) => {
      delete clearedDirty[s.id];
    });
    setDirtyIds(clearedDirty);
    showToast(`Data ekstrakurikuler ${classSantriList.length} santri berhasil disimpan masal!`);
  };

  const handleSaveSingleRow = (santri: Santri) => {
    const cleaned = sanitizeItemsForSave(getDraftFor(santri.id));
    setDrafts((prev) => ({ ...prev, [santri.id]: cleaned }));
    const updated = buildUpdatedNilaiRecord(santri, cleaned);
    onSaveNilai(updated);
    setDirtyIds((prev) => {
      const next = { ...prev };
      delete next[santri.id];
      return next;
    });
    showToast(`Ekstrakurikuler "${santri.namaLengkap}" berhasil disimpan!`);
  };

  const handleSaveSingleAndNext = () => {
    if (!currentSingleSantri) return;
    handleSaveSingleRow(currentSingleSantri);
    if (currentSingleIndex < classSantriList.length - 1) {
      setSelectedSantriId(classSantriList[currentSingleIndex + 1].id);
    }
  };

  const toggleSelectAllDisplayed = () => {
    const displayedIds = displayedSantriList.map((s) => s.id);
    const allSelected =
      displayedIds.length > 0 && displayedIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !displayedIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...displayedIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filledCount = classSantriList.filter(
    (s) => sanitizeItemsForSave(getDraftFor(s.id)).length > 0
  ).length;
  const emptyCount = classSantriList.length - filledCount;
  const dirtyCount = classSantriList.filter((s) => dirtyIds[s.id]).length;

  const allDisplayedSelected =
    displayedSantriList.length > 0 &&
    displayedSantriList.every((s) => selectedIds.includes(s.id));

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-emerald-700 flex items-center gap-3 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">{toastMessage}</span>
        </div>
      )}

      {/* Header & Mode Switcher */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 uppercase">
              Input Ekstrakurikuler Santri
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Tambahkan kegiatan & keterangan ekstrakurikuler secara <strong>masal sekaligus</strong> atau atur <strong>satu per satu</strong> per santri.
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setMode('masal')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
              mode === 'masal'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListChecks className="w-4 h-4" />
            <span>Isi Masal (Semua Santri)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('satuan')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
              mode === 'satuan'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Isi Satu per Satu</span>
          </button>
        </div>
      </div>

      {/* Class Filter & Stats Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-slate-700">
              <School className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-black uppercase tracking-wide">Kelas:</span>
            </div>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="px-3.5 py-2 rounded-xl text-xs font-black border-2 bg-emerald-50/80 border-emerald-300 text-emerald-950 focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="Semua Kelas">Semua Kelas ({santriList.length} Santri)</option>
              {availableClasses
                .filter((cls) => (studentCountPerClass[cls] || 0) > 0 || cls === settings.namaKelas)
                .map((cls) => (
                  <option key={cls} value={cls}>
                    {cls} ({studentCountPerClass[cls] || 0} Santri)
                  </option>
                ))}
            </select>

            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {filledCount} / {classSantriList.length} Santri Terisi
              </span>
            </span>

            {dirtyCount > 0 && (
              <span className="text-xs font-bold text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                {dirtyCount} perubahan belum disimpan
              </span>
            )}
          </div>

          {mode === 'masal' && classSantriList.length > 0 && (
            <button
              type="button"
              onClick={handleSaveAllBulk}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-900/10 cursor-pointer transition-all"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Semua Ekskul ({classSantriList.length} Santri)</span>
            </button>
          )}
        </div>
      </div>

      {classSantriList.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-black text-slate-800 uppercase">
            Belum Ada Data Santri pada Kelas Ini
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tambahkan santri melalui menu <strong>Input Identitas Santri</strong> atau <strong>Import & Export Template</strong> terlebih dahulu, atau pilih opsi <strong>Semua Kelas</strong>.
          </p>
        </div>
      ) : mode === 'masal' ? (
        <>
          {/* Bulk Template Builder */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-800 uppercase flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Template Pengisian Ekstrakurikuler Masal
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Susun daftar kegiatan di bawah (bisa lebih dari satu), pilih cara penerapan, lalu terapkan ke semua santri, santri terpilih, atau yang masih kosong.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setBulkItems((prev) => [
                    ...prev,
                    { id: makeEkstraId('tpl'), kegiatan: '', keterangan: '' },
                  ])
                }
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all self-start sm:self-auto shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Baris Template</span>
              </button>
            </div>

            {/* Quick Preset Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">
                Tambah Cepat ke Template:
              </span>
              {PRESET_KEGIATAN.map((preset) => (
                <button
                  key={preset.kegiatan}
                  type="button"
                  onClick={() => {
                    setBulkItems((prev) => {
                      if (
                        prev.some(
                          (p) =>
                            p.kegiatan.trim().toLowerCase() ===
                            preset.kegiatan.toLowerCase()
                        )
                      ) {
                        return prev;
                      }
                      const hasEmptyOnly =
                        prev.length === 1 && !prev[0].kegiatan.trim() && !prev[0].keterangan.trim();
                      if (hasEmptyOnly) {
                        return [{ id: makeEkstraId('tpl'), ...preset }];
                      }
                      return [...prev, { id: makeEkstraId('tpl'), ...preset }];
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 cursor-pointer transition-colors"
                >
                  + {preset.kegiatan}
                </button>
              ))}
            </div>

            {/* Bulk Template Rows */}
            <div className="space-y-2.5">
              {bulkItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <span className="text-xs font-black text-slate-400 w-6 text-center hidden sm:inline">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={item.kegiatan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBulkItems((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, kegiatan: val } : it))
                      );
                    }}
                    placeholder="Nama Kegiatan (mis. Pramuka, Muhadharah)"
                    className="sm:w-1/3 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:ring-2 focus:ring-emerald-600"
                  />
                  <input
                    type="text"
                    value={item.keterangan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBulkItems((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, keterangan: val } : it))
                      );
                    }}
                    placeholder="Keterangan perkembangan / predikat..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setBulkItems((prev) =>
                        prev.length > 1
                          ? prev.filter((it) => it.id !== item.id)
                          : [{ id: makeEkstraId('tpl'), kegiatan: '', keterangan: '' }]
                      )
                    }
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl cursor-pointer self-end sm:self-center"
                    title="Hapus baris"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Apply Strategy & Target Buttons */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setBulkApplyStrategy('merge')}
                    className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                      bulkApplyStrategy === 'merge'
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Tambahkan / Gabung
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkApplyStrategy('replace')}
                    className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-all ${
                      bulkApplyStrategy === 'replace'
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Ganti Daftar Ekskul
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleApplyBulk('all')}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
                >
                  <CopyCheck className="w-4 h-4" />
                  <span>Terapkan ke Semua ({displayedSantriList.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyBulk('empty')}
                  className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <span>Isi yang Kosong Saja ({emptyCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyBulk('selected')}
                  disabled={selectedIds.length === 0}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>Terapkan ke Terpilih ({selectedIds.length})</span>
                </button>
              </div>

              {/* Search input */}
              <div className="relative w-full lg:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama atau NIS santri..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {/* Bulk Editable Table */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase text-[11px]">
                  <tr>
                    <th className="p-3 w-10 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllDisplayed}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
                        title="Pilih Semua / Batal Pilih"
                      >
                        {allDisplayedSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="p-3 w-12 text-center">No</th>
                    <th className="p-3 min-w-[180px]">Nama Santri</th>
                    <th className="p-3 min-w-[420px]">Daftar Kegiatan & Keterangan Ekstrakurikuler</th>
                    <th className="p-3 w-28 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedSantriList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400 font-medium">
                        Tidak ada santri yang sesuai dengan pencarian.
                      </td>
                    </tr>
                  ) : (
                    displayedSantriList.map((santri, idx) => {
                      const items = getDraftFor(santri.id);
                      const validCount = sanitizeItemsForSave(items).length;
                      const isChecked = selectedIds.includes(santri.id);
                      const isDirty = Boolean(dirtyIds[santri.id]);

                      return (
                        <tr
                          key={santri.id}
                          className={`align-top transition-colors ${
                            isChecked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/60'
                          }`}
                        >
                          <td className="p-3 text-center pt-4">
                            <button
                              type="button"
                              onClick={() => toggleSelectOne(santri.id)}
                              className="p-1 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-700" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                          </td>
                          <td className="p-3 text-center font-bold text-slate-500 pt-4">
                            {santri.nomorUrutAbsen || idx + 1}
                          </td>
                          <td className="p-3 pt-3.5">
                            <div className="font-bold text-slate-900">{santri.namaLengkap}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              NIS: {santri.nis || '-'} · {santri.kelasSaatIni}
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {validCount > 0 ? (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  ✓ {validCount} Kegiatan
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                  Belum Diisi
                                </span>
                              )}
                              {isDirty && (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Diubah
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 space-y-2">
                            {items.length === 0 ? (
                              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                                <span className="text-[11px] text-slate-400 italic">
                                  Belum ada kegiatan ekstrakurikuler
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddRowItem(santri.id)}
                                  className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Tambah
                                </button>
                              </div>
                            ) : (
                              <>
                                {items.map((item) => (
                                  <div key={item.id} className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={item.kegiatan}
                                      onChange={(e) =>
                                        handleUpdateRowItem(
                                          santri.id,
                                          item.id,
                                          'kegiatan',
                                          e.target.value
                                        )
                                      }
                                      placeholder="Nama Kegiatan"
                                      className="w-1/3 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-600"
                                    />
                                    <input
                                      type="text"
                                      value={item.keterangan}
                                      onChange={(e) =>
                                        handleUpdateRowItem(
                                          santri.id,
                                          item.id,
                                          'keterangan',
                                          e.target.value
                                        )
                                      }
                                      placeholder="Keterangan perkembangan..."
                                      className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-emerald-600"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveRowItem(santri.id, item.id)}
                                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                                      title="Hapus kegiatan"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => handleAddRowItem(santri.id)}
                                  className="px-2.5 py-1 bg-slate-50 hover:bg-emerald-50 text-emerald-700 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Tambah Kegiatan
                                </button>
                              </>
                            )}
                          </td>
                          <td className="p-3 text-center pt-3.5 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveSingleRow(santri)}
                              className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                isDirty
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                  : 'bg-slate-100 hover:bg-emerald-700 text-slate-700 hover:text-white'
                              }`}
                              title="Simpan ekstrakurikuler santri ini"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSantriId(santri.id);
                                setMode('satuan');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 hover:bg-slate-200 text-slate-600 border border-slate-200 cursor-pointer transition-colors"
                            >
                              Buka Satuan
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {displayedSantriList.length > 0 && (
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500 font-medium">
                  Menampilkan <strong>{displayedSantriList.length}</strong> santri. Perubahan dapat disimpan sekaligus atau per baris.
                </p>
                <button
                  type="button"
                  onClick={handleSaveAllBulk}
                  className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Semua Ekskul ({classSantriList.length} Santri)</span>
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        /* MODE 2: ISI SATU PER SATU */
        currentSingleSantri && (
          <div className="space-y-5">
            {/* Student Dropdown Selector */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label
                htmlFor="select-ekstra-santri"
                className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2 shrink-0"
              >
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Pilih Santri ({classSantriList.length} Santri):</span>
              </label>

              <div className="flex-1 sm:max-w-md">
                <select
                  id="select-ekstra-santri"
                  value={currentSingleSantri.id}
                  onChange={(e) => setSelectedSantriId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                >
                  {classSantriList.map((s, idx) => {
                    const count = sanitizeItemsForSave(getDraftFor(s.id)).length;
                    return (
                      <option key={s.id} value={s.id}>
                        {s.nomorUrutAbsen ? `${s.nomorUrutAbsen}. ` : `${idx + 1}. `}
                        {s.namaLengkap} ({s.nis || 'No NIS'})
                        {count > 0 ? ` — ✓ ${count} Ekskul` : ' — Belum Diisi'}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Active Student Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-lg shrink-0">
                  {currentSingleSantri.nomorUrutAbsen || currentSingleIndex + 1}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black text-slate-900 uppercase">
                      {currentSingleSantri.namaLengkap}
                    </h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
                      NIS: {currentSingleSantri.nis || '-'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Kelas:{' '}
                    <span className="font-bold text-emerald-700">
                      {currentSingleSantri.kelasSaatIni || settings.namaKelas}
                    </span>{' '}
                    • Semester:{' '}
                    <span className="font-bold text-emerald-700">{settings.semester}</span>{' '}
                    • TA: {settings.tahunPelajaran}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentSingleIndex > 0) {
                        setSelectedSantriId(classSantriList[currentSingleIndex - 1].id);
                      }
                    }}
                    disabled={currentSingleIndex <= 0}
                    className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    title="Santri Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-600" />
                  </button>
                  <span className="text-[11px] font-bold text-slate-500 px-1 whitespace-nowrap">
                    {currentSingleIndex + 1} / {classSantriList.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentSingleIndex < classSantriList.length - 1) {
                        setSelectedSantriId(classSantriList[currentSingleIndex + 1].id);
                      }
                    }}
                    disabled={currentSingleIndex >= classSantriList.length - 1}
                    className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    title="Santri Selanjutnya"
                  >
                    <ChevronRight className="w-4 h-4 text-slate-600" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleSaveSingleRow(currentSingleSantri)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-900/10 cursor-pointer transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Ekskul</span>
                </button>

                {currentSingleIndex < classSantriList.length - 1 && (
                  <button
                    type="button"
                    onClick={handleSaveSingleAndNext}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-900/10 cursor-pointer transition-all"
                  >
                    <span>Simpan & Lanjut</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Single Student Form */}
            {(() => {
              const singleItems = getDraftFor(currentSingleSantri.id);
              return (
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <h4 className="text-sm font-black uppercase text-slate-800 flex items-center gap-2">
                      <Award className="w-4 h-4 text-emerald-600" />
                      <span>Daftar Kegiatan Ekstrakurikuler ({singleItems.length})</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => handleAddRowItem(currentSingleSantri.id)}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-all self-start sm:self-auto"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Kegiatan</span>
                    </button>
                  </div>

                  {/* Quick-Add Preset Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">
                      Tambah Cepat:
                    </span>
                    {PRESET_KEGIATAN.map((preset) => (
                      <button
                        key={preset.kegiatan}
                        type="button"
                        onClick={() => handleAddRowItem(currentSingleSantri.id, preset)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 cursor-pointer transition-colors"
                      >
                        + {preset.kegiatan}
                      </button>
                    ))}
                  </div>

                  {singleItems.length === 0 ? (
                    <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-2 bg-slate-50/40">
                      <p className="text-xs text-slate-500 font-medium">
                        Belum ada kegiatan ekstrakurikuler yang ditambahkan untuk santri ini.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Klik tombol <strong>Tambah Kegiatan</strong> atau pilih salah satu tombol <strong>Tambah Cepat</strong> di atas.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {singleItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-emerald-800 uppercase">
                              Kegiatan #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {QUICK_PREDIKAT.map((qp) => (
                                <button
                                  key={qp.label}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateRowItem(
                                      currentSingleSantri.id,
                                      item.id,
                                      'keterangan',
                                      qp.text
                                    )
                                  }
                                  className="px-2 py-1 rounded-md text-[10px] font-bold bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 border border-slate-200 cursor-pointer"
                                >
                                  {qp.label}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveRowItem(currentSingleSantri.id, item.id)
                                }
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer ml-1"
                                title="Hapus kegiatan"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                Nama Kegiatan / Program
                              </label>
                              <input
                                type="text"
                                value={item.kegiatan}
                                onChange={(e) =>
                                  handleUpdateRowItem(
                                    currentSingleSantri.id,
                                    item.id,
                                    'kegiatan',
                                    e.target.value
                                  )
                                }
                                placeholder="Contoh: Pramuka / Muhadharah"
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:ring-2 focus:ring-emerald-600"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                Keterangan Perkembangan
                              </label>
                              <input
                                type="text"
                                value={item.keterangan}
                                onChange={(e) =>
                                  handleUpdateRowItem(
                                    currentSingleSantri.id,
                                    item.id,
                                    'keterangan',
                                    e.target.value
                                  )
                                }
                                placeholder="Contoh: Sangat baik dalam kedisiplinan dan kepemimpinan..."
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )
      )}
    </div>
  );
};
