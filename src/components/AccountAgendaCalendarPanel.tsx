import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedKpiCounter } from './AnimatedKpiCounter';
import { useAtelier } from '../context/AtelierContext';
import {
  buildCalendarGridDays,
  buildGoogleCalendarUrl,
  DAY_NAMES_SHORT_ID,
  downloadEventIcs,
  formatIndonesianDateLabel,
  getHolidaysForMonth,
  getWibTodayKey,
  MONTH_NAMES_ID,
} from '../data/indonesianHolidays';
import {
  DailyAgendaCategory,
  DailyAgendaItem,
  DailyAgendaPriority,
  DailyAgendaStatus,
} from '../types/atelier';
import { subscribeBalqisUiAction } from '../utils/balqisActions';

const CATEGORY_OPTIONS: Array<{
  id: DailyAgendaCategory;
  label: string;
  icon: string;
  badgeClass: string;
  dotClass: string;
}> = [
  { id: 'meeting', label: 'Meeting', icon: 'groups', badgeClass: 'bg-sky-500/12 text-sky-800 border-sky-500/25', dotClass: 'bg-sky-600' },
  { id: 'tugas', label: 'Tugas', icon: 'task_alt', badgeClass: 'bg-indigo-500/12 text-indigo-800 border-indigo-500/25', dotClass: 'bg-indigo-600' },
  { id: 'fitting', label: 'Fitting', icon: 'checkroom', badgeClass: 'bg-light-primary/12 text-light-primary border-light-primary/25', dotClass: 'bg-light-primary' },
  { id: 'followup', label: 'Follow-Up', icon: 'forum', badgeClass: 'bg-emerald-500/12 text-emerald-800 border-emerald-500/25', dotClass: 'bg-emerald-600' },
  { id: 'pengiriman', label: 'Pengiriman', icon: 'local_shipping', badgeClass: 'bg-amber-500/12 text-amber-900 border-amber-500/25', dotClass: 'bg-amber-600' },
  { id: 'konten', label: 'Konten & Live', icon: 'videocam', badgeClass: 'bg-fuchsia-500/12 text-fuchsia-800 border-fuchsia-500/25', dotClass: 'bg-fuchsia-600' },
  { id: 'pribadi', label: 'Pribadi', icon: 'person', badgeClass: 'bg-rose-500/12 text-rose-800 border-rose-500/25', dotClass: 'bg-rose-600' },
  { id: 'lainnya', label: 'Lainnya', icon: 'event_note', badgeClass: 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant', dotClass: 'bg-light-on-surface-variant' },
];

const PRIORITY_META: Record<DailyAgendaPriority, { label: string; className: string }> = {
  rendah: { label: 'Rendah', className: 'bg-light-surface-container-high text-light-on-surface-variant border-light-outline-variant' },
  normal: { label: 'Normal', className: 'bg-sky-500/10 text-sky-800 border-sky-500/25' },
  tinggi: { label: 'Prioritas Tinggi', className: 'bg-rose-500/12 text-rose-800 border-rose-500/30' },
};

const STATUS_META: Record<DailyAgendaStatus, { label: string; icon: string; className: string }> = {
  terjadwal: { label: 'Terjadwal', icon: 'schedule', className: 'bg-light-surface-container-high text-light-on-surface' },
  berjalan: { label: 'Berjalan', icon: 'timelapse', className: 'bg-amber-500/15 text-amber-900' },
  selesai: { label: 'Selesai', icon: 'check_circle', className: 'bg-emerald-500/15 text-emerald-900' },
  batal: { label: 'Batal', icon: 'cancel', className: 'bg-rose-500/12 text-rose-800' },
};

function getCategoryMeta(cat: DailyAgendaCategory) {
  return CATEGORY_OPTIONS.find((c) => c.id === cat) || CATEGORY_OPTIONS[CATEGORY_OPTIONS.length - 1];
}

interface AgendaFormState {
  id: string | null;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  notes: string;
  category: DailyAgendaCategory;
  priority: DailyAgendaPriority;
  status: DailyAgendaStatus;
  visibility: 'pribadi' | 'tim';
  createdByBuna: boolean;
}

function makeBlankForm(date: string): AgendaFormState {
  return {
    id: null,
    title: '',
    date,
    startTime: '09:00',
    endTime: '10:00',
    location: '',
    notes: '',
    category: 'meeting',
    priority: 'normal',
    status: 'terjadwal',
    visibility: 'pribadi',
    createdByBuna: false,
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export interface AccountAgendaCalendarPanelProps {
  compact?: boolean;
}

export function AccountAgendaCalendarPanel({ compact = false }: AccountAgendaCalendarPanelProps) {
  const {
    isEligibleForAgenda,
    isAdminAuthed,
    activeAdminSession,
    activeMitraSession,
    activeMitraRole,
    onlineAccounts,
    refreshOnlineAccounts,
    agendaFetch,
    showToast,
  } = useAtelier();

  const todayKey = useMemo(() => getWibTodayKey(), []);
  const initialParts = useMemo(() => {
    const [y, m] = todayKey.split('-').map(Number);
    return { year: y || 2026, month: (m || 12) - 1 };
  }, [todayKey]);

  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [items, setItems] = useState<DailyAgendaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | DailyAgendaCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AgendaFormState>(() => makeBlankForm(todayKey));
  const [saving, setSaving] = useState(false);
  const [bunaPrompt, setBunaPrompt] = useState('');
  const [bunaBusy, setBunaBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const actorSelfKey = useMemo(() => {
    if (isAdminAuthed && activeAdminSession) {
      return activeAdminSession.accountType === 'owner'
        ? 'owner'
        : `staff:${activeAdminSession.staffId || activeAdminSession.email}`;
    }
    if (activeMitraSession && activeMitraRole === 'owner') {
      return `mitra:${activeMitraSession.id}`;
    }
    return '';
  }, [isAdminAuthed, activeAdminSession, activeMitraSession, activeMitraRole]);

  const loadItems = useCallback(async () => {
    if (!isEligibleForAgenda) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await agendaFetch('/api/agenda/items');
      const data = (await res.json().catch(() => ({}))) as {
        items?: DailyAgendaItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memuat agenda harian.');
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      void refreshOnlineAccounts();
    } catch {
      setErrorMsg('Koneksi terputus saat memuat agenda harian.');
    } finally {
      setLoading(false);
    }
  }, [isEligibleForAgenda, agendaFetch, refreshOnlineAccounts]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    const unsub = subscribeBalqisUiAction((evt) => {
      if (evt.type === 'agenda-control') {
        if (evt.date && /^\d{4}-\d{2}-\d{2}$/.test(evt.date)) {
          setSelectedDate(evt.date);
          const [y, m] = evt.date.split('-').map(Number);
          if (y && m) {
            setViewYear(y);
            setViewMonth(m - 1);
          }
        }
        if (evt.action === 'open-new') {
          setForm(makeBlankForm(evt.date || selectedDate));
          setFormOpen(true);
        } else {
          void loadItems();
        }
      }
    });
    return unsub;
  }, [loadItems, selectedDate]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const gridDays = useMemo(() => buildCalendarGridDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthHolidays = useMemo(() => getHolidaysForMonth(viewYear, viewMonth, false), [viewYear, viewMonth]);
  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.notes || ''} ${item.location || ''} ${item.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, searchQuery]);

  const monthItems = useMemo(
    () => filteredItems.filter((it) => it.date.startsWith(monthPrefix)),
    [filteredItems, monthPrefix]
  );

  const selectedDayItems = useMemo(
    () =>
      filteredItems
        .filter((it) => it.date === selectedDate)
        .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || '')),
    [filteredItems, selectedDate]
  );

  const todayCount = useMemo(
    () => items.filter((it) => it.date === todayKey && it.status !== 'batal').length,
    [items, todayKey]
  );
  const highPrioCount = useMemo(
    () => items.filter((it) => it.date >= todayKey && it.priority === 'tinggi' && it.status !== 'selesai' && it.status !== 'batal').length,
    [items, todayKey]
  );
  const doneCount = useMemo(
    () => items.filter((it) => it.date.startsWith(monthPrefix) && it.status === 'selesai').length,
    [items, monthPrefix]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const [y, m] = todayKey.split('-').map(Number);
    setViewYear(y || 2026);
    setViewMonth((m || 12) - 1);
    setSelectedDate(todayKey);
  };

  const openNewForm = (dateOverride?: string) => {
    setForm(makeBlankForm(dateOverride || selectedDate));
    setBunaPrompt('');
    setFormOpen(true);
  };

  const openEditForm = (item: DailyAgendaItem) => {
    setForm({
      id: item.id,
      title: item.title,
      date: item.date,
      startTime: item.startTime || '09:00',
      endTime: item.endTime || '',
      location: item.location || '',
      notes: item.notes || '',
      category: item.category,
      priority: item.priority,
      status: item.status,
      visibility: item.visibility || 'pribadi',
      createdByBuna: Boolean(item.createdByBuna),
    });
    setBunaPrompt('');
    setFormOpen(true);
  };

  const handleBunaAutoFill = async () => {
    const text = bunaPrompt.trim();
    if (text.length < 3) {
      showToast('Ketik atau ucapkan rencana agenda minimal 3 karakter');
      return;
    }
    setBunaBusy(true);
    try {
      const res = await agendaFetch('/api/agenda/assist', {
        method: 'POST',
        body: JSON.stringify({ text, selectedDate: form.date || selectedDate }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        draft?: Partial<AgendaFormState>;
        error?: string;
      };
      if (!res.ok || !data.draft) {
        showToast(data.error || 'Buna belum bisa memproses deskripsi agenda ini');
        return;
      }
      const d = data.draft;
      setForm((prev) => ({
        ...prev,
        title: d.title || prev.title,
        date: d.date || prev.date,
        startTime: d.startTime || prev.startTime,
        endTime: d.endTime !== undefined ? d.endTime : prev.endTime,
        location: d.location !== undefined ? d.location : prev.location,
        notes: d.notes !== undefined ? d.notes : prev.notes,
        category: d.category || prev.category,
        priority: d.priority || prev.priority,
        visibility: d.visibility || prev.visibility,
        createdByBuna: true,
      }));
      if (d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
        setSelectedDate(d.date);
        const [y, m] = d.date.split('-').map(Number);
        if (y && m) {
          setViewYear(y);
          setViewMonth(m - 1);
        }
      }
      showToast('Buna sudah mengisi form agenda — silakan periksa lalu simpan');
    } catch {
      showToast('Gagal menghubungi Buna saat ini');
    } finally {
      setBunaBusy(false);
    }
  };

  const toggleVoiceDictation = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      showToast('Browser ini belum mendukung dikte suara');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'id-ID';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setBunaPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        showToast('Tidak dapat menangkap suara, coba lagi');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      showToast('Mikrofon tidak tersedia');
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (form.title.trim().length < 2) {
      showToast('Judul agenda minimal 2 karakter');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await agendaFetch(
        isEdit ? `/api/agenda/items/${encodeURIComponent(form.id!)}` : '/api/agenda/items',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            title: form.title.trim(),
            date: form.date,
            startTime: form.startTime,
            endTime: form.endTime || undefined,
            location: form.location.trim() || undefined,
            notes: form.notes.trim() || undefined,
            category: form.category,
            priority: form.priority,
            status: form.status,
            visibility: form.visibility,
            createdByBuna: form.createdByBuna,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        item?: DailyAgendaItem;
        error?: string;
      };
      if (!res.ok || !data.item) {
        showToast(data.error || 'Gagal menyimpan agenda');
        return;
      }
      setItems((prev) =>
        isEdit
          ? prev.map((it) => (it.id === data.item!.id ? data.item! : it))
          : [data.item!, ...prev]
      );
      setSelectedDate(data.item.date);
      const [y, m] = data.item.date.split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
      setFormOpen(false);
      showToast(isEdit ? 'Agenda harian diperbarui' : 'Agenda harian berhasil ditambahkan');
    } catch {
      showToast('Gagal terhubung ke server');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDone = async (item: DailyAgendaItem) => {
    const nextStatus: DailyAgendaStatus = item.status === 'selesai' ? 'terjadwal' : 'selesai';
    try {
      const res = await agendaFetch(`/api/agenda/items/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: DailyAgendaItem; error?: string };
      if (!res.ok || !data.item) {
        showToast(data.error || 'Gagal mengubah status agenda');
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === item.id ? data.item! : it)));
      showToast(nextStatus === 'selesai' ? 'Agenda ditandai selesai' : 'Agenda diaktifkan kembali');
    } catch {
      showToast('Gagal mengubah status agenda');
    }
  };

  const handleDelete = async (item: DailyAgendaItem) => {
    try {
      const res = await agendaFetch(`/api/agenda/items/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(data.error || 'Gagal menghapus agenda');
        return;
      }
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      showToast('Agenda harian dihapus');
    } catch {
      showToast('Gagal menghapus agenda');
    }
  };

  if (!isEligibleForAgenda) {
    return (
      <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
        <span className="material-symbols-outlined text-[34px] text-light-primary" aria-hidden="true">
          lock
        </span>
        <h3 className="font-headline text-title-md text-light-on-surface">
          Agenda Harian Terkunci
        </h3>
        <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
          Kalender &amp; Agenda Harian hanya tersedia untuk akun terdaftar yang sudah login (Owner, seluruh Staf Bunawan, dan Pemilik Mitra).
        </p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${compact ? 'gap-4' : 'gap-5'}`}>
      {/* Top KPI + Online Registered Accounts Presence Bar */}
      <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-body text-label-sm text-light-primary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                event_note
              </span>
              <span>Kalender &amp; Agenda Harian Akun (Non-Publik)</span>
            </p>
            <h3 className="font-headline text-headline-md text-light-on-surface mt-0.5">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadItems()}
              className="px-3 py-2 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-label-sm inline-flex items-center gap-1 hover:border-light-primary transition-colors"
            >
              <span className={`material-symbols-outlined text-[15px] ${loading ? 'animate-spin' : ''}`} aria-hidden="true">
                refresh
              </span>
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => openNewForm(selectedDate)}
              className="btn-shimmer px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5 shadow-sm hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add_task
              </span>
              <span>Tambah Agenda</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2">
            <p className="font-body text-[11px] text-light-on-surface-variant">Bulan Ini</p>
            <p className="font-mono text-title-lg font-semibold text-light-on-surface tabular-nums">
              <AnimatedKpiCounter value={monthItems.length} />
            </p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2">
            <p className="font-body text-[11px] text-light-on-surface-variant">Hari Ini</p>
            <p className="font-mono text-title-lg font-semibold text-light-primary tabular-nums">
              <AnimatedKpiCounter value={todayCount} />
            </p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2">
            <p className="font-body text-[11px] text-light-on-surface-variant">Prioritas Tinggi</p>
            <p className="font-mono text-title-lg font-semibold text-rose-700 tabular-nums">
              <AnimatedKpiCounter value={highPrioCount} />
            </p>
          </div>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2">
            <p className="font-body text-[11px] text-light-on-surface-variant">Selesai Bulan Ini</p>
            <p className="font-mono text-title-lg font-semibold text-emerald-700 tabular-nums">
              <AnimatedKpiCounter value={doneCount} />
            </p>
          </div>
        </div>

        {/* Live Online Registered Accounts Recognized by Buna */}
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 px-3 py-2.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-body text-[11px] font-semibold text-emerald-800 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
            <span>Akun Online ({onlineAccounts.length}):</span>
          </span>
          {onlineAccounts.length === 0 ? (
            <span className="font-body text-[11px] text-light-on-surface-variant">
              Menyinkronkan status login...
            </span>
          ) : (
            onlineAccounts.slice(0, 10).map((acc) => (
              <span
                key={acc.actorKey}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-high border border-light-outline-variant/70 font-body text-[11px] text-light-on-surface"
                title={`${acc.displayName} — ${acc.roleLabel}`}
              >
                <span className="font-semibold">{acc.displayName}</span>
                <span className="text-light-on-surface-variant">
                  · {acc.isSelf ? 'Saya' : acc.accountKind === 'owner' ? 'Owner' : acc.isCashier ? 'Kasir' : acc.accountKind === 'mitra' ? 'Mitra' : 'Staf'}
                </span>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Add / Edit Agenda Form with Buna Smart Assist */}
      {formOpen && (
        <section
          aria-label="Form Tambah atau Edit Agenda"
          className="rounded-2xl bg-light-surface-container-lowest border border-light-primary/40 shadow-md p-4 md:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
            <h4 className="font-headline text-title-lg text-light-on-surface">
              {form.id ? 'Edit Agenda Harian' : 'Tambah Agenda Harian'}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface"
              aria-label="Tutup form agenda"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
            </button>
          </div>

          {/* Buna Assistant Bar */}
          <div className="rounded-xl bg-light-primary/8 border border-light-primary/25 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-light-primary font-body text-label-sm font-semibold">
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                auto_awesome
              </span>
              <span>Bantu Isi Otomatis dengan Buna</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={bunaPrompt}
                  onChange={(e) => setBunaPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleBunaAutoFill();
                    }
                  }}
                  placeholder="Contoh: Besok jam 14.00 meeting supplier kain di Tanah Abang prioritas tinggi"
                  className="w-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 pr-10 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  aria-label={listening ? 'Hentikan dikte suara' : 'Dikte agenda dengan suara'}
                  title="Dikte suara"
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    listening
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-light-surface-container-high text-light-primary hover:bg-light-primary/15'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {listening ? 'mic' : 'mic_none'}
                  </span>
                </button>
              </div>
              <button
                type="button"
                disabled={bunaBusy}
                onClick={() => void handleBunaAutoFill()}
                className="btn-shimmer px-4 py-2 rounded-xl bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
              >
                <span className={`material-symbols-outlined text-[16px] ${bunaBusy ? 'animate-spin' : ''}`} aria-hidden="true">
                  {bunaBusy ? 'progress_activity' : 'auto_fix_high'}
                </span>
                <span>{bunaBusy ? 'Mengisi...' : 'Buna Isi Form'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveForm} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-body text-label-sm text-light-on-surface">Judul Agenda *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Contoh: Meeting supplier bahan & cek sampel"
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface">Tanggal *</span>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface">Mulai</span>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface">Selesai</span>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface">Kategori</span>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as DailyAgendaCategory }))}
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface">Prioritas</span>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value as DailyAgendaPriority }))}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  <option value="rendah">Rendah</option>
                  <option value="normal">Normal</option>
                  <option value="tinggi">Tinggi</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface">Visibilitas</span>
                <select
                  value={form.visibility}
                  onChange={(e) => setForm((p) => ({ ...p, visibility: e.target.value === 'tim' ? 'tim' : 'pribadi' }))}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  <option value="pribadi">Pribadi Akun Ini</option>
                  <option value="tim">Bagikan ke Akun Terdaftar (Owner, Staf &amp; Mitra)</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="font-body text-label-sm text-light-on-surface">Lokasi (Opsional)</span>
              <input
                type="text"
                maxLength={140}
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="Contoh: Flagship Thamrin / Google Meet"
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            {form.id && (
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface">Status</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as DailyAgendaStatus }))}
                  className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  <option value="terjadwal">Terjadwal</option>
                  <option value="berjalan">Berjalan</option>
                  <option value="selesai">Selesai</option>
                  <option value="batal">Batal</option>
                </select>
              </label>
            )}

            <label className={`flex flex-col gap-1 ${form.id ? '' : 'md:col-span-2'}`}>
              <span className="font-body text-label-sm text-light-on-surface">Catatan (Opsional)</span>
              <textarea
                rows={2}
                maxLength={500}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Detail persiapan, peserta, atau daftar cek..."
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="md:col-span-2 flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-full bg-light-surface-container-high text-light-on-surface font-body text-label-sm hover:opacity-90"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-shimmer px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  save
                </span>
                <span>{saving ? 'Menyimpan...' : form.id ? 'Simpan Perubahan' : 'Simpan Agenda'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-rose-800 font-body text-sm">
          {errorMsg}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`shrink-0 px-3 py-1.5 rounded-full border font-body text-label-sm transition-colors ${
              categoryFilter === 'all'
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
            }`}
          >
            Semua
          </button>
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-body text-label-sm transition-colors ${
                categoryFilter === cat.id
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari agenda..."
          className="sm:w-52 rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-1.5 font-body text-sm text-light-on-surface focus:outline-none focus:border-light-primary"
        />
      </div>

      {/* Main Split: Calendar Grid + Selected Date Daily Agenda */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-3.5 md:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center hover:border hover:border-light-primary"
                aria-label="Bulan sebelumnya"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
              </button>
              <span className="font-headline text-title-md text-light-on-surface px-1">
                {MONTH_NAMES_ID[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-8 h-8 rounded-full bg-light-surface-container-high flex items-center justify-center hover:border hover:border-light-primary"
                aria-label="Bulan berikutnya"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm font-semibold hover:opacity-90"
            >
              Hari Ini
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {DAY_NAMES_SHORT_ID.map((day, idx) => (
              <div
                key={day}
                className={`py-1 font-body text-[11px] font-semibold ${
                  idx === 0 ? 'text-rose-600' : 'text-light-on-surface-variant'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {gridDays.map((cell, cellIdx) => {
              const dayItems = filteredItems.filter((it) => it.date === cell.dateKey);
              const dayHoliday = monthHolidays.find((h) => h.date === cell.dateKey);
              const isSelected = cell.dateKey === selectedDate;
              const isToday = cell.dateKey === todayKey;
              const isSunday = cellIdx % 7 === 0;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateKey)}
                  className={`min-h-[58px] rounded-xl p-1.5 flex flex-col items-center justify-between border transition-all text-left ${
                    isSelected
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                      : isToday
                        ? 'bg-light-primary/10 text-light-on-surface border-light-primary/50'
                        : cell.inCurrentMonth
                          ? 'bg-light-surface-container-low/50 text-light-on-surface border-light-outline-variant/40 hover:border-light-primary/60'
                          : 'bg-transparent text-light-on-surface-variant/45 border-transparent'
                  }`}
                >
                  <span
                    className={`font-mono text-[12px] font-semibold tabular-nums ${
                      !isSelected && (isSunday || dayHoliday) ? 'text-rose-600' : ''
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                  {dayItems.length > 0 && (
                    <div className="flex items-center justify-center gap-0.5 flex-wrap">
                      {dayItems.slice(0, 3).map((it) => (
                        <span
                          key={it.id}
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-champagne-cream' : getCategoryMeta(it.category).dotClass
                          }`}
                        />
                      ))}
                      {dayItems.length > 3 && (
                        <span className={`text-[8px] font-mono ${isSelected ? 'text-champagne-cream' : 'text-light-primary'}`}>
                          +{dayItems.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-light-surface-container-low border border-light-outline-variant/70 p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
            <div>
              <p className="font-body text-label-sm text-light-primary">
                Agenda Harian {selectedDate === todayKey ? '· Hari Ini' : ''}
              </p>
              <h4 className="font-display italic text-headline-md text-light-on-surface">
                {formatIndonesianDateLabel(selectedDate)}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => openNewForm(selectedDate)}
              className="shrink-0 w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center hover:bg-light-primary-container"
              aria-label="Tambah agenda di tanggal ini"
              title="Tambah agenda di tanggal ini"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
            </button>
          </div>

          {selectedDayItems.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[32px] text-light-primary/70" aria-hidden="true">
                event_available
              </span>
              <p className="font-body text-title-md text-light-on-surface">
                Belum ada agenda pada tanggal ini
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant max-w-xs">
                Klik tombol di bawah untuk menambah manual atau biarkan Buna membantu mengisi jadwal harian Anda.
              </p>
              <button
                type="button"
                onClick={() => openNewForm(selectedDate)}
                className="btn-shimmer mt-1 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm font-semibold inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">auto_awesome</span>
                <span>Tambah dengan Buna</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {selectedDayItems.map((item) => {
                const cat = getCategoryMeta(item.category);
                const prio = PRIORITY_META[item.priority] || PRIORITY_META.normal;
                const st = STATUS_META[item.status] || STATUS_META.terjadwal;
                const canModify =
                  item.ownerKey === actorSelfKey || activeAdminSession?.accountType === 'owner';
                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-3 flex flex-col gap-2 transition-colors ${
                      item.status === 'selesai'
                        ? 'bg-light-surface-container-lowest/70 border-emerald-500/30 opacity-85'
                        : 'bg-light-surface-container-lowest border-light-outline-variant/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${cat.badgeClass}`}>
                            <span className="material-symbols-outlined text-[12px]" aria-hidden="true">{cat.icon}</span>
                            {cat.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${prio.className}`}>
                            {prio.label}
                          </span>
                          {item.visibility === 'tim' && (
                            <span className="px-2 py-0.5 rounded-full bg-champagne-cream/80 text-on-champagne-cream text-[10px] font-semibold">
                              Tim
                            </span>
                          )}
                          {item.createdByBuna && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-primary/10 text-light-primary text-[10px] font-semibold">
                              <span className="material-symbols-outlined text-[11px]" aria-hidden="true">auto_awesome</span>
                              Buna
                            </span>
                          )}
                        </div>
                        <h5
                          className={`font-headline text-title-md text-light-on-surface ${
                            item.status === 'selesai' ? 'line-through' : ''
                          }`}
                        >
                          {item.title}
                        </h5>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-light-primary bg-light-primary/8 px-2 py-1 rounded-lg tabular-nums">
                        {item.startTime}
                        {item.endTime ? `–${item.endTime}` : ''}
                      </span>
                    </div>

                    {item.location && (
                      <p className="font-body text-[12px] text-light-on-surface-variant flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">location_on</span>
                        <span>{item.location}</span>
                      </p>
                    )}
                    {item.notes && (
                      <p className="font-body text-[12px] text-light-on-surface-variant leading-relaxed">
                        {item.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                      <div className="flex items-center gap-1.5 text-[11px] text-light-on-surface-variant">
                        <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-semibold ${st.className}`}>
                          <span className="material-symbols-outlined text-[12px]" aria-hidden="true">{st.icon}</span>
                          {st.label}
                        </span>
                        <span>· {item.ownerName}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <a
                          href={buildGoogleCalendarUrl({
                            title: item.title,
                            startDate: item.date,
                            endDate: item.date,
                            description: item.notes,
                            location: item.location,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Tambahkan ke Google Calendar"
                          className="w-7 h-7 rounded-lg bg-light-surface-container-high text-light-on-surface-variant hover:text-light-primary flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">open_in_new</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            downloadEventIcs({
                              id: item.id,
                              title: item.title,
                              startDate: item.date,
                              endDate: item.date,
                              description: item.notes,
                              location: item.location,
                            })
                          }
                          title="Unduh file .ics"
                          className="w-7 h-7 rounded-lg bg-light-surface-container-high text-light-on-surface-variant hover:text-light-primary flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">download</span>
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleDone(item)}
                              title={item.status === 'selesai' ? 'Tandai terjadwal' : 'Tandai selesai'}
                              className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                {item.status === 'selesai' ? 'undo' : 'check'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              title="Edit agenda"
                              className="w-7 h-7 rounded-lg bg-light-primary/10 text-light-primary hover:bg-light-primary/20 flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(item)}
                              title="Hapus agenda"
                              className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 flex items-center justify-center"
                            >
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
