import React, { useState, useEffect, useRef } from 'react';
import { RaportSettings, AppUser } from '../types';
import { KELAS_OPTIONS } from '../data/defaultData';
import { Save, CheckCircle2, Settings as SettingsIcon, Calendar, User, Building, UserCheck, Image as ImageIcon, Eye, EyeOff } from 'lucide-react';

interface SettingRaportViewProps {
  settings: RaportSettings;
  users?: AppUser[];
  currentUser?: AppUser | null;
  onSaveSettings: (newSettings: RaportSettings) => void;
  onNavigateToUserManagement?: () => void;
  onNavigateToUploadLogo?: () => void;
}

export const SettingRaportView: React.FC<SettingRaportViewProps> = ({
  settings,
  users = [],
  currentUser,
  onSaveSettings,
  onNavigateToUploadLogo,
}) => {
  const ownerKey = (currentUser?.username || currentUser?.id || 'default').trim().toLowerCase();
  const draftStorageKey = `alhikmah_setting_draft_${ownerKey}`;

  const [isDirty, setIsDirty] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(draftStorageKey));
    } catch (e) {
      return false;
    }
  });

  const [formData, setFormData] = useState<RaportSettings>(() => {
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...settings, ...parsed };
        }
      }
    } catch (e) {}
    return { ...settings };
  });
  const [saved, setSaved] = useState(false);
  const prevSettingsRef = useRef(settings);

  useEffect(() => {
    const prevSettings = prevSettingsRef.current;
    prevSettingsRef.current = settings;

    if (!isDirty) {
      setFormData({ ...settings });
    } else {
      const externalLogoChanged = prevSettings.logoUrl !== settings.logoUrl;
      const externalWatermarkChanged = prevSettings.showWatermark !== settings.showWatermark;
      if (externalLogoChanged || externalWatermarkChanged) {
        setFormData((prev) => ({
          ...prev,
          ...(externalLogoChanged ? { logoUrl: settings.logoUrl } : {}),
          ...(externalWatermarkChanged ? { showWatermark: settings.showWatermark } : {}),
        }));
      }
    }
  }, [settings, isDirty]);

  const updateFormField = (updater: React.SetStateAction<RaportSettings>) => {
    setFormData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    setIsDirty(true);
  };

  const walikelasUsers = users.filter((u) => u.role === 'walikelas');

  const handleSelectWaliKelas = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedUsername = e.target.value;
    if (!selectedUsername) return;

    const found = walikelasUsers.find((u) => u.username === selectedUsername);
    if (found) {
      updateFormField((prev) => ({
        ...prev,
        namaWaliKelas: found.namaLengkap || found.fullName,
        nipWaliKelas: found.nip || prev.nipWaliKelas || '',
        namaKelas: found.kelasAkses || found.assignedClass || prev.namaKelas,
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setIsDirty(false);
    try {
      localStorage.removeItem(draftStorageKey);
    } catch (e) {}
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Title */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-900 uppercase">
            Pengaturan Format Raport
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Atur parameter kelas, pejabat penandatangan, serta tanggal cetak dan kenaikan
          </p>
        </div>

        {saved && (
          <div className="flex items-center gap-2 text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Pengaturan Berhasil Disimpan</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Card 1: Pengaturan Utama Raport (Sesuai Permintaan User) */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-emerald-800 flex items-center gap-2 border-b pb-2">
            <SettingsIcon className="w-4 h-4" />
            Parameter Utama Raport
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* 1. Nama Kelas */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-slate-700 uppercase">
                  1. Nama Kelas
                </label>
                <span className="text-[10px] text-slate-400">Pilih dari daftar atau ketik bebas</span>
              </div>
              <input
                type="text"
                list="settingKelasList"
                value={formData.namaKelas}
                onChange={(e) => updateFormField({ ...formData, namaKelas: e.target.value })}
                placeholder="e.g. 7 SMP / 7 MTS PUTRA & PUTRI"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white uppercase"
              />
              <datalist id="settingKelasList">
                {KELAS_OPTIONS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Ditampilkan pada Cover, Kop Surat, dan Legger Nilai
              </span>
            </div>

            {/* 2. Tanggal Cetak Raport */}
            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                2. Tanggal Cetak Raport
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formData.tanggalCetak}
                  onChange={(e) => updateFormField({ ...formData, tanggalCetak: e.target.value })}
                  placeholder="e.g. 20 Desember 2025"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Ditampilkan pada kolom tanda tangan wali kelas & kepala
              </span>
            </div>

            {/* 3. Nama Wali Kelas & NIP */}
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-bold text-slate-700 uppercase">
                    3. Nama Wali Kelas
                  </label>
                  {walikelasUsers.length > 0 && (
                    <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                      <UserCheck className="w-3 h-3" />
                      Daftar Akun Admin
                    </span>
                  )}
                </div>

                {walikelasUsers.length > 0 && (
                  <div className="mb-2 p-2.5 bg-emerald-50/80 rounded-xl border border-emerald-200">
                    <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                      Pilih dari Wali Kelas yang Dibuat Admin:
                    </label>
                    <select
                      onChange={handleSelectWaliKelas}
                      defaultValue=""
                      className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-slate-800"
                    >
                      <option value="" disabled>-- Pilih Asatidz / Wali Kelas --</option>
                      {walikelasUsers.map((w) => (
                        <option key={w.id} value={w.username}>
                          {w.namaLengkap || w.fullName} ({w.kelasAkses || w.assignedClass || 'Umum'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={formData.namaWaliKelas}
                    onChange={(e) => updateFormField({ ...formData, namaWaliKelas: e.target.value })}
                    placeholder="Masukkan nama lengkap & gelar wali kelas"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  💡 Huruf besar & kecil akan tampil di lembar raport persis sesuai yang Anda ketik (contoh: <em>Ustadz H. Ahmad Fauzi, S.Pd.I.</em> atau <em>HURUF BESAR</em>).
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1.5">
                  NIP / NIY Wali Kelas
                </label>
                <input
                  type="text"
                  value={formData.nipWaliKelas}
                  onChange={(e) => updateFormField({ ...formData, nipWaliKelas: e.target.value })}
                  placeholder="Nomor Induk Pegawai / NIY (opsional)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
            </div>

            {/* 4. Nama Kepala Kepesantrenan */}
            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                4. Nama Kepala Kepesantrenan
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formData.namaKepalaKepesantrenan}
                  onChange={(e) =>
                    updateFormField({ ...formData, namaKepalaKepesantrenan: e.target.value })
                  }
                  placeholder="Masukkan nama kepala kepesantrenan"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                💡 Huruf besar & kecil akan tampil di lembar raport persis sesuai yang Anda ketik (contoh: <em>KH. Syamsuddin Mahmud, Lc.</em> atau <em>HURUF BESAR</em>).
              </p>
            </div>

            {/* 5. Tanggal Kenaikan/Kelulusan */}
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                5. Tanggal Kenaikan / Kelulusan
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={formData.tanggalKenaikanKelulusan}
                  onChange={(e) => updateFormField({ ...formData, tanggalKenaikanKelulusan: e.target.value })}
                  placeholder="e.g. 25 Juni 2026"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Digunakan sebagai tanggal penetapan pada lembar kenaikan kelas masal
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Identitas Lembaga & Periode */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-emerald-800 flex items-center gap-2 border-b pb-2">
            <Building className="w-4 h-4" />
            Identitas Lembaga Pesantren & Kop Surat
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Nama Yayasan
              </label>
              <input
                type="text"
                value={formData.namaYayasan}
                onChange={(e) => updateFormField({ ...formData, namaYayasan: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Nama Pesantren
              </label>
              <input
                type="text"
                value={formData.namaPesantren}
                onChange={(e) => updateFormField({ ...formData, namaPesantren: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Alamat Lengkap Pesantren
              </label>
              <input
                type="text"
                value={formData.alamatPesantren}
                onChange={(e) => updateFormField({ ...formData, alamatPesantren: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Semester
              </label>
              <select
                value={formData.semester}
                onChange={(e) =>
                  updateFormField({ ...formData, semester: e.target.value as 'GANJIL' | 'GENAP' })
                }
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              >
                <option value="GANJIL">GANJIL</option>
                <option value="GENAP">GENAP</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Tahun Pelajaran
              </label>
              <input
                type="text"
                value={formData.tahunPelajaran}
                onChange={(e) => updateFormField({ ...formData, tahunPelajaran: e.target.value })}
                placeholder="2025/2026"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase mb-1.5">
                Kota Penandatanganan
              </label>
              <input
                type="text"
                value={formData.kotaCetak}
                onChange={(e) => updateFormField({ ...formData, kotaCetak: e.target.value })}
                placeholder="Tangerang"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
              />
            </div>

            {onNavigateToUploadLogo && (
              <div className="sm:col-span-2 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
                      <img
                        src={formData.logoUrl || '/logo-alhikmah.svg'}
                        alt="Logo Pesantren"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800 uppercase">
                        Logo Pesantren pada Kop & Cover Raport
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Unggah atau ubah logo pesantren khusus untuk kelas Anda
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateToUploadLogo}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Upload Logo Pesantren
                  </button>
                </div>
              </div>
            )}

            {/* Toggle Watermark Logo Tengah Halaman */}
            <div className="sm:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold text-slate-800 uppercase">
                    Watermark Logo di Tengah Tiap Lembar
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Menampilkan logo pesantren secara transparan di belakang isi setiap lembar raport
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => updateFormField({ ...formData, showWatermark: true })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      formData.showWatermark !== false
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Tampilkan
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFormField({ ...formData, showWatermark: false })}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      formData.showWatermark === false
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    Tidak Tampil
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-8 py-3 bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold rounded-2xl text-xs flex items-center gap-2 shadow-md shadow-emerald-900/10 cursor-pointer transition-all"
          >
            <Save className="w-4 h-4" />
            Simpan Seluruh Pengaturan
          </button>
        </div>
      </form>
    </div>
  );
};
