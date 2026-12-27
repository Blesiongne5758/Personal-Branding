import React, { useMemo, useState } from 'react';
import {
  formatWaDisplayPhone,
  WA_COMPLAINT_CATEGORY_LABELS,
  WA_COMPLAINT_STATUS_LABELS,
} from '../lib/whatsappBalqisEngine';
import type {
  WhatsAppComplaintCategory,
  WhatsAppComplaintPriority,
  WhatsAppComplaintReportSummary,
  WhatsAppComplaintStatus,
  WhatsAppComplaintTicket,
} from '../types/atelier';

interface Props {
  complaints: WhatsAppComplaintTicket[];
  report: WhatsAppComplaintReportSummary;
  busyAction: boolean;
  onTransition: (
    ticketId: string,
    payload: {
      status: Exclude<WhatsAppComplaintStatus, 'baru'>;
      note?: string;
      resolutionSummary?: string;
      notifyWhatsApp: boolean;
    }
  ) => Promise<void>;
  onCreateManual: (payload: {
    phone: string;
    customerName: string;
    orderId?: string;
    category: WhatsAppComplaintCategory;
    priority: WhatsAppComplaintPriority;
    subject: string;
    description: string;
    notifyWhatsApp: boolean;
  }) => Promise<boolean>;
  onOpenChat: (phone: string) => void;
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const STATUS_BADGE_CLASS: Record<WhatsAppComplaintStatus, string> = {
  baru: 'bg-rose-100 text-rose-800 border-rose-200',
  diproses: 'bg-amber-100 text-amber-800 border-amber-200',
  terverifikasi: 'bg-sky-100 text-sky-800 border-sky-200',
  selesai: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ditolak: 'bg-slate-200 text-slate-700 border-slate-300',
};

const PRIORITY_BADGE_CLASS: Record<WhatsAppComplaintPriority, string> = {
  tinggi: 'bg-rose-50 text-rose-700 border-rose-200',
  sedang: 'bg-amber-50 text-amber-700 border-amber-200',
  rendah: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function WhatsAppComplaintsTab({
  complaints,
  report,
  busyAction,
  onTransition,
  onCreateManual,
  onOpenChat,
}: Props) {
  const [innerView, setInnerView] = useState<'tickets' | 'report'>('tickets');
  const [statusFilter, setStatusFilter] = useState<'all' | WhatsAppComplaintStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | WhatsAppComplaintCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notifyWa, setNotifyWa] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<WhatsAppComplaintTicket | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [resolutionInput, setResolutionInput] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');
  const [newOrderId, setNewOrderId] = useState('');
  const [newCategory, setNewCategory] = useState<WhatsAppComplaintCategory>('produk');
  const [newPriority, setNewPriority] = useState<WhatsAppComplaintPriority>('sedang');
  const [newSubject, setNewSubject] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.phone.includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        (t.orderId || '').toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, complaints, searchQuery, statusFilter]);

  const handleOpenDetail = (ticket: WhatsAppComplaintTicket) => {
    setSelectedTicket(ticket);
    setNoteInput(ticket.verificationNote || ticket.validationNote || '');
    setResolutionInput(ticket.resolutionSummary || '');
  };

  const handleExportCsv = () => {
    const headers = [
      'No. Tiket',
      'Tanggal Dibuat',
      'Nama Pelanggan',
      'Nomor WhatsApp',
      'No. Order',
      'Kategori',
      'Prioritas',
      'Status',
      'Ringkasan Keluhan',
      'Detail Keluhan',
      'Diverifikasi Oleh',
      'Catatan Verifikasi',
      'Divalidasi Oleh',
      'Ringkasan Solusi',
    ];
    const rows = filteredTickets.map((t) => [
      t.ticketId,
      t.createdAt,
      t.customerName,
      formatWaDisplayPhone(t.phone),
      t.orderId || '-',
      WA_COMPLAINT_CATEGORY_LABELS[t.category] || t.category,
      t.priority.toUpperCase(),
      WA_COMPLAINT_STATUS_LABELS[t.status] || t.status,
      t.subject,
      t.description,
      t.verifiedBy || '-',
      t.verificationNote || '-',
      t.validatedBy || '-',
      t.resolutionSummary || t.validationNote || '-',
    ]);
    downloadCsvFile(
      `laporan-komplain-bunawan-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim() || !newSubject.trim()) return;
    const ok = await onCreateManual({
      phone: newPhone,
      customerName: newName,
      orderId: newOrderId || undefined,
      category: newCategory,
      priority: newPriority,
      subject: newSubject,
      description: newDesc || newSubject,
      notifyWhatsApp: notifyWa,
    });
    if (ok) {
      setShowNewForm(false);
      setNewPhone('');
      setNewName('');
      setNewOrderId('');
      setNewSubject('');
      setNewDesc('');
    }
  };

  const activeTicket = selectedTicket
    ? complaints.find((t) => t.ticketId === selectedTicket.ticketId) || selectedTicket
    : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-light-outline-variant overflow-hidden bg-white">
          <button
            type="button"
            onClick={() => setInnerView('tickets')}
            className={`px-3.5 py-2 font-body text-xs font-semibold ${
              innerView === 'tickets'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            Daftar Tiket Keluhan ({complaints.length})
          </button>
          <button
            type="button"
            onClick={() => setInnerView('report')}
            className={`px-3.5 py-2 font-body text-xs font-semibold ${
              innerView === 'report'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            Laporan Komplain
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white font-body text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={notifyWa}
              onChange={(e) => setNotifyWa(e.target.checked)}
            />
            <span>Kirim update ke WhatsApp pelanggan</span>
          </label>
          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="px-3 py-2 rounded-lg bg-light-primary text-light-on-primary font-body text-xs font-semibold"
          >
            {showNewForm ? 'Tutup Form' : '+ Catat Tiket Baru'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTickets.length === 0}
            className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white hover:bg-light-surface-container-low font-body text-xs font-semibold disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        {[
          { label: 'Total Tiket', value: report.total, cls: 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface' },
          { label: 'Baru (Belum Proses)', value: report.byStatus.baru, cls: 'bg-rose-50 border-rose-200 text-rose-800' },
          { label: 'Diproses / Verifikasi', value: report.byStatus.diproses + report.byStatus.terverifikasi, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
          { label: 'Selesai (Valid)', value: report.byStatus.selesai, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
          { label: 'Rasio Penyelesaian', value: `${report.resolutionRate}%`, cls: 'bg-sky-50 border-sky-200 text-sky-800' },
        ].map((kpi) => (
          <div key={kpi.label} className={`rounded-xl border p-3 ${kpi.cls}`}>
            <p className="font-body text-[11px] opacity-80">{kpi.label}</p>
            <p className="font-headline text-xl font-semibold mt-0.5">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Manual Ticket Creation Form */}
      {showNewForm && (
        <form
          onSubmit={(e) => void handleSubmitNew(e)}
          className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
        >
          <div className="md:col-span-12">
            <h4 className="font-headline text-sm font-semibold text-light-on-surface">
              Catat Tiket Keluhan Manual
            </h4>
          </div>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Nomor WhatsApp *</span>
            <input
              type="text"
              required
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="081234567890"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Nama Pelanggan</span>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Otomatis dari DB jika ada"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <label className="md:col-span-2 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">No. Order</span>
            <input
              type="text"
              value={newOrderId}
              onChange={(e) => setNewOrderId(e.target.value)}
              placeholder="WA-2026-..."
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="md:col-span-2 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Kategori</span>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as WhatsAppComplaintCategory)}
              className="rounded-lg border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
            >
              <option value="produk">Produk / Kualitas</option>
              <option value="pengiriman">Pengiriman / Kurir</option>
              <option value="pembayaran">Pembayaran / Kasir</option>
              <option value="pelayanan">Pelayanan CS</option>
              <option value="lainnya">Lainnya</option>
            </select>
          </label>
          <label className="md:col-span-2 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Prioritas</span>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as WhatsAppComplaintPriority)}
              className="rounded-lg border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
            >
              <option value="tinggi">Tinggi</option>
              <option value="sedang">Sedang</option>
              <option value="rendah">Rendah</option>
            </select>
          </label>
          <label className="md:col-span-5 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Ringkasan Keluhan *</span>
            <input
              type="text"
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Contoh: Resleting tas agak macet saat diterima"
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <label className="md:col-span-5 flex flex-col gap-1">
            <span className="font-body text-[11px] font-semibold">Detail Kronologi</span>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Detail tambahan keluhan pelanggan..."
              className="rounded-lg border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs"
            />
          </label>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={busyAction}
              className="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-body text-xs font-semibold disabled:opacity-50"
            >
              Buat Tiket
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari No. Tiket, nama, nomor WA, atau order..."
          className="flex-1 min-w-[210px] rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | WhatsAppComplaintStatus)}
          className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
        >
          <option value="all">Semua Status</option>
          <option value="baru">Baru</option>
          <option value="diproses">Diproses</option>
          <option value="terverifikasi">Terverifikasi</option>
          <option value="selesai">Selesai &amp; Tervalidasi</option>
          <option value="ditolak">Ditolak</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | WhatsAppComplaintCategory)}
          className="rounded-lg border border-light-outline-variant bg-white px-3 py-2 font-body text-xs"
        >
          <option value="all">Semua Kategori</option>
          <option value="produk">Produk / Kualitas</option>
          <option value="pengiriman">Pengiriman / Kurir</option>
          <option value="pembayaran">Pembayaran / Kasir</option>
          <option value="pelayanan">Pelayanan CS</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </div>

      {innerView === 'tickets' ? (
        filteredTickets.length === 0 ? (
          <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 text-center">
            <p className="font-body text-sm text-light-on-surface-variant">
              Belum ada tiket keluhan pelanggan pada filter ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredTickets.map((ticket) => (
              <article
                key={ticket.ticketId}
                className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-light-primary">
                        {ticket.ticketId}
                      </span>
                      <span className={`px-2 py-0.5 rounded border font-body text-[10px] font-semibold ${PRIORITY_BADGE_CLASS[ticket.priority]}`}>
                        {ticket.priority.toUpperCase()}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-light-surface-container-low font-body text-[10px] text-light-on-surface-variant">
                        {WA_COMPLAINT_CATEGORY_LABELS[ticket.category]}
                      </span>
                    </div>
                    <h4 className="font-body text-sm font-semibold text-light-on-surface mt-1">
                      {ticket.subject}
                    </h4>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {ticket.customerName} ·{' '}
                      <span className="font-mono">{formatWaDisplayPhone(ticket.phone)}</span>
                      {ticket.orderId ? ` · Order ${ticket.orderId}` : ''}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded border font-body text-[10px] font-semibold shrink-0 ${STATUS_BADGE_CLASS[ticket.status]}`}>
                    {WA_COMPLAINT_STATUS_LABELS[ticket.status]}
                  </span>
                </div>

                <p className="font-body text-xs text-light-on-surface-variant line-clamp-2">
                  {ticket.description}
                </p>

                {ticket.evidenceUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={ticket.evidenceUrl}
                      alt={`Bukti keluhan ${ticket.ticketId}`}
                      className="w-12 h-12 rounded-lg object-cover border border-light-outline-variant bg-white"
                    />
                    <span className="font-body text-[11px] text-emerald-800 font-semibold">
                      Lampiran foto keluhan tersedia
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant mt-auto">
                  <span className="font-body text-[10px] text-light-on-surface-variant">
                    {ticket.createdAt}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ticket.status === 'baru' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void onTransition(ticket.ticketId, {
                            status: 'diproses',
                            note: 'Keluhan mulai ditangani oleh tim admin.',
                            notifyWhatsApp: notifyWa,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-body text-[11px] font-semibold"
                      >
                        Proses
                      </button>
                    )}
                    {(ticket.status === 'baru' || ticket.status === 'diproses') && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleOpenDetail(ticket)}
                        className="px-2.5 py-1 rounded-md bg-sky-700 text-white font-body text-[11px] font-semibold"
                      >
                        Verifikasi
                      </button>
                    )}
                    {ticket.status === 'terverifikasi' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleOpenDetail(ticket)}
                        className="px-2.5 py-1 rounded-md bg-emerald-700 text-white font-body text-[11px] font-semibold"
                      >
                        Validasi &amp; Selesai
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(ticket)}
                      className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-body text-[11px] font-semibold"
                    >
                      Detail &amp; Riwayat
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenChat(ticket.phone)}
                      className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 font-body text-[11px] font-semibold"
                    >
                      Chat WA
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        /* REPORT VIEW */
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 space-y-2.5">
              <h4 className="font-headline text-sm font-semibold text-light-on-surface">
                Distribusi Berdasarkan Kategori Keluhan
              </h4>
              {(Object.keys(WA_COMPLAINT_CATEGORY_LABELS) as WhatsAppComplaintCategory[]).map((cat) => {
                const count = report.byCategory[cat] || 0;
                const pct = report.total > 0 ? Math.round((count / report.total) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between font-body text-xs">
                      <span>{WA_COMPLAINT_CATEGORY_LABELS[cat]}</span>
                      <span className="font-mono font-semibold">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-light-surface-container-low overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 space-y-2.5">
              <h4 className="font-headline text-sm font-semibold text-light-on-surface">
                Distribusi Status &amp; Prioritas Tiket
              </h4>
              {(Object.keys(WA_COMPLAINT_STATUS_LABELS) as WhatsAppComplaintStatus[]).map((st) => {
                const count = report.byStatus[st] || 0;
                const pct = report.total > 0 ? Math.round((count / report.total) * 100) : 0;
                return (
                  <div key={st} className="flex items-center justify-between font-body text-xs">
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${STATUS_BADGE_CLASS[st]}`}>
                      {WA_COMPLAINT_STATUS_LABELS[st]}
                    </span>
                    <span className="font-mono font-semibold">
                      {count} tiket ({pct}%)
                    </span>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between font-body text-xs">
                <span>Prioritas Tinggi / Sedang / Rendah</span>
                <span className="font-mono font-semibold">
                  {report.byPriority.tinggi} / {report.byPriority.sedang} / {report.byPriority.rendah}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
            <div className="px-4 py-3 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-headline text-sm font-semibold text-light-on-surface">
                Laporan Komplain Berdasarkan Tiket ({filteredTickets.length})
              </h4>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white font-body text-xs font-semibold hover:bg-light-surface-container-low"
              >
                Cetak Laporan
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-body text-xs">
                <thead className="bg-light-surface-container-low text-light-on-surface-variant">
                  <tr>
                    <th className="px-3 py-2 font-semibold">No. Tiket</th>
                    <th className="px-3 py-2 font-semibold">Tanggal</th>
                    <th className="px-3 py-2 font-semibold">Pelanggan</th>
                    <th className="px-3 py-2 font-semibold">Kategori</th>
                    <th className="px-3 py-2 font-semibold">Ringkasan Keluhan</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Verifikasi / Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-light-on-surface-variant">
                        Tidak ada data laporan tiket pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t) => (
                      <tr key={t.ticketId} className="hover:bg-light-surface-container-low/50">
                        <td className="px-3 py-2 font-mono font-semibold text-light-primary whitespace-nowrap">
                          {t.ticketId}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-light-on-surface-variant">
                          {t.createdAt}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold">{t.customerName}</div>
                          <div className="font-mono text-[10px] text-light-on-surface-variant">
                            {formatWaDisplayPhone(t.phone)}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {WA_COMPLAINT_CATEGORY_LABELS[t.category]}
                        </td>
                        <td className="px-3 py-2 max-w-[240px] truncate">{t.subject}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${STATUS_BADGE_CLASS[t.status]}`}>
                            {WA_COMPLAINT_STATUS_LABELS[t.status]}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-light-on-surface-variant">
                          {t.validatedBy
                            ? `Valid: ${t.validatedBy}`
                            : t.verifiedBy
                              ? `Verif: ${t.verifiedBy}`
                              : 'Menunggu'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Detail / Verification / Validation Modal */}
      {activeTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Tiket ${activeTicket.ticketId}`}
          className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedTicket(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-light-outline-variant shadow-2xl p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-light-primary">
                    {activeTicket.ticketId}
                  </span>
                  <span className={`px-2 py-0.5 rounded border font-body text-[10px] font-semibold ${STATUS_BADGE_CLASS[activeTicket.status]}`}>
                    {WA_COMPLAINT_STATUS_LABELS[activeTicket.status]}
                  </span>
                </div>
                <h3 className="font-headline text-base font-semibold text-light-on-surface mt-1">
                  {activeTicket.subject}
                </h3>
                <p className="font-body text-xs text-light-on-surface-variant">
                  {activeTicket.customerName} ({formatWaDisplayPhone(activeTicket.phone)})
                  {activeTicket.orderId ? ` · No. Order ${activeTicket.orderId}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="px-2.5 py-1 rounded-md border border-light-outline-variant font-body text-xs"
              >
                Tutup
              </button>
            </div>

            <div className="rounded-lg bg-light-surface-container-low p-3 font-body text-xs text-light-on-surface whitespace-pre-wrap">
              {activeTicket.description}
            </div>

            {activeTicket.evidenceUrl && (
              <div className="space-y-1">
                <p className="font-body text-[11px] font-semibold text-light-on-surface">
                  Bukti Foto Keluhan Pelanggan
                </p>
                <img
                  src={activeTicket.evidenceUrl}
                  alt={`Bukti ${activeTicket.ticketId}`}
                  className="max-h-60 rounded-lg border border-light-outline-variant object-contain bg-white"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-body text-[11px] font-semibold">
                  Catatan Proses / Verifikasi
                </span>
                <textarea
                  rows={2}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Hasil pengecekan produk, resi kurir, atau alasan penolakan..."
                  className="rounded-lg border border-light-outline-variant px-3 py-2 font-body text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-[11px] font-semibold">
                  Solusi / Hasil Validasi Akhir
                </span>
                <textarea
                  rows={2}
                  value={resolutionInput}
                  onChange={(e) => setResolutionInput(e.target.value)}
                  placeholder="Contoh: Tukar unit baru dikirim via JNE besok..."
                  className="rounded-lg border border-light-outline-variant px-3 py-2 font-body text-xs"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  await onTransition(activeTicket.ticketId, {
                    status: 'diproses',
                    note: noteInput.trim() || 'Sedang dalam peninjauan tim Bunawan Atelier.',
                    notifyWhatsApp: notifyWa,
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-amber-600 text-white font-body text-xs font-semibold disabled:opacity-50"
              >
                Tandai Diproses
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  await onTransition(activeTicket.ticketId, {
                    status: 'terverifikasi',
                    note: noteInput.trim() || 'Keluhan telah diverifikasi sesuai bukti dan data pesanan.',
                    notifyWhatsApp: notifyWa,
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-sky-700 text-white font-body text-xs font-semibold disabled:opacity-50"
              >
                Verifikasi Keluhan
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  await onTransition(activeTicket.ticketId, {
                    status: 'selesai',
                    note: noteInput.trim(),
                    resolutionSummary:
                      resolutionInput.trim() || 'Keluhan telah divalidasi dan diselesaikan.',
                    notifyWhatsApp: notifyWa,
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white font-body text-xs font-semibold disabled:opacity-50"
              >
                Validasi &amp; Selesai
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  await onTransition(activeTicket.ticketId, {
                    status: 'ditolak',
                    note: noteInput.trim() || 'Bukti keluhan belum sesuai ketentuan garansi.',
                    resolutionSummary: resolutionInput.trim(),
                    notifyWhatsApp: notifyWa,
                  });
                }}
                className="px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-body text-xs font-semibold disabled:opacity-50"
              >
                Tolak Keluhan
              </button>
            </div>

            <div className="border-t border-light-outline-variant pt-3 space-y-2">
              <h4 className="font-headline text-xs font-semibold uppercase tracking-wide text-light-on-surface-variant">
                Riwayat Penanganan Tiket (Audit Trail)
              </h4>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {(activeTicket.history || []).map((h, i) => (
                  <div
                    key={`${h.at}-${i}`}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-light-surface p-2 text-[11px] font-body"
                  >
                    <div>
                      <span className="font-semibold text-light-on-surface">{h.actor}</span>{' '}
                      <span className="text-light-on-surface-variant">→ {h.status.toUpperCase()}</span>
                      <p className="text-light-on-surface-variant mt-0.5">{h.note}</p>
                    </div>
                    <span className="text-[10px] text-light-on-surface-variant whitespace-nowrap">
                      {h.at}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
