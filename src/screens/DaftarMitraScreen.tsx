import React, { useState } from 'react';
import { useAtelier } from '../context/AtelierContext';

const BUSINESS_CATEGORIES = [
  'Fashion & Pakaian',
  'Tas & Aksesoris',
  'Sepatu & Alas Kaki',
  'Kecantikan & Skincare',
  'Food, Cake & Minuman',
  'Kerajinan & Lifestyle',
  'Lainnya',
];

export function DaftarMitraScreen() {
  const { navigate, showToast } = useAtelier();

  // Data Pribadi
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [personalAddress, setPersonalAddress] = useState('');

  // Data Usaha
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [businessCity, setBusinessCity] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');
  const [bankInfo, setBankInfo] = useState('');

  // Kredensial Akun
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedBusiness, setSubmittedBusiness] = useState<string | null>(null);
  const [submittedUsername, setSubmittedUsername] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (fullName.trim().length < 2) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Alamat email tidak valid.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setErrorMsg('Nomor WhatsApp / HP wajib diisi dengan benar.');
      return;
    }
    if (businessName.trim().length < 2 || businessAddress.trim().length < 4) {
      setErrorMsg('Nama usaha dan alamat usaha wajib diisi.');
      return;
    }
    if (cleanUsername.length < 4) {
      setErrorMsg('Username minimal 4 karakter (huruf kecil, angka, titik, atau garis bawah).');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/mitra/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          personalAddress: personalAddress.trim(),
          businessName: businessName.trim(),
          businessCategory,
          businessCity: businessCity.trim(),
          businessAddress: businessAddress.trim(),
          businessDescription: businessDescription.trim(),
          bankInfo: bankInfo.trim(),
          username: cleanUsername,
          password,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Gagal mengirim pendaftaran Mitra. Silakan coba lagi.');
        return;
      }
      setSubmittedBusiness(businessName.trim());
      setSubmittedUsername(cleanUsername);
      showToast('Pendaftaran Mitra berhasil dikirim');
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Silakan periksa koneksi Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedBusiness) {
    return (
      <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-12 flex items-center justify-center">
          <div className="w-full rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-6 md:p-8 shadow-md text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-300">
              <span className="material-symbols-outlined text-[34px]">hourglass_top</span>
            </div>
            <div>
              <p className="font-body text-label-sm text-amber-800 uppercase tracking-wide">
                Menunggu Verifikasi &amp; Aktivasi Admin
              </p>
              <h1 className="font-headline text-headline-lg text-light-on-surface mt-1">
                Pendaftaran Mitra Berhasil Dikirim
              </h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-lg text-pretty">
              Terima kasih, pendaftaran usaha <strong className="text-light-on-surface">{submittedBusiness}</strong> dengan username{' '}
              <strong className="font-mono text-light-primary">@{submittedUsername}</strong> telah kami terima. Akun Anda akan diverifikasi dan diaktifkan oleh Admin terlebih dahulu sebelum dapat masuk ke Panel Mitra.
            </p>
            <div className="w-full rounded-xl bg-champagne-cream/35 border border-light-outline-variant/60 p-4 text-left font-body text-label-sm text-light-on-surface-variant flex flex-col gap-1.5">
              <p className="font-semibold text-light-on-surface">Langkah Selanjutnya:</p>
              <p>1. Tim Admin Bunawan Atelier akan memeriksa data pribadi &amp; usaha Anda.</p>
              <p>2. Setelah disetujui dan diaktifkan, Anda dapat masuk melalui menu <strong>Panel Mitra</strong>.</p>
              <p>3. Di dalam Panel Mitra Anda dapat mengelola produk serta menggunakan Kasir Mitra.</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="px-5 py-2.5 rounded-full bg-light-surface-container-high border border-light-outline-variant font-body text-label-lg text-light-on-surface hover:border-light-primary transition-colors"
              >
                Kembali ke Beranda
              </button>
              <button
                type="button"
                onClick={() => navigate('mitra-panel')}
                className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors"
              >
                Buka Login Panel Mitra
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col pb-12">
      <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant/40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Beranda"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Bunawan Atelier</p>
              <h1 className="font-headline text-headline-md text-light-on-surface truncate">
                Pendaftaran Mitra &amp; Vendor
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('mitra-panel')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0 hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[16px]">login</span>
            <span>Login Mitra</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 pt-6 flex flex-col gap-5">
        {/* Intro Banner */}
        <section className="rounded-2xl bg-glass-surface text-on-glass-surface p-5 md:p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="font-body text-label-sm text-champagne-cream">Program Kemitraan Vendor</p>
            <h2 className="font-headline text-headline-md md:text-headline-lg mt-0.5">
              Bergabung Menjadi Mitra Penyedia
            </h2>
            <p className="font-body text-body-md text-on-glass-surface/85 mt-1 max-w-xl">
              Lengkapi data pribadi, data usaha, serta username &amp; password akun Anda. Verifikasi dan aktivasi akun hanya dilakukan oleh Admin Bunawan Atelier.
            </p>
          </div>
          <div className="rounded-xl bg-on-glass-surface/10 border border-champagne-cream/40 px-4 py-3 shrink-0 font-body text-label-sm">
            <p className="text-champagne-cream font-semibold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[17px]">verified_user</span>
              <span>Verifikasi Admin</span>
            </p>
            <p className="text-on-glass-surface/80 mt-0.5">
              Akses Panel Mitra dibuka setelah disetujui.
            </p>
          </div>
        </section>

        {/* Registration Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-5 md:p-6 shadow-sm flex flex-col gap-6"
        >
          {/* Section 1: Data Pribadi */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-light-outline-variant/50">
              <span className="material-symbols-outlined text-[20px] text-light-primary">person</span>
              <h3 className="font-headline text-title-lg text-light-on-surface">1. Data Pribadi</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap sesuai identitas"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Email Aktif *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  No. WhatsApp / HP *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Alamat Domisili
                </label>
                <input
                  type="text"
                  value={personalAddress}
                  onChange={(e) => setPersonalAddress(e.target.value)}
                  placeholder="Alamat tempat tinggal saat ini"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Data Usaha */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-light-outline-variant/50">
              <span className="material-symbols-outlined text-[20px] text-light-primary">
                storefront
              </span>
              <h3 className="font-headline text-title-lg text-light-on-surface">2. Data Usaha</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Nama Usaha / Brand *
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Contoh: Batik Lestari Studio"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Kategori Produk Utama *
                </label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  {BUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Kota Usaha</label>
                <input
                  type="text"
                  value={businessCity}
                  onChange={(e) => setBusinessCity(e.target.value)}
                  placeholder="Contoh: Jakarta Selatan"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Info Rekening Pencairan (Opsional)
                </label>
                <input
                  type="text"
                  value={bankInfo}
                  onChange={(e) => setBankInfo(e.target.value)}
                  placeholder="Nama Bank - No. Rekening - Atas Nama"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1 md:col-span-2">
                <label className="font-body text-label-sm text-light-on-surface">
                  Alamat Lengkap Usaha / Gudang *
                </label>
                <input
                  type="text"
                  required
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="Jl. Contoh No. 12, Kecamatan, Kota"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
                <span className="font-body text-[11px] text-light-on-surface-variant">
                  Setelah diverifikasi Admin, nama usaha dan alamat ini akan otomatis ditambahkan ke Daftar Tujuan &amp; Peta Bunawan.
                </span>
              </div>
              <div className="flex flex-col gap-1 md:col-span-2">
                <label className="font-body text-label-sm text-light-on-surface">
                  Deskripsi Singkat Usaha &amp; Produk
                </label>
                <textarea
                  rows={3}
                  value={businessDescription}
                  onChange={(e) => setBusinessDescription(e.target.value)}
                  placeholder="Ceritakan produk unggulan, kisaran stok, atau pengalaman supply Anda..."
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Username & Password */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-light-outline-variant/50">
              <span className="material-symbols-outlined text-[20px] text-light-primary">lock</span>
              <h3 className="font-headline text-title-lg text-light-on-surface">
                3. Akun Login Panel Mitra
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Username *</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                  }
                  placeholder="contoh: batiklestari"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-mono text-body-md focus:border-light-primary focus:outline-none"
                />
                <span className="font-body text-[11px] text-light-on-surface-variant">
                  Min. 4 karakter (huruf kecil, angka, titik, _ atau -)
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">Password *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 karakter"
                    className="w-full rounded-lg bg-light-surface-container-low border border-light-outline-variant pl-3 pr-10 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {showPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-body text-label-sm text-light-on-surface">
                  Konfirmasi Password *
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password"
                  className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-light-error-container text-light-on-error-container px-4 py-2.5 font-body text-label-sm flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/50">
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Sudah punya akun aktif?{' '}
              <button
                type="button"
                onClick={() => navigate('mitra-panel')}
                className="text-light-primary font-semibold hover:underline"
              >
                Masuk ke Panel Mitra
              </button>
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors disabled:opacity-60 inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[19px]">how_to_reg</span>
              <span>{submitting ? 'Mengirim Pendaftaran...' : 'Daftar Sebagai Mitra'}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
