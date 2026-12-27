import React, { useMemo, useState } from 'react';
import { formatWaDisplayPhone } from '../lib/whatsappBalqisEngine';
import type { WhatsAppCustomerRecord } from '../types/atelier';

interface Props {
  customers: WhatsAppCustomerRecord[];
  busyAction: boolean;
  onSaveCustomer: (payload: {
    phone: string;
    name: string;
    address?: string;
    notes?: string;
    isEdit: boolean;
  }) => Promise<boolean>;
  onDeleteCustomer: (phone: string) => Promise<void>;
  onOpenChat: (phone: string) => void;
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function WhatsAppCustomersTab({
  customers,
  busyAction,
  onSaveCustomer,
  onDeleteCustomer,
  onOpenChat,
}: Props) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingPhone, setEditingPhone] = useState<string | null>(null);
  const [deleteConfirmPhone, setDeleteConfirmPhone] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const confirmedCount = useMemo(
    () => customers.filter((c) => c.nameConfirmedByCustomer).length,
    [customers]
  );

  const handleOpenAdd = () => {
    setEditingPhone(null);
    setPhoneInput('');
    setNameInput('');
    setAddressInput('');
    setNotesInput('');
    setShowForm(true);
  };

  const handleOpenEdit = (c: WhatsAppCustomerRecord) => {
    setEditingPhone(c.phone);
    setPhoneInput(c.phone);
    setNameInput(c.name);
    setAddressInput(c.address || '');
    setNotesInput(c.notes || '');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim() || !nameInput.trim()) return;
    const ok = await onSaveCustomer({
      phone: editingPhone || phoneInput,
      name: nameInput,
      address: addressInput,
      notes: notesInput,
      isEdit: Boolean(editingPhone),
    });
    if (ok) {
      setShowForm(false);
      setEditingPhone(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Nama Pelanggan',
      'Nomor WhatsApp',
      'Status Nama',
      'Sumber',
      'Alamat',
      'Total Pesanan',
      'Total Komplain',
      'Order Terakhir',
      'Tiket Terakhir',
      'Kontak Terakhir',
      'Catatan',
    ];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...filtered.map((c) =>
        [
          c.name,
          formatWaDisplayPhone(c.phone),
          c.nameConfirmedByCustomer ? 'Dikonfirmasi' : 'Sementara',
          c.source,
          c.address || '-',
          c.totalOrders,
          c.totalComplaints,
          c.lastOrderId || '-',
          c.lastTicketId || '-',
          c.lastContactAt,
          c.notes || '-',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-pelanggan-bunawan-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-body text-xs">
            Total Tersimpan: <strong>{customers.length}</strong> pelanggan
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 px-3 py-1.5 font-body text-xs">
            Nama Terkonfirmasi: <strong>{confirmedCount}</strong>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3.5 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold"
          >
            + Tambah Data Pelanggan
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white hover:bg-light-surface-container-low font-body text-xs font-semibold disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Add / Edit Customer Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
        >
          <div className="md:col-span-12 flex items-center justify-between">
            <h4 className="font-headline text-sm font-semibold text-light-on-surface">
              {editingPhone ? `Edit Pelanggan (${formatWaDisplayPhone(editingPhone)})` : 'Simpan Pelanggan Baru'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPhone(null);
              }}
              className="font-body text-xs text-light-on-surface-variant underline"
            >
              Batal
            </button>
          </div>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Nomor WhatsApp *</span>
            <input
              type="text"
              required
              disabled={Boolean(editingPhone)}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="081234567890"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-mono text-xs disabled:bg-light-surface-container-low"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Nama Pelanggan *</span>
            <input
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Contoh: Rani Putri"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Alamat</span>
            <input
              type="text"
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="Kota / alamat pengiriman"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Catatan</span>
            <input
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Preferensi warna, ukuran, dll"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <div className="md:col-span-12">
            <button
              type="submit"
              disabled={busyAction}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-xs font-semibold disabled:opacity-50"
            >
              {editingPhone ? 'Simpan Perubahan' : 'Simpan ke Database Pelanggan'}
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Cari nama pelanggan, nomor WhatsApp, alamat, atau catatan..."
        className="w-full rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
      />

      {/* Customer Directory Table */}
      <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-xs">
            <thead className="bg-light-surface-container-low text-light-on-surface-variant">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Nama Pelanggan</th>
                <th className="px-3.5 py-2.5 font-semibold">Nomor WhatsApp</th>
                <th className="px-3.5 py-2.5 font-semibold">Status Nama</th>
                <th className="px-3.5 py-2.5 font-semibold">Order / Komplain</th>
                <th className="px-3.5 py-2.5 font-semibold">Alamat &amp; Catatan</th>
                <th className="px-3.5 py-2.5 font-semibold">Kontak Terakhir</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-light-on-surface-variant">
                    Belum ada data pelanggan tersimpan. Saat pelanggan menghubungi WhatsApp atau menyebutkan namanya, Balqis otomatis menyimpan nomor &amp; namanya di sini.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.phone} className="hover:bg-light-surface-container-low/50">
                    <td className="px-3.5 py-2.5 font-semibold text-light-on-surface">
                      {c.name}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap">
                      {formatWaDisplayPhone(c.phone)}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded font-body text-[10px] font-semibold ${
                          c.nameConfirmedByCustomer
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.nameConfirmedByCustomer ? 'Tersimpan / Valid' : 'Profil WA'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap">
                      {c.totalOrders} order · {c.totalComplaints} keluhan
                    </td>
                    <td className="px-3.5 py-2.5 max-w-[230px]">
                      <div className="truncate text-light-on-surface">{c.address || '-'}</div>
                      {c.notes && (
                        <div className="truncate text-[10px] text-light-on-surface-variant">
                          {c.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[11px] text-light-on-surface-variant">
                      {c.lastContactAt}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenChat(c.phone)}
                          className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold"
                        >
                          Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(c)}
                          className="px-2 py-1 rounded border border-light-outline-variant bg-white text-[10px] font-semibold"
                        >
                          Edit
                        </button>
                        {deleteConfirmPhone === c.phone ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteCustomer(c.phone);
                                setDeleteConfirmPhone(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmPhone(null)}
                              className="px-2 py-1 rounded border border-light-outline-variant text-[10px]"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmPhone(c.phone)}
                            className="px-2 py-1 rounded border border-light-outline-variant text-rose-700 text-[10px] hover:bg-rose-50"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
