import React, { useState, useEffect } from 'react';
import { RaportSettings, AppUser } from '../types';
import { Upload, Trash2, CheckCircle2, Image as ImageIcon, RefreshCw, AlertCircle, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { RaportKop } from '../components/raport/RaportKop';

interface UploadLogoViewProps {
  settings: RaportSettings;
  currentUser?: AppUser | null;
  onUpdateLogo: (logoUrl: string) => void;
  onToggleWatermark?: (showWatermark: boolean) => void;
}

const MAX_DATA_URL_LENGTH = 450_000; // ~330 KB so Firestore document always stays well under 1 MB

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      if (!rawUrl) {
        reject(new Error('Berkas gambar kosong.'));
        return;
      }

      // Keep small SVGs directly without rasterizing
      if (file.type === 'image/svg+xml') {
        if (rawUrl.length > MAX_DATA_URL_LENGTH) {
          reject(new Error('Ukuran SVG terlalu besar. Gunakan file PNG/JPG atau SVG di bawah 300 KB.'));
          return;
        }
        resolve(rawUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => {
        const maxDim = 420;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Preserve transparency with PNG first
        let compressed = canvas.toDataURL('image/png');
        if (compressed.length > MAX_DATA_URL_LENGTH) {
          compressed = canvas.toDataURL('image/webp', 0.86);
        }
        if (compressed.length > MAX_DATA_URL_LENGTH) {
          compressed = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (compressed.length > MAX_DATA_URL_LENGTH) {
          reject(new Error('Ukuran gambar masih terlalu besar setelah dikompres. Gunakan gambar lebih kecil.'));
          return;
        }
        resolve(compressed);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const UploadLogoView: React.FC<UploadLogoViewProps> = ({
  settings,
  currentUser,
  onUpdateLogo,
  onToggleWatermark,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>(settings.logoUrl || '');
  const [isSaved, setIsSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const isWaliKelas = currentUser?.role === 'walikelas';
  const showWatermark = settings.showWatermark !== false;

  useEffect(() => {
    setPreviewUrl(settings.logoUrl || '');
  }, [settings.logoUrl]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran berkas maksimal 5 MB.');
      return;
    }

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih berkas gambar yang valid (PNG, JPG, WEBP, atau SVG).');
      return;
    }

    setIsProcessing(true);
    try {
      const optimizedUrl = await compressImageToDataUrl(file);
      setPreviewUrl(optimizedUrl);
      onUpdateLogo(optimizedUrl);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunggah logo.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetToDefault = () => {
    setErrorMsg(null);
    const defaultEmblem = '/logo-alhikmah.svg';
    setPreviewUrl(defaultEmblem);
    onUpdateLogo(defaultEmblem);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleClear = () => {
    setErrorMsg(null);
    setPreviewUrl('');
    onUpdateLogo('');
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Title */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h2 className="text-lg font-black text-slate-900 uppercase">
              {isWaliKelas ? 'Upload Logo Pesantren' : 'Menu Admin: Upload Logo Pesantren'}
            </h2>
            {isWaliKelas && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Khusus Akun Anda ({settings.namaKelas || currentUser?.kelasAkses || 'Wali Kelas'})
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {isWaliKelas
              ? 'Logo yang Anda unggah tersimpan khusus untuk kelas/raport Anda (Sampul Cover, Kop Surat, dan PDF) tanpa memengaruhi wali kelas lain.'
              : 'Logo yang diunggah di sini akan otomatis tampil pada Halaman Login, Sampul Cover, dan Kop Surat Raport Santri'}
          </p>
        </div>

        {isSaved && (
          <div className="flex items-center gap-2 text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200 animate-in fade-in shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Logo Berhasil Disimpan</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Upload Zone & Preview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Upload Card */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide mb-3">
              Pilih Berkas Logo
            </h3>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              Format yang disarankan adalah PNG dengan latar belakang transparan (transparan background) agar rapi pada lembar cetak raport.
            </p>

            <label className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 rounded-3xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Upload className="w-7 h-7" />
              </div>
              <span className="font-bold text-xs text-slate-800 group-hover:text-emerald-800">
                {isProcessing ? 'Memproses & Mengoptimalkan Logo...' : 'Klik untuk Memilih Berkas Logo'}
              </span>
              <span className="text-[10px] text-slate-500 mt-1">
                Mendukung PNG, JPG, WEBP, SVG (Maks 5MB)
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={isProcessing}
                className="hidden"
              />
            </label>
          </div>

          <div className="pt-6 border-t border-slate-100 flex gap-2">
            <button
              type="button"
              onClick={handleResetToDefault}
              className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Gunakan Default Logo
            </button>
            {previewUrl && (
              <button
                type="button"
                onClick={handleClear}
                className="py-2.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {/* Live Preview Card */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col items-center justify-center text-center">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide mb-4">
            Pratinjau Logo Saat Ini
          </h3>

          <div className="w-44 h-44 border-2 border-dashed border-slate-200 rounded-3xl p-4 flex items-center justify-center bg-slate-50/60 shadow-inner mb-4">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pesantren Logo"
                className="max-h-36 max-w-36 object-contain"
              />
            ) : (
              <div className="text-center text-slate-400">
                <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <span className="text-xs font-bold">Belum Ada Logo</span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 font-medium">
            {isWaliKelas
              ? 'Logo ini tersimpan otomatis dan langsung digunakan pada seluruh lembar cetak raport santri Anda.'
              : 'Logo ini akan langsung digunakan pada seluruh fungsi cetak raport dan tampilan kop surat.'}
          </p>

          {onToggleWatermark && (
            <div className="mt-5 w-full pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Watermark Logo di Tengah Lembar
                </p>
                <p className="text-[11px] text-slate-500">
                  Tampilkan logo transparan di belakang isi tiap lembar raport
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleWatermark(true)}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Kop Surat Test Preview */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">
          Pratinjau Tampilan pada Kop Surat Resmi:
        </h3>
        <div className="border border-slate-200 rounded-2xl p-6 bg-slate-50/30">
          <RaportKop settings={{ ...settings, logoUrl: previewUrl }} />
        </div>
      </div>
    </div>
  );
};
