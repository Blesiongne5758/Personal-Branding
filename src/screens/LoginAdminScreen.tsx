import React, { useEffect, useRef, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { useAtelier } from '../context/AtelierContext';

type LoginPortalRole = 'owner' | 'staff';

export function LoginAdminScreen() {
  const { navigate, setIsAdminAuthed, showToast, adminProfile, verifyAdminLogin } = useAtelier();
  const [portalRole, setPortalRole] = useState<LoginPortalRole>('owner');
  const [username, setUsername] = useState(adminProfile.email);
  const [password, setPassword] = useState(
    adminProfile.isDefaultPassword ? 'bunawan2026' : ''
  );
  const lastOwnerEmailRef = useRef(adminProfile.email);

  useEffect(() => {
    if (portalRole === 'owner') {
      if (lastOwnerEmailRef.current !== adminProfile.email) {
        setUsername(adminProfile.email);
        lastOwnerEmailRef.current = adminProfile.email;
      }
      if (!adminProfile.isDefaultPassword) {
        setPassword((prev) => (prev === 'bunawan2026' ? '' : prev));
      }
    }
  }, [portalRole, adminProfile.email, adminProfile.isDefaultPassword]);

  const handleSelectPortalRole = (role: LoginPortalRole) => {
    setPortalRole(role);
    setErrorMsg(null);
    if (role === 'owner') {
      setUsername(adminProfile.email);
      setPassword(adminProfile.isDefaultPassword ? 'bunawan2026' : '');
    } else {
      setUsername('');
      setPassword('');
    }
  };

  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await verifyAdminLogin(username, password);
      if (!res.ok) {
        setErrorMsg(res.error || 'Email / username atau kata sandi wajib diisi dengan benar.');
        return;
      }
      setErrorMsg(null);
      setIsAdminAuthed(true);
      showToast(`Selamat datang, ${res.displayName || adminProfile.displayName}`);
      if (res.jobDeskKey === 'cashier') {
        navigate('kasir');
      } else {
        navigate('admin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-4xl mx-auto px-3 md:px-6 py-2.5 md:pt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Kembali ke Home Showcase"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Akses Internal</p>
              <h1 className="font-headline text-headline-md text-light-on-surface truncate">
                Login Admin &amp; Tim
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              verified_user
            </span>
            <span>Terproteksi</span>
          </span>
        </div>
      </header>

      {/* Main Centered Login Stage */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-12 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 items-stretch">
          {/* Brand Security Banner */}
          <section className="rounded-xl bg-glass-surface text-on-glass-surface p-6 md:p-8 flex flex-col items-center justify-center text-center gap-3 shadow-md">
            <img
              src="/icon.svg"
              alt="Logo Bunawan"
              draggable={false}
              className="w-28 h-21 md:w-36 md:h-27 rounded-2xl bg-[#11110F] object-contain border border-[#C6A15B]/60 shadow-lg pointer-events-none select-none"
            />
            <h2 className="font-headline text-headline-md md:text-headline-lg text-on-glass-surface">
              Bunawan Atelier Admin
            </h2>
            <p className="font-body text-body-md text-on-glass-surface/85 text-pretty max-w-xs">
              Portal masuk terpadu untuk Owner, Staff Kasir &amp; POS, Tim Marketing, Keuangan, Kurator Produk, Admin Konten, dan Koordinator Jastip.
            </p>
            <div className="pt-2 border-t border-on-glass-surface/15 w-full max-w-xs flex flex-col gap-1.5">
              <p className="font-body text-label-sm text-champagne-cream">
                {adminProfile.displayName} · {adminProfile.role}
              </p>
              <p className="font-body text-label-sm text-on-glass-surface/70">
                Hak akses modul otomatis menyesuaikan Job Desk akun Anda.
              </p>
            </div>
          </section>

          {/* Login Form Card */}
          <form
            onSubmit={handleSubmit}
            aria-label="Formulir Login Admin"
            className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-5 md:p-6 shadow-sm flex flex-col justify-center gap-4"
          >
            {/* Pilihan Jenis Akun */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-light-surface-container-high">
              <button
                type="button"
                onClick={() => handleSelectPortalRole('owner')}
                className={`py-2 px-2.5 rounded-lg font-body text-label-sm flex items-center justify-center gap-1.5 transition-colors ${
                  portalRole === 'owner'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  shield_person
                </span>
                <span>Owner Utama</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectPortalRole('staff')}
                className={`py-2 px-2.5 rounded-lg font-body text-label-sm flex items-center justify-center gap-1.5 transition-colors ${
                  portalRole === 'staff'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  badge
                </span>
                <span>Marketing / Tim</span>
              </button>
            </div>

            {portalRole === 'staff' && (
              <div className="rounded-lg bg-champagne-cream/40 border border-light-outline-variant/60 px-3 py-2 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                  campaign
                </span>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Masuk menggunakan akun <strong className="text-light-on-surface">Staff Kasir</strong> (otomatis masuk halaman Kasir), <strong className="text-light-on-surface">Marketing</strong>, atau divisi tugas yang dibuat Owner.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label htmlFor="admin-user" className="font-body text-label-lg text-light-on-surface">
                {portalRole === 'owner' ? 'Username / Email Owner' : 'Email / Username Akun Tugas'}
              </label>
              <input
                id="admin-user"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  portalRole === 'owner'
                    ? adminProfile.email
                    : 'Contoh: marketing@bunawanatelier.id'
                }
                className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="admin-pass" className="font-body text-label-lg text-light-on-surface">
                Kata Sandi
              </label>
              <div className="relative flex items-center">
                <input
                  id="admin-pass"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-md bg-light-surface-container-low border border-light-outline-variant pl-3 pr-10 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 text-light-on-surface-variant hover:text-light-primary flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {showPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-label-sm">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                login
              </span>
              <span>
                {submitting
                  ? 'Memverifikasi...'
                  : portalRole === 'staff'
                    ? 'Masuk Sesuai Job Desk'
                    : 'Masuk ke Dasbor Admin'}
              </span>
            </button>

            <p className="text-center font-body text-label-sm text-light-on-surface-variant">
              {portalRole === 'staff'
                ? 'Marketing · Keuangan · Kurator · Konten · Jastip'
                : adminProfile.isDefaultPassword
                  ? 'Akses khusus pengelola toko Bunawan Atelier'
                  : 'Gunakan kata sandi terbaru yang telah Anda atur di Profil Admin'}
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
