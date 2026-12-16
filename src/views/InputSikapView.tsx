import React, { useState, useMemo, useEffect } from 'react';
import { Santri, NilaiSantri, RaportSettings, AppUser } from '../types';
import { KELAS_OPTIONS, createEmptyNilaiSantri } from '../data/defaultData';
import {
  Heart,
  Save,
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

interface InputSikapViewProps {
  santriList: Santri[];
  nilaiMap: Record<string, NilaiSantri>;
  settings: RaportSettings;
  currentUser?: AppUser;
  onSaveNilai: (nilai: NilaiSantri) => void;
  onBatchSaveNilai: (updatedMap: Record<string, NilaiSantri>) => void;
}

interface SikapDraft {
  spiritual: string;
  sosial: string;
}

const DEFAULT_PLACEHOLDER_SPIRITUAL = 'Tulis deskripsi sikap spiritual...';
const DEFAULT_PLACEHOLDER_SOSIAL = 'Tulis deskripsi sikap sosial...';

function cleanSikapText(val?: string): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (
    trimmed === DEFAULT_PLACEHOLDER_SPIRITUAL ||
    trimmed === DEFAULT_PLACEHOLDER_SOSIAL
  ) {
    return '';
  }
  return val;
}

const SIKAP_PRESETS: {
  label: string;
  badgeClass: string;
  spiritual: string;
  sosial: string;
}[] = [
  {
    label: 'Sangat Baik (Teladan)',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
    spiritual:
      'Sangat baik dalam menjalankan ibadah sholat fardhu berjamaah tepat waktu, menjaga adab di masjid, serta tekun dan istiqomah dalam tilawah Al-Qur\'an dan dzikir harian.',
    sosial:
      'Menunjukkan sikap sangat santun, hormat kepada asatidz dan orang tua, jujur, disiplin dalam tata tertib pesantren, serta peduli dan ringan tangan membantu sesama teman.',
  },
  {
    label: 'Baik',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100',
    spiritual:
      'Baik dan tertib dalam melaksanakan ibadah sholat berjamaah, mengikuti kegiatan keagamaan pesantren, serta terus meningkatkan kedisiplinan dalam membaca Al-Qur\'an.',
    sosial:
      'Bersikap sopan terhadap asatidz, mampu bekerja sama dengan baik bersama teman sekelas dan sekamar, serta mematuhi peraturan pondok pesantren dengan baik.',
  },
  {
    label: 'Cukup / Perlu Pembinaan',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
    spiritual:
      'Cukup baik dalam menjalankan ibadah harian, namun perlu terus dibimbing dan ditingkatkan konsistensinya dalam sholat berjamaah tepat waktu dan tadarus Al-Qur\'an.',
    sosial:
      'Cukup baik dalam bergaul dengan teman sebaya, namun perlu terus meningkatkan kedisiplinan, tanggung jawab, dan kepatuhan terhadap tata tertib pesantren.',
  },
];

export const InputSikapView: React.FC<InputSikapViewProps> = ({
  santriList,
  nilaiMap,
  settings,
  currentUser,
  onSaveNilai,
  onBatchSaveNilai,
}) => {
  const ownerKey = (currentUser?.username || currentUser?.id || 'default').trim().toLowerCase();
  const uiStorageKey = `alhikmah_sikap_ui_${ownerKey}`;
  const templateStorageKey = `alhikmah_sikap_template_${ownerKey}`;
  const draftsStorageKey = `alhikmah_sikap_drafts_${ownerKey}`;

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

  // Available classes from santriList + settings + defaults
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

  // Load any unsaved drafts kept across page switches
  const initialPendingDrafts = useMemo(() => {
    try {
      const raw = localStorage.getItem(draftsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, SikapDraft>;
      }
    } catch (e) {}
    return {};
  }, [draftsStorageKey]);

  // Draft map keyed by santri.id for seamless bulk & single editing
  const [drafts, setDrafts] = useState<Record<string, SikapDraft>>(() => {
    const initial: Record<string, SikapDraft> = {};
    santriList.forEach((s) => {
      if (initialPendingDrafts[s.id]) {
        initial[s.id] = initialPendingDrafts[s.id];
      } else {
        const savedSikap = nilaiMap[s.id]?.sikap;
        initial[s.id] = {
          spiritual: cleanSikapText(savedSikap?.spiritual),
          sosial: cleanSikapText(savedSikap?.sosial),
        };
      }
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

  // Sync incoming nilaiMap changes for rows that aren't currently dirty
  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, SikapDraft> = { ...prev };
      santriList.forEach((s) => {
        if (!dirtyIds[s.id]) {
          const savedSikap = nilaiMap[s.id]?.sikap;
          next[s.id] = {
            spiritual: cleanSikapText(savedSikap?.spiritual),
            sosial: cleanSikapText(savedSikap?.sosial),
          };
        }
      });
      return next;
    });
  }, [santriList, nilaiMap]);

  // Persist pending unsaved student drafts across menu/page switches
  useEffect(() => {
    try {
      const pending: Record<string, SikapDraft> = {};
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

  // Bulk template state (persisted per Wali Kelas so user edits NEVER revert to default presets)
  const [bulkSpiritual, setBulkSpiritual] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(templateStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.spiritual === 'string') {
          return parsed.spiritual;
        }
      }
    } catch (e) {}
    return '';
  });
  const [bulkSosial, setBulkSosial] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(templateStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.sosial === 'string') {
          return parsed.sosial;
        }
      }
    } catch (e) {}
    return '';
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        templateStorageKey,
        JSON.stringify({ spiritual: bulkSpiritual, sosial: bulkSosial })
      );
    } catch (e) {}
  }, [bulkSpiritual, bulkSosial, templateStorageKey]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Keep selectedIds valid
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

  const getDraftFor = (santriId: string): SikapDraft => {
    if (drafts[santriId]) return drafts[santriId];
    const saved = nilaiMap[santriId]?.sikap;
    return {
      spiritual: cleanSikapText(saved?.spiritual),
      sosial: cleanSikapText(saved?.sosial),
    };
  };

  const updateDraftField = (
    santriId: string,
    field: 'spiritual' | 'sosial',
    value: string
  ) => {
    setDrafts((prev) => {
      const current = prev[santriId] || getDraftFor(santriId);
      return {
        ...prev,
        [santriId]: {
          ...current,
          [field]: value,
        },
      };
    });
    setDirtyIds((prev) => ({ ...prev, [santriId]: true }));
  };

  const buildUpdatedNilaiRecord = (
    santri: Santri,
    sikapDraft: SikapDraft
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
      sikap: {
        spiritual: sikapDraft.spiritual.trim(),
        sosial: sikapDraft.sosial.trim(),
      },
      updatedAt: new Date().toISOString(),
    };
  };

  const applyTemplateText = (template: string, santri: Santri): string => {
    return template.replace(/\{nama\}/gi, santri.namaLengkap || 'Santri');
  };

  const handleApplyBulk = (target: 'all' | 'empty' | 'selected') => {
    if (!bulkSpiritual.trim() && !bulkSosial.trim()) {
      showToast('Isi template Sikap Spiritual atau Sosial terlebih dahulu.');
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
      const current = nextDrafts[s.id] || getDraftFor(s.id);
      if (target === 'empty') {
        const spiritualEmpty = !current.spiritual.trim();
        const sosialEmpty = !current.sosial.trim();
        if (!spiritualEmpty && !sosialEmpty) return;

        nextDrafts[s.id] = {
          spiritual: spiritualEmpty
            ? applyTemplateText(bulkSpiritual, s)
            : current.spiritual,
          sosial: sosialEmpty
            ? applyTemplateText(bulkSosial, s)
            : current.sosial,
        };
        nextDirty[s.id] = true;
        appliedCount++;
      } else {
        nextDrafts[s.id] = {
          spiritual: bulkSpiritual.trim()
            ? applyTemplateText(bulkSpiritual, s)
            : current.spiritual,
          sosial: bulkSosial.trim()
            ? applyTemplateText(bulkSosial, s)
            : current.sosial,
        };
        nextDirty[s.id] = true;
        appliedCount++;
      }
    });

    setDrafts(nextDrafts);
    setDirtyIds(nextDirty);

    if (appliedCount === 0) {
      showToast('Semua santri sudah memiliki deskripsi sikap.');
    } else {
      showToast(
        `Template diterapkan ke ${appliedCount} santri. Klik "Simpan Semua Sikap" untuk menyimpan.`
      );
    }
  };

  const handleSaveAllBulk = () => {
    const targetList = classSantriList;
    if (targetList.length === 0) return;

    const updatedMap: Record<string, NilaiSantri> = { ...nilaiMap };
    targetList.forEach((s) => {
      const d = getDraftFor(s.id);
      updatedMap[s.id] = buildUpdatedNilaiRecord(s, d);
    });

    onBatchSaveNilai(updatedMap);
    const clearedDirty = { ...dirtyIds };
    targetList.forEach((s) => {
      delete clearedDirty[s.id];
    });
    setDirtyIds(clearedDirty);
    showToast(`Nilai sikap ${targetList.length} santri berhasil disimpan masal!`);
  };

  const handleSaveSingleRow = (santri: Santri) => {
    const d = getDraftFor(santri.id);
    const updated = buildUpdatedNilaiRecord(santri, d);
    onSaveNilai(updated);
    setDirtyIds((prev) => {
      const next = { ...prev };
      delete next[santri.id];
      return next;
    });
    showToast(`Sikap "${santri.namaLengkap}" berhasil disimpan!`);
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

  const filledCount = classSantriList.filter((s) => {
    const d = getDraftFor(s.id);
    return Boolean(d.spiritual.trim() || d.sosial.trim());
  }).length;

  const dirtyCount = classSantriList.filter((s) => dirtyIds[s.id]).length;
  const emptyCount = classSantriList.filter((s) => {
    const d = getDraftFor(s.id);
    return !d.spiritual.trim() || !d.sosial.trim();
  }).length;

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

      {/* Top Header & Mode Switcher */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 uppercase">
              Input Nilai Sikap Santri (Spiritual & Sosial)
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Isi deskripsi sikap secara <strong>masal sekaligus</strong> dengan template atau ubah <strong>satu per satu</strong> per santri.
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
              <span>Simpan Semua Sikap ({classSantriList.length} Santri)</span>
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
                  Template Pengisian Sikap Masal
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Pilih predikat cepat atau tulis deskripsi sendiri, lalu terapkan ke semua santri, santri terpilih, atau yang masih kosong. Gunakan <code className="bg-slate-100 px-1 rounded font-bold text-slate-700">{'{nama}'}</code> bila ingin menyisipkan nama santri otomatis.
                </p>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {SIKAP_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBulkSpiritual(preset.spiritual);
                      setBulkSosial(preset.sosial);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${preset.badgeClass}`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase text-slate-700">
                  Template Deskripsi Sikap Spiritual
                </label>
                <textarea
                  rows={3}
                  value={bulkSpiritual}
                  onChange={(e) => setBulkSpiritual(e.target.value)}
                  placeholder="Tulis template deskripsi sikap spiritual..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase text-slate-700">
                  Template Deskripsi Sikap Sosial
                </label>
                <textarea
                  rows={3}
                  value={bulkSosial}
                  onChange={(e) => setBulkSosial(e.target.value)}
                  placeholder="Tulis template deskripsi sikap sosial..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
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
              <div className="relative w-full sm:w-64">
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
                    <th className="p-3 min-w-[260px]">Sikap Spiritual</th>
                    <th className="p-3 min-w-[260px]">Sikap Sosial</th>
                    <th className="p-3 w-28 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedSantriList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                        Tidak ada santri yang sesuai dengan pencarian.
                      </td>
                    </tr>
                  ) : (
                    displayedSantriList.map((santri, idx) => {
                      const d = getDraftFor(santri.id);
                      const isChecked = selectedIds.includes(santri.id);
                      const isFilled = Boolean(d.spiritual.trim() && d.sosial.trim());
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
                              {isFilled ? (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  ✓ Terisi
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                  Belum Lengkap
                                </span>
                              )}
                              {isDirty && (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Diubah
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <textarea
                              rows={3}
                              value={d.spiritual}
                              onChange={(e) =>
                                updateDraftField(santri.id, 'spiritual', e.target.value)
                              }
                              placeholder="Tulis deskripsi sikap spiritual..."
                              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                            />
                          </td>
                          <td className="p-3">
                            <textarea
                              rows={3}
                              value={d.sosial}
                              onChange={(e) =>
                                updateDraftField(santri.id, 'sosial', e.target.value)
                              }
                              placeholder="Tulis deskripsi sikap sosial..."
                              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                            />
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
                              title="Simpan sikap santri ini"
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
                  <span>Simpan Semua Sikap ({classSantriList.length} Santri)</span>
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
                htmlFor="select-sikap-santri"
                className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2 shrink-0"
              >
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Pilih Santri ({classSantriList.length} Santri):</span>
              </label>

              <div className="flex-1 sm:max-w-md">
                <select
                  id="select-sikap-santri"
                  value={currentSingleSantri.id}
                  onChange={(e) => setSelectedSantriId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                >
                  {classSantriList.map((s, idx) => {
                    const d = getDraftFor(s.id);
                    const isFilled = Boolean(d.spiritual.trim() && d.sosial.trim());
                    return (
                      <option key={s.id} value={s.id}>
                        {s.nomorUrutAbsen ? `${s.nomorUrutAbsen}. ` : `${idx + 1}. `}
                        {s.namaLengkap} ({s.nis || 'No NIS'})
                        {isFilled ? ' — ✓ Terisi' : ' — Belum Diisi'}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Active Student Card & Actions */}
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
                  <span>Simpan Sikap</span>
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
              const singleDraft = getDraftFor(currentSingleSantri.id);
              return (
                <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <h4 className="text-sm font-black uppercase text-slate-800 flex items-center gap-2">
                      <Heart className="w-4 h-4 text-rose-600" />
                      <span>Isi Cepat dengan Pilihan Predikat</span>
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {SIKAP_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setDrafts((prev) => ({
                              ...prev,
                              [currentSingleSantri.id]: {
                                spiritual: preset.spiritual,
                                sosial: preset.sosial,
                              },
                            }));
                            setDirtyIds((prev) => ({
                              ...prev,
                              [currentSingleSantri.id]: true,
                            }));
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${preset.badgeClass}`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase text-slate-700">
                        Deskripsi Sikap Spiritual
                      </label>
                      <textarea
                        rows={6}
                        value={singleDraft.spiritual}
                        onChange={(e) =>
                          updateDraftField(
                            currentSingleSantri.id,
                            'spiritual',
                            e.target.value
                          )
                        }
                        placeholder="Contoh: Selalu taat menjalankan ibadah sholat fardhu berjamaah dan istiqomah tilawah Al-Qur'an..."
                        className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase text-slate-700">
                        Deskripsi Sikap Sosial
                      </label>
                      <textarea
                        rows={6}
                        value={singleDraft.sosial}
                        onChange={(e) =>
                          updateDraftField(
                            currentSingleSantri.id,
                            'sosial',
                            e.target.value
                          )
                        }
                        placeholder="Contoh: Menunjukkan sikap santun, hormat kepada asatidz, dan peduli terhadap teman asrama..."
                        className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )
      )}
    </div>
  );
};
