import React, { useState, useEffect, useMemo } from 'react';
import { Santri, RaportSettings, MataPelajaran, NilaiSantri, PrintOptions } from '../types';
import { RaportCover } from '../components/raport/RaportCover';
import { RaportIdentitas } from '../components/raport/RaportIdentitas';
import { RaportAkademik } from '../components/raport/RaportAkademik';
import { RaportSikap } from '../components/raport/RaportSikap';
import { RaportEkstraAbsensi } from '../components/raport/RaportEkstraAbsensi';
import { RaportLegger } from '../components/raport/RaportLegger';
import { exportLeggerXLSX } from '../utils/excelTemplates';
import { Printer, CheckSquare, Square, ZoomIn, ZoomOut, AlertCircle, Eye, EyeOff, Layers, FileSpreadsheet } from 'lucide-react';

interface PrintRaportViewProps {
  santriList: Santri[];
  settings: RaportSettings;
  mapelList: MataPelajaran[];
  nilaiMap: Record<string, NilaiSantri>;
  currentUser?: { id?: string; username?: string } | null;
  onToggleWatermark?: (showWatermark: boolean) => void;
}

export const PrintRaportView: React.FC<PrintRaportViewProps> = ({
  santriList,
  settings,
  mapelList,
  nilaiMap,
  currentUser,
  onToggleWatermark,
}) => {
  const showWatermark = settings.showWatermark !== false;
  const ownerKey = (currentUser?.username || currentUser?.id || 'default').trim().toLowerCase();
  const printStorageKey = `alhikmah_print_opts_${ownerKey}`;

  const savedPrintState = (() => {
    try {
      const raw = localStorage.getItem(printStorageKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  })();

  const [selectedTarget, setSelectedTarget] = useState<'single' | 'all'>(
    savedPrintState?.selectedTarget === 'all' ? 'all' : 'single'
  );
  const [selectedSantriId, setSelectedSantriId] = useState<string>(
    savedPrintState?.selectedSantriId &&
      santriList.some((s) => s.id === savedPrintState.selectedSantriId)
      ? savedPrintState.selectedSantriId
      : santriList[0]?.id || ''
  );
  const [zoomScale, setZoomScale] = useState<number>(0.85);

  useEffect(() => {
    if (!santriList.some((s) => s.id === selectedSantriId)) {
      setSelectedSantriId(santriList[0]?.id || '');
    }
  }, [santriList, selectedSantriId]);

  const classGroups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; santri: Santri[] }>();
    santriList.forEach((s) => {
      const label = (s.kelasSaatIni || '').trim() || settings.namaKelas || 'Tanpa Kelas';
      const key = label.toUpperCase();
      const existing = map.get(key);
      if (existing) {
        existing.santri.push(s);
      } else {
        map.set(key, { key, label, santri: [s] });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'id', { numeric: true, sensitivity: 'base' })
    );
  }, [santriList, settings.namaKelas]);

  const [leggerSplitMode, setLeggerSplitMode] = useState<'per-class' | 'combined'>(
    savedPrintState?.leggerSplitMode === 'combined' ? 'combined' : 'per-class'
  );
  const [leggerSelectedClass, setLeggerSelectedClass] = useState<string>(
    typeof savedPrintState?.leggerSelectedClass === 'string' && savedPrintState.leggerSelectedClass
      ? savedPrintState.leggerSelectedClass
      : 'all'
  );
  const [leggerViewMode, setLeggerViewMode] = useState<'ringkas' | 'lengkap'>(
    savedPrintState?.leggerViewMode === 'lengkap' ? 'lengkap' : 'ringkas'
  );

  useEffect(() => {
    if (
      leggerSelectedClass !== 'all' &&
      !classGroups.some((g) => g.key === leggerSelectedClass)
    ) {
      setLeggerSelectedClass('all');
    }
  }, [classGroups, leggerSelectedClass]);

  const [printOptions, setPrintOptions] = useState<PrintOptions>(() => {
    if (savedPrintState?.printOptions && typeof savedPrintState.printOptions === 'object') {
      return {
        cover: Boolean(savedPrintState.printOptions.cover ?? true),
        identitas: Boolean(savedPrintState.printOptions.identitas ?? true),
        akademik: Boolean(savedPrintState.printOptions.akademik ?? true),
        sikap: Boolean(savedPrintState.printOptions.sikap ?? true),
        ekstraAbsensi: Boolean(savedPrintState.printOptions.ekstraAbsensi ?? true),
        legger: Boolean(savedPrintState.printOptions.legger ?? false),
      };
    }
    return {
      cover: true,
      identitas: true,
      akademik: true,
      sikap: true,
      ekstraAbsensi: true,
      legger: false,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        printStorageKey,
        JSON.stringify({
          selectedTarget,
          selectedSantriId,
          printOptions,
          leggerSplitMode,
          leggerSelectedClass,
          leggerViewMode,
        })
      );
    } catch (e) {}
  }, [
    selectedTarget,
    selectedSantriId,
    printOptions,
    leggerSplitMode,
    leggerSelectedClass,
    leggerViewMode,
    printStorageKey,
  ]);

  const toggleOption = (key: keyof PrintOptions) => {
    setPrintOptions((prev: PrintOptions) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectAll = () => {
    setPrintOptions({
      cover: true,
      identitas: true,
      akademik: true,
      sikap: true,
      ekstraAbsensi: true,
      legger: true,
    });
  };

  const selectNilaiOnly = () => {
    setPrintOptions({
      cover: false,
      identitas: false,
      akademik: true,
      sikap: true,
      ekstraAbsensi: true,
      legger: false,
    });
  };

  const selectLeggerOnly = () => {
    setPrintOptions({
      cover: false,
      identitas: false,
      akademik: false,
      sikap: false,
      ekstraAbsensi: false,
      legger: true,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const targetSantriList =
    selectedTarget === 'all'
      ? santriList
      : santriList.filter((s) => s.id === selectedSantriId);

  const selectedClassGroup = classGroups.find((g) => g.key === leggerSelectedClass);
  const targetLeggerGroups =
    leggerSelectedClass === 'all'
      ? classGroups
      : selectedClassGroup
      ? [selectedClassGroup]
      : classGroups;
  const combinedLeggerSantri =
    leggerSelectedClass === 'all'
      ? santriList
      : selectedClassGroup?.santri || santriList;

  return (
    <div className="space-y-6">
      {/* Control Panel (Hidden when printing) */}
      <div className="no-print bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-black text-slate-900 uppercase">
              Cetak Lembar Raport Santri
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Pilih lembar yang ingin dicetak sesuai kebutuhan, lalu klik tombol Cetak
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Zoom Controls for UI Preview */}
            <div className="hidden sm:flex items-center bg-slate-100 rounded-xl p-1 text-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(0.5, z - 0.1))}
                className="p-1.5 hover:bg-white rounded-lg cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2">{Math.round(zoomScale * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(1.1, z + 0.1))}
                className="p-1.5 hover:bg-white rounded-lg cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-900/10 cursor-pointer transition-all active:scale-[0.98]"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        {/* Target & Options */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Target Santri */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-slate-700 block">
              Sasaran Santri yang Dicetak
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedTarget('single')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  selectedTarget === 'single'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Satu Santri Saja
              </button>
              <button
                type="button"
                onClick={() => setSelectedTarget('all')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  selectedTarget === 'all'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Semua Santri ({santriList.length}) Sekaligus
              </button>
            </div>

            {selectedTarget === 'single' && (
              <select
                value={selectedSantriId}
                onChange={(e) => setSelectedSantriId(e.target.value)}
                className="w-full mt-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-600"
              >
                {santriList.map((s) => (
                  <option key={s.id} value={s.id}>
                    Absen {s.nomorUrutAbsen} - {s.namaLengkap} ({s.nis})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Quick Presets */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-slate-700 block">
              Pilihan Preset Lembar
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={selectAll}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
              >
                Semua Lembar
              </button>
              <button
                type="button"
                onClick={selectNilaiOnly}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
              >
                Raport Nilai Lengkap
              </button>
              <button
                type="button"
                onClick={selectLeggerOnly}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
              >
                Hanya Legger Nilai
              </button>
            </div>

            {onToggleWatermark && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-800 block">
                    Watermark Logo (Tengah Tiap Lembar)
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Transparan agar tulisan raport tetap jelas terbaca
                  </span>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatermark(true)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showWatermark
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Tampilkan
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWatermark(false)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !showWatermark
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    Tidak Tampil
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 6 Checkbox Cards required by user */}
        <div className="pt-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
            Pilihan Cetak Lembar Raport:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {/* 1. Cover */}
            <div
              onClick={() => toggleOption('cover')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.cover
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.cover ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Halaman Cover</span>
            </div>

            {/* 2. Identitas */}
            <div
              onClick={() => toggleOption('identitas')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.identitas
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.identitas ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Halaman Identitas</span>
            </div>

            {/* 3. Akademik */}
            <div
              onClick={() => toggleOption('akademik')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.akademik
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.akademik ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Nilai Akademik</span>
            </div>

            {/* 4. Sikap */}
            <div
              onClick={() => toggleOption('sikap')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.sikap
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.sikap ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Nilai Sikap</span>
            </div>

            {/* 5. Ekstra & Absensi */}
            <div
              onClick={() => toggleOption('ekstraAbsensi')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.ekstraAbsensi
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.ekstraAbsensi ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Ekstrakurikuler & Absensi</span>
            </div>

            {/* 6. Legger */}
            <div
              onClick={() => toggleOption('legger')}
              className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center gap-2 ${
                printOptions.legger
                  ? 'bg-emerald-50/70 border-emerald-500 text-emerald-900 font-bold'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              {printOptions.legger ? (
                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span>Legger Nilai</span>
            </div>
          </div>
        </div>

        {/* Pengaturan Legger Per Kelas */}
        {printOptions.legger && (
          <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wide text-emerald-950">
                    Pengaturan Legger Nilai Per Kelas
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    {classGroups.length > 1
                      ? `Terdeteksi ${classGroups.length} kelas berbeda — setiap kelas dapat dicetak dan diurutkan rankingnya pada lembar terpisah.`
                      : `Menampilkan legger untuk kelas ${classGroups[0]?.label || settings.namaKelas}.`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  exportLeggerXLSX(
                    mapelList,
                    leggerSelectedClass === 'all' ? santriList : combinedLeggerSantri,
                    nilaiMap,
                    {
                      ...settings,
                      namaKelas: selectedClassGroup?.label || settings.namaKelas,
                    },
                    selectedClassGroup?.label || '',
                    leggerSelectedClass === 'all' && leggerSplitMode === 'per-class'
                  )
                }
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {leggerSelectedClass === 'all' && leggerSplitMode === 'per-class' && classGroups.length > 1
                  ? 'Export Excel (Pisah Sheet Per Kelas)'
                  : `Export Excel (${selectedClassGroup?.label || 'Semua'})`}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Mode Pemisahan Lembar Legger
                </label>
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setLeggerSplitMode('per-class')}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      leggerSplitMode === 'per-class'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pisah Per Kelas
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeggerSplitMode('combined')}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      leggerSplitMode === 'combined'
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Gabung Semua Kelas
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Pilih Kelas Legger yang Ditampilkan
                </label>
                <select
                  value={leggerSelectedClass}
                  onChange={(e) => setLeggerSelectedClass(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="all">
                    {leggerSplitMode === 'per-class'
                      ? `Semua Kelas (${classGroups.length} Kelas — Dipisah Per Lembar)`
                      : `Semua Kelas (${santriList.length} Santri Digabung)`}
                  </option>
                  {classGroups.map((g) => (
                    <option key={g.key} value={g.key}>
                      Kelas {g.label} ({g.santri.length} Santri)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Panduan Cetak Pas Full A4 & Hilangkan Margin Biru */}
        <div className="bg-emerald-50 border-2 border-emerald-300/80 rounded-2xl p-4 text-xs text-emerald-950 space-y-2">
          <div className="flex items-center gap-2 font-black text-emerald-900 uppercase tracking-wide">
            <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Petunjuk Cetak Full A4 & Menghilangkan Garis Margin Biru:</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pt-1 text-[11px] font-medium leading-relaxed">
            <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200">
              <span className="font-bold text-emerald-800 block mb-0.5">1. Hilangkan Garis Biru</span>
              Pada menu dialog cetak, di bagian <strong className="text-slate-900">Margins</strong>, ubah dari <span className="bg-amber-100 text-amber-900 px-1 rounded font-bold">Custom</span> ke <span className="bg-emerald-100 text-emerald-900 px-1 rounded font-bold">None</span> atau <span className="bg-emerald-100 text-emerald-900 px-1 rounded font-bold">Default</span>. Kotak garis margin biru akan langsung hilang.
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200">
              <span className="font-bold text-emerald-800 block mb-0.5">2. Kertas Pas Penuh A4</span>
              Pastikan <strong className="text-slate-900">Paper size</strong> adalah <span className="bg-emerald-100 text-emerald-900 px-1 rounded font-bold">A4</span> dan <strong className="text-slate-900">Scale</strong> adalah <span className="bg-emerald-100 text-emerald-900 px-1 rounded font-bold">Default (100%)</span>.
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200">
              <span className="font-bold text-emerald-800 block mb-0.5">3. Hapus Teks Tepi Header</span>
              <strong className="text-slate-900">Hilangkan centang</strong> pada <span className="bg-slate-100 text-slate-800 px-1 rounded font-bold">Headers and footers</span> agar tidak tercetak tanggal dan link URL website.
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-emerald-200">
              <span className="font-bold text-emerald-800 block mb-0.5">4. Tajamkan Tabel & Logo</span>
              <strong className="text-slate-900">Beri centang</strong> pada <span className="bg-emerald-100 text-emerald-900 px-1 rounded font-bold">Background graphics</span> agar warna kop dan border tabel tercetak tajam.
            </div>
          </div>
        </div>
      </div>

      {/* Print Document Container / Live Preview */}
      <div className="print-container-wrapper overflow-x-auto pb-16 flex justify-center bg-slate-100/70 p-4 sm:p-6 rounded-3xl border border-slate-200/80 print:p-0 print:m-0 print:border-none print:bg-white print:rounded-none print:overflow-visible print:w-full print:block">
        <div
          id="raport-print-area"
          style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top center' }}
          className="print:scale-100 print:transform-none space-y-8 print:space-y-0 transition-transform duration-200 w-[210mm] max-w-[210mm] shrink-0 print:w-[210mm] print:max-w-[210mm] print:mx-auto print:bg-white print:p-0 print:m-0 print:border-none print:shadow-none"
        >
          {/* Loop over students to be printed */}
          {targetSantriList.map((santri) => {
            const n = nilaiMap[santri.id];
            return (
              <React.Fragment key={santri.id}>
                {/* 1. Cover */}
                {printOptions.cover && (
                  <RaportCover santri={santri} settings={settings} />
                )}

                {/* 2. Identitas */}
                {printOptions.identitas && (
                  <RaportIdentitas santri={santri} settings={settings} />
                )}

                {/* 3. Akademik */}
                {printOptions.akademik && (
                  <RaportAkademik
                    santri={santri}
                    settings={settings}
                    mapelList={mapelList}
                    nilaiSantri={n}
                  />
                )}

                {/* 4. Sikap */}
                {printOptions.sikap && (
                  <RaportSikap
                    santri={santri}
                    settings={settings}
                    nilaiSantri={n}
                  />
                )}

                {/* 5. Ekstra & Absensi */}
                {printOptions.ekstraAbsensi && (
                  <RaportEkstraAbsensi
                    santri={santri}
                    settings={settings}
                    nilaiSantri={n}
                  />
                )}
              </React.Fragment>
            );
          })}

          {/* 6. Legger Nilai (Pisah Per Kelas atau Gabungan) */}
          {printOptions.legger &&
            (leggerSplitMode === 'per-class' ? (
              targetLeggerGroups.map((group) => (
                <RaportLegger
                  key={group.key}
                  santriList={group.santri}
                  settings={settings}
                  mapelList={mapelList}
                  nilaiMap={nilaiMap}
                  className={group.label}
                  viewMode={leggerViewMode}
                  onViewModeChange={setLeggerViewMode}
                />
              ))
            ) : (
              <RaportLegger
                santriList={combinedLeggerSantri}
                settings={settings}
                mapelList={mapelList}
                nilaiMap={nilaiMap}
                className={leggerSelectedClass !== 'all' ? selectedClassGroup?.label : undefined}
                viewMode={leggerViewMode}
                onViewModeChange={setLeggerViewMode}
              />
            ))}
        </div>
      </div>
    </div>
  );
};
