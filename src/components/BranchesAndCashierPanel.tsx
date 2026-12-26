import React, { useMemo, useState } from 'react';
import { BranchDetailsPanel } from './BranchDetailsPanel';
import { useAtelier } from '../context/AtelierContext';
import { ADMIN_JOB_DESK_PRESETS } from '../data/initialData';
import { AdminStaffAccount } from '../types/atelier';
import { buildBranchLabel } from '../utils/branchStock';

interface BranchesAndCashierPanelProps {
  isOwnerSession: boolean;
  onOpenKasir?: () => void;
}

export function BranchesAndCashierPanel({
  isOwnerSession,
  onOpenKasir,
}: BranchesAndCashierPanelProps) {
  const {
    branches,
    staffAccounts,
    createStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    showToast,
  } = useAtelier();

  const cashierPreset = useMemo(
    () => ADMIN_JOB_DESK_PRESETS.find((p) => p.key === 'cashier'),
    []
  );

  const cashierAccounts = useMemo(
    () => staffAccounts.filter((acc) => acc.jobDeskKey === 'cashier'),
    [staffAccounts]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [assignedBranchId, setAssignedBranchId] = useState<string>('');
  const [jobDeskTitle, setJobDeskTitle] = useState('Staff Kasir & POS');
  const [jobDeskSummary, setJobDeskSummary] = useState(
    cashierPreset?.summary ||
      'Mengoperasikan Kasir Digital & scan QR produk, memproses pembayaran tunai & non tunai, memantau stok cabang, dan mencetak nota.'
  );
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setPassword('');
    setShowPass(false);
    setAssignedBranchId(branches[0]?.id || '');
    setJobDeskTitle('Staff Kasir & POS');
    setJobDeskSummary(
      cashierPreset?.summary ||
        'Mengoperasikan Kasir Digital & scan QR produk, memproses pembayaran tunai & non tunai, memantau stok cabang, dan mencetak nota.'
    );
    setActive(true);
    setErrorMsg(null);
  };

  const startEdit = (acc: AdminStaffAccount) => {
    setEditingId(acc.id);
    setName(acc.displayName);
    setEmail(acc.email);
    setPassword('');
    setShowPass(false);
    setAssignedBranchId(acc.assignedBranchId || '');
    setJobDeskTitle(acc.jobDeskTitle);
    setJobDeskSummary(acc.jobDeskSummary);
    setActive(acc.active);
    setErrorMsg(null);
  };

  const generatePassword = () => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
    const bytes = new Uint8Array(10);
    window.crypto.getRandomValues(bytes);
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) {
      out += charset[bytes[i] % charset.length];
    }
    setPassword(out);
    setShowPass(true);
  };

  const handleSaveCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    if (!name.trim() || !email.trim()) {
      setErrorMsg('Nama kasir dan email/username login wajib diisi.');
      return;
    }
    if (!editingId && password.length < 6) {
      setErrorMsg('Kata sandi akun kasir baru minimal 6 karakter.');
      return;
    }
    if (editingId && password.length > 0 && password.length < 6) {
      setErrorMsg('Jika mengganti kata sandi, minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const defaultTabs = cashierPreset?.defaultTabs || [
        'notifications',
        'orders',
        'kasir-qr',
        'products',
        'payment',
        'profile',
      ];
      if (editingId) {
        const res = await updateStaffAccount(editingId, {
          displayName: name.trim(),
          email: email.trim().toLowerCase(),
          ...(password ? { password } : {}),
          jobDeskKey: 'cashier',
          jobDeskTitle: jobDeskTitle.trim() || 'Staff Kasir & POS',
          jobDeskSummary: jobDeskSummary.trim(),
          allowedTabs: [...defaultTabs],
          assignedBranchId: assignedBranchId || null,
          active,
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'Gagal memperbarui tugas kasir.');
          return;
        }
        showToast('Tugas & penempatan cabang kasir diperbarui');
        resetForm();
      } else {
        const res = await createStaffAccount({
          displayName: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          jobDeskKey: 'cashier',
          jobDeskTitle: jobDeskTitle.trim() || 'Staff Kasir & POS',
          jobDeskSummary: jobDeskSummary.trim(),
          allowedTabs: [...defaultTabs],
          assignedBranchId: assignedBranchId || undefined,
          active,
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'Gagal menambahkan akun kasir baru.');
          return;
        }
        showToast('Akun & tugas kasir baru siap digunakan');
        resetForm();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              storefront
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Pengaturan Cabang &amp; Tugas Kasir
            </h2>
          </div>
          <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
            Tambah dan atur detil seluruh cabang butik, lalu tugaskan akun kasir per cabang dengan hak akses POS langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm tabular-nums">
            {branches.filter((b) => b.active).length} Cabang Aktif
          </span>
          <span className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold tabular-nums">
            {cashierAccounts.filter((c) => c.active).length} Kasir Aktif
          </span>
          {onOpenKasir && (
            <button
              type="button"
              onClick={onOpenKasir}
              className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1 hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                point_of_sale
              </span>
              <span>Buka Kasir</span>
            </button>
          )}
        </div>
      </div>

      {/* Bagian 1: Pengaturan & Penambahan Cabang */}
      <BranchDetailsPanel />

      {/* Bagian 2: Penugasan & Tambah Akun Tugas Kasir */}
      <div className="pt-2 border-t border-light-outline-variant/60 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-headline-md text-light-on-surface inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
                badge
              </span>
              <span>Tugas &amp; Penempatan Staff Kasir</span>
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Saat login, staff kasir otomatis diarahkan ke halaman kasir sesuai cabang yang ditugaskan.
            </p>
          </div>
          {!isOwnerSession && (
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]">
              Penambahan akun khusus Owner
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {isOwnerSession && (
            <form
              onSubmit={(e) => void handleSaveCashier(e)}
              className="lg:col-span-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-body text-title-md text-light-on-surface">
                  {editingId ? 'Edit Tugas Kasir' : 'Tambah Tugas Kasir Baru'}
                </h4>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
                  >
                    Batal
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama staff kasir (mis. Sinta)"
                  className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kasir.pst@bunawanatelier.id"
                  className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-body text-[11px] text-light-on-surface-variant">
                    {editingId
                      ? 'Kata Sandi Baru (opsional)'
                      : 'Kata Sandi Login (min. 6 karakter)'}
                  </label>
                  <button
                    type="button"
                    onClick={generatePassword}
                    className="font-body text-[11px] text-light-primary font-semibold hover:underline"
                  >
                    Buat Acak
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editingId ? 'Kosongkan jika tetap' : 'Masukkan kata sandi'}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-2.5 pr-9 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Lihat kata sandi"
                    className="absolute right-2 text-light-on-surface-variant hover:text-light-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showPass ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="font-body text-[11px] text-light-on-surface-variant">
                    Cabang Tugas Kasir
                  </label>
                  <select
                    value={assignedBranchId}
                    onChange={(e) => setAssignedBranchId(e.target.value)}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                  >
                    <option value="">Semua Cabang (Fleksibel)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code}){b.city ? ` · ${b.city}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-body text-[11px] text-light-on-surface-variant">
                    Label Jabatan / Shift
                  </label>
                  <input
                    type="text"
                    value={jobDeskTitle}
                    onChange={(e) => setJobDeskTitle(e.target.value)}
                    placeholder="Kasir Shift Pagi"
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={jobDeskSummary}
                onChange={(e) => setJobDeskSummary(e.target.value)}
                placeholder="Catatan tugas & tanggung jawab kasir..."
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
              />

              <label className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 flex items-center justify-between cursor-pointer">
                <span className="font-body text-label-sm text-light-on-surface">
                  Status Tugas Aktif
                </span>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
              </label>

              {errorMsg && (
                <p className="rounded-md bg-light-error-container text-light-on-error-container px-2.5 py-1.5 font-body text-label-sm">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {editingId ? 'save' : 'person_add'}
                </span>
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : editingId
                      ? 'Simpan Perubahan Kasir'
                      : 'Tambah Akun Kasir'}
                </span>
              </button>
            </form>
          )}

          <div
            className={`${isOwnerSession ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col gap-2.5`}
          >
            {cashierAccounts.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-1.5">
                <span className="material-symbols-outlined text-[30px] text-light-on-surface-variant" aria-hidden="true">
                  point_of_sale
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  Belum ada staff kasir yang ditugaskan.
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  {isOwnerSession
                    ? 'Gunakan formulir di samping untuk menambahkan akun kasir dan cabang tugasnya.'
                    : 'Hubungi Owner untuk menambahkan penugasan staff kasir baru.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {cashierAccounts.map((acc) => (
                  <article
                    key={acc.id}
                    className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="font-body text-title-md text-light-on-surface truncate">
                            {acc.displayName}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              acc.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-light-error-container text-light-on-error-container'
                            }`}
                          >
                            {acc.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-light-primary truncate">
                          {acc.email}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant">
                          {acc.jobDeskTitle}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg bg-light-surface-container-low px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-light-on-surface font-medium truncate">
                        <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
                          storefront
                        </span>
                        <span className="truncate">
                          {buildBranchLabel(branches, acc.assignedBranchId)}
                        </span>
                      </span>
                    </div>

                    {acc.jobDeskSummary && (
                      <p className="font-body text-[11px] text-light-on-surface-variant line-clamp-2">
                        {acc.jobDeskSummary}
                      </p>
                    )}

                    {isOwnerSession && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-light-outline-variant/40">
                        <button
                          type="button"
                          onClick={() =>
                            void updateStaffAccount(acc.id, { active: !acc.active })
                          }
                          className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px]"
                        >
                          {acc.active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(acc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px]"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            edit
                          </span>
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === acc.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteStaffAccount(acc.id);
                                setConfirmDeleteId(null);
                                if (editingId === acc.id) resetForm();
                              }}
                              className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                            >
                              Yakin
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-[11px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(acc.id)}
                            aria-label={`Hapus ${acc.displayName}`}
                            className="p-1.5 rounded-full bg-light-error-container text-light-on-error-container"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
