import React, { useState } from 'react';
import { useAtelier } from '../context/AtelierContext';
import { Branch } from '../types/atelier';
import { getProductBranchStock } from '../utils/branchStock';

export function BranchDetailsPanel() {
  const { branches, products, addBranch, updateBranch, deleteBranch, showToast } = useAtelier();

  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [managerName, setManagerName] = useState('');
  const [openingHours, setOpeningHours] = useState('09.00 - 21.00 WIB');
  const [notes, setNotes] = useState('');
  const [isMain, setIsMain] = useState(false);
  const [active, setActive] = useState(true);

  const resetForm = () => {
    setEditingBranchId(null);
    setName('');
    setCode('');
    setCity('');
    setAddress('');
    setPhone('');
    setManagerName('');
    setOpeningHours('09.00 - 21.00 WIB');
    setNotes('');
    setIsMain(false);
    setActive(true);
  };

  const startEdit = (branch: Branch) => {
    setEditingBranchId(branch.id);
    setName(branch.name);
    setCode(branch.code);
    setCity(branch.city);
    setAddress(branch.address);
    setPhone(branch.phone);
    setManagerName(branch.managerName);
    setOpeningHours(branch.openingHours);
    setNotes(branch.notes || '');
    setIsMain(Boolean(branch.isMain));
    setActive(branch.active !== false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Nama cabang wajib diisi');
      return;
    }
    const payload = {
      name: name.trim(),
      code:
        code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) ||
        name.trim().slice(0, 3).toUpperCase(),
      city: city.trim(),
      address: address.trim(),
      phone: phone.trim(),
      managerName: managerName.trim(),
      openingHours: openingHours.trim() || '09.00 - 21.00 WIB',
      notes: notes.trim() || undefined,
      isMain,
      active,
    };
    if (editingBranchId) {
      updateBranch(editingBranchId, payload);
    } else {
      addBranch(payload);
    }
    resetForm();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Form Tambah / Edit Detil Cabang */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                storefront
              </span>
              <h2 className="font-body text-title-md text-light-on-surface">
                {editingBranchId ? 'Edit Detil Cabang' : 'Tambah Cabang Baru'}
              </h2>
            </div>
            {editingBranchId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-2.5 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant font-body text-label-sm"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama cabang (mis. Cabang Surabaya)"
              className="col-span-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Kode (SBY)"
              maxLength={10}
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface uppercase focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Kota / Wilayah"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Telepon / WhatsApp cabang"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              placeholder="PIC / Penanggung jawab"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
            />
            <input
              type="text"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              placeholder="Jam operasional (09.00 - 21.00 WIB)"
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Alamat lengkap cabang..."
            className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-lg text-light-on-surface focus:border-light-primary focus:outline-none"
          />

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan operasional / fasilitas cabang (opsional)"
            className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 font-body text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <label className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-body text-label-sm text-light-on-surface">Cabang Utama</span>
              <input
                type="checkbox"
                checked={isMain}
                onChange={(e) => setIsMain(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
            </label>
            <label className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-body text-label-sm text-light-on-surface">Status Aktif</span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-2 px-4 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {editingBranchId ? 'save' : 'add_business'}
            </span>
            <span>{editingBranchId ? 'Simpan Perubahan Cabang' : 'Tambah Cabang'}</span>
          </button>
        </form>

        {/* Daftar Cabang & Ringkasan Stok */}
        <div className="lg:col-span-7 flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-body text-title-md text-light-on-surface">
              Daftar &amp; Detil Cabang ({branches.length})
            </h3>
            <span className="font-body text-label-sm text-light-primary">
              {branches.filter((b) => b.active).length} Aktif
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {branches.map((branch) => {
              const branchTotalQty = products.reduce(
                (sum, p) => sum + getProductBranchStock(p, branch.id, branches),
                0
              );
              const readySkuCount = products.filter(
                (p) => getProductBranchStock(p, branch.id, branches) > 0
              ).length;
              const emptySkuCount = products.length - readySkuCount;
              const isConfirmingDelete = confirmDeleteId === branch.id;

              return (
                <article
                  key={branch.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 p-3 flex flex-col gap-2 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-light-surface-container-high text-light-primary">
                          {branch.code}
                        </span>
                        <h4 className="font-body text-title-md text-light-on-surface truncate">
                          {branch.name}
                        </h4>
                        {branch.isMain && (
                          <span className="px-2 py-0.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-[10px] font-semibold">
                            ★ Utama
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full font-body text-[10px] font-semibold ${
                            branch.active
                              ? 'bg-light-primary/15 text-light-primary'
                              : 'bg-light-error-container text-light-on-error-container'
                          }`}
                        >
                          {branch.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>

                      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-body text-light-on-surface-variant">
                        <p className="inline-flex items-start gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                            location_on
                          </span>
                          <span>
                            {branch.address || 'Alamat belum diisi'}
                            {branch.city ? ` · ${branch.city}` : ''}
                          </span>
                        </p>
                        <p className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
                            call
                          </span>
                          <span>{branch.phone || '-'}</span>
                        </p>
                        <p className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
                            person
                          </span>
                          <span>PIC: {branch.managerName || '-'}</span>
                        </p>
                        <p className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-primary shrink-0" aria-hidden="true">
                            schedule
                          </span>
                          <span>{branch.openingHours || '-'}</span>
                        </p>
                      </div>

                      {branch.notes && (
                        <p className="mt-1 font-body text-[11px] text-light-on-surface-variant italic">
                          {branch.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Ringkasan Stok Cabang */}
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-light-outline-variant/40">
                    <div className="rounded-md bg-light-surface-container-low px-2.5 py-1.5">
                      <p className="font-body text-[10px] text-light-on-surface-variant">Total Stok</p>
                      <p className="font-body text-label-lg text-light-primary tabular-nums">
                        {branchTotalQty} pcs
                      </p>
                    </div>
                    <div className="rounded-md bg-light-surface-container-low px-2.5 py-1.5">
                      <p className="font-body text-[10px] text-light-on-surface-variant">SKU Tersedia</p>
                      <p className="font-body text-label-lg text-light-on-surface tabular-nums">
                        {readySkuCount} produk
                      </p>
                    </div>
                    <div className="rounded-md bg-light-surface-container-low px-2.5 py-1.5">
                      <p className="font-body text-[10px] text-light-on-surface-variant">Stok Habis</p>
                      <p className="font-body text-label-lg text-light-on-surface-variant tabular-nums">
                        {emptySkuCount} produk
                      </p>
                    </div>
                  </div>

                  {/* Aksi Cabang */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    {!branch.isMain && (
                      <button
                        type="button"
                        onClick={() => updateBranch(branch.id, { isMain: true })}
                        className="px-2.5 py-1 rounded-full bg-champagne-cream/70 text-on-champagne-cream font-body text-[11px] hover:opacity-90"
                      >
                        Jadikan Utama
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateBranch(branch.id, { active: !branch.active })}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-[11px] hover:opacity-90"
                    >
                      {branch.active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(branch)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-body text-[11px] hover:opacity-90"
                    >
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        edit
                      </span>
                      <span>Edit</span>
                    </button>
                    {branches.length > 1 &&
                      (isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteBranch(branch.id);
                              setConfirmDeleteId(null);
                              if (editingBranchId === branch.id) resetForm();
                            }}
                            className="px-2.5 py-1 rounded-full bg-light-error text-light-on-error font-body text-[11px]"
                          >
                            Yakin Hapus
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
                          onClick={() => setConfirmDeleteId(branch.id)}
                          aria-label={`Hapus ${branch.name}`}
                          className="p-1.5 rounded-full bg-light-error-container text-light-on-error-container hover:opacity-90"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
