import React, { useEffect, useMemo, useState } from 'react';
import { AccountAgendaCalendarPanel } from '../components/AccountAgendaCalendarPanel';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { subscribeBalqisUiAction } from '../utils/balqisActions';
import {
  buildCalendarGridDays,
  buildGoogleCalendarUrl,
  DAY_NAMES_SHORT_ID,
  doesEventCoverDate,
  downloadEventIcs,
  formatIndonesianDateLabel,
  formatShortIndonesianDate,
  getHolidaysForMonth,
  getWibTodayKey,
  MONTH_NAMES_ID,
} from '../data/indonesianHolidays';
import {
  CalendarActionTarget,
  CalendarEventCategory,
  CalendarEventItem,
  IndonesianHolidayEntry,
} from '../types/atelier';

type CalendarFilterId = 'all' | CalendarEventCategory | 'holidays';

const CATEGORY_META: Record<
  CalendarEventCategory,
  {
    label: string;
    shortLabel: string;
    icon: string;
    chipClass: string;
    dotClass: string;
    surfaceClass: string;
  }
> = {
  'open-po': {
    label: 'Open Pre-Order',
    shortLabel: 'Open PO',
    icon: 'shopping_bag',
    chipClass: 'bg-light-primary/12 text-light-primary border-light-primary/25',
    dotClass: 'bg-light-primary',
    surfaceClass: 'bg-light-primary/8 border-light-primary/25',
  },
  diskon: {
    label: 'Diskon & Promo',
    shortLabel: 'Diskon',
    icon: 'local_offer',
    chipClass: 'bg-rose-100 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
    surfaceClass: 'bg-rose-50/80 border-rose-200',
  },
  acara: {
    label: 'Acara & Trunk Show',
    shortLabel: 'Acara',
    icon: 'celebration',
    chipClass: 'bg-amber-100 text-amber-900 border-amber-200',
    dotClass: 'bg-amber-600',
    surfaceClass: 'bg-amber-50/80 border-amber-200',
  },
  kegiatan: {
    label: 'Kegiatan & Live',
    shortLabel: 'Kegiatan',
    icon: 'auto_awesome',
    chipClass: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-200',
    dotClass: 'bg-fuchsia-600',
    surfaceClass: 'bg-fuchsia-50/75 border-fuchsia-200',
  },
  'libur-kustom': {
    label: 'Hari Spesial Butik',
    shortLabel: 'Spesial',
    icon: 'favorite',
    chipClass: 'bg-pink-100 text-pink-900 border-pink-200',
    dotClass: 'bg-pink-500',
    surfaceClass: 'bg-pink-50/80 border-pink-200',
  },
};

const ACTION_TARGET_META: Record<CalendarActionTarget, { label: string; icon: string } | null> = {
  none: null,
  etalase: { label: 'Lihat Etalase Produk', icon: 'storefront' },
  preloved: { label: 'Lihat Koleksi Preloved', icon: 'loyalty' },
  jastip: { label: 'Buka Pemesanan Jastip', icon: 'flight_takeoff' },
  booking: { label: 'Booking Private Fitting', icon: 'calendar_month' },
  'my-diary': { label: 'Baca My Diary', icon: 'auto_stories' },
};

export function KalenderScreen() {
  const {
    goBack,
    navigate,
    params,
    calendarEvents,
    calendarSettings,
    isEligibleForAgenda,
    showToast,
  } = useAtelier();
  const todayKey = useMemo(() => getWibTodayKey(), []);
  const initialDateParts = useMemo(() => {
    const [y, m] = todayKey.split('-').map(Number);
    return { year: y || 2026, month: (m || 12) - 1 };
  }, [todayKey]);

  const [viewYear, setViewYear] = useState<number>(initialDateParts.year);
  const [viewMonth, setViewMonth] = useState<number>(initialDateParts.month);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [activeFilter, setActiveFilter] = useState<CalendarFilterId>('all');
  const [agendaMode, setAgendaMode] = useState<'public' | 'personal'>(() =>
    params.agendaTab === 'personal' && isEligibleForAgenda ? 'personal' : 'public'
  );

  useEffect(() => {
    if (!isEligibleForAgenda) {
      setAgendaMode('public');
    } else if (params.agendaTab === 'personal') {
      setAgendaMode('personal');
    }
  }, [isEligibleForAgenda, params.agendaTab]);

  const publishedEvents = useMemo(
    () =>
      calendarEvents
        .filter((ev) => ev.published)
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [calendarEvents]
  );

  const monthHolidays = useMemo(() => {
    const raw = getHolidaysForMonth(viewYear, viewMonth, calendarSettings.showObservances);
    if (!calendarSettings.showNationalHolidays) {
      return raw.filter((h) => h.kind === 'peringatan');
    }
    return raw;
  }, [viewYear, viewMonth, calendarSettings.showNationalHolidays, calendarSettings.showObservances]);

  const gridDays = useMemo(() => buildCalendarGridDays(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;

  const monthEvents = useMemo(() => {
    const monthStart = `${monthPrefix}01`;
    const monthEnd = `${monthPrefix}31`;
    return publishedEvents.filter((ev) => {
      const evEnd = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
      return ev.startDate <= monthEnd && evEnd >= monthStart;
    });
  }, [publishedEvents, monthPrefix]);

  const filteredEventsForView = useMemo(() => {
    if (activeFilter === 'holidays') return [];
    if (activeFilter === 'all') return publishedEvents;
    return publishedEvents.filter((ev) => ev.category === activeFilter);
  }, [publishedEvents, activeFilter]);

  const getHolidaysOnDate = (dateKey: string): IndonesianHolidayEntry[] => {
    if (activeFilter !== 'all' && activeFilter !== 'holidays') return [];
    const [yStr, mStr] = dateKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    if (y === viewYear && m === viewMonth) {
      return monthHolidays.filter((h) => h.date === dateKey);
    }
    const list = getHolidaysForMonth(y, m, calendarSettings.showObservances);
    const filteredList = calendarSettings.showNationalHolidays
      ? list
      : list.filter((h) => h.kind === 'peringatan');
    return filteredList.filter((h) => h.date === dateKey);
  };

  const getEventsOnDate = (dateKey: string): CalendarEventItem[] =>
    filteredEventsForView.filter((ev) => doesEventCoverDate(ev, dateKey));

  const selectedHolidays = useMemo(
    () => getHolidaysOnDate(selectedDate),
    [selectedDate, monthHolidays, activeFilter, calendarSettings]
  );

  const selectedEvents = useMemo(
    () => getEventsOnDate(selectedDate),
    [selectedDate, filteredEventsForView]
  );

  const upcomingEvents = useMemo(() => {
    const base = activeFilter === 'holidays' ? publishedEvents : filteredEventsForView;
    const future = base.filter((ev) => (ev.endDate || ev.startDate) >= todayKey);
    return (future.length > 0 ? future : base).slice(0, 6);
  }, [publishedEvents, filteredEventsForView, activeFilter, todayKey]);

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

  useEffect(() => {
    return subscribeBalqisUiAction((evt) => {
      if (evt.type !== 'kalender-control') return;
      if (evt.action === 'today') handleJumpToday();
      else if (evt.action === 'next-month') handleNextMonth();
      else if (evt.action === 'prev-month') handlePrevMonth();
      else if (evt.action === 'set-filter' && evt.filter) {
        setActiveFilter(evt.filter as CalendarFilterId);
      }
    });
  });

  const handleSelectDate = (dateKey: string, inCurrentMonth: boolean) => {
    setSelectedDate(dateKey);
    if (!inCurrentMonth) {
      const [y, m] = dateKey.split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
  };

  const handleNavigateTarget = (target?: CalendarActionTarget) => {
    if (!target || target === 'none') return;
    if (target === 'etalase') {
      navigate('etalase', { cat: 'all' });
    } else {
      navigate(target);
    }
  };

  const handleJumpToEvent = (ev: CalendarEventItem) => {
    const [y, m] = ev.startDate.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    setSelectedDate(ev.startDate);
  };

  const nationalHolidayCount = monthHolidays.filter((h) => h.kind !== 'peringatan').length;
  const observanceCount = monthHolidays.filter((h) => h.kind === 'peringatan').length;

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Sticky Contextual Header */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-7xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => goBack('home')}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary truncate">
                Kalender Butik · Libur Nasional Indonesia
              </p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Kalender &amp; Agenda
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary-container transition-colors shadow-sm"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              today
            </span>
            <span>Hari Ini</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-48 md:pb-16 flex flex-col gap-6">
        {isEligibleForAgenda && (
          <div className="flex flex-wrap items-center gap-2 p-1 rounded-full bg-light-surface-container-high border border-light-outline-variant/60 w-fit">
            <button
              type="button"
              onClick={() => setAgendaMode('public')}
              className={`px-4 py-1.5 rounded-full font-body text-label-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                agendaMode === 'public'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">public</span>
              <span>Kalender Butik (Publik)</span>
            </button>
            <button
              type="button"
              onClick={() => setAgendaMode('personal')}
              className={`px-4 py-1.5 rounded-full font-body text-label-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                agendaMode === 'personal'
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">lock_clock</span>
              <span>Agenda Harian Akun</span>
            </button>
          </div>
        )}

        {isEligibleForAgenda && agendaMode === 'personal' ? (
          <AccountAgendaCalendarPanel />
        ) : (
          <>
        {/* Feminine Editorial Banner */}
        <section
          aria-label="Sorotan Kalender Bulan Ini"
          className="rounded-2xl bg-gradient-to-br from-glass-surface via-[#481830] to-[#6e2447] text-on-glass-surface p-5 md:p-7 border border-champagne-cream/40 shadow-xl overflow-hidden relative"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full bg-royal-glow/20 blur-2xl"
          />
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7">
              <p className="font-body text-label-sm text-champagne-cream/90">
                {MONTH_NAMES_ID[viewMonth]} {viewYear} · Edisi Kurasi Wanita
              </p>
              <h2 className="font-display italic text-headline-lg md:text-display-lg text-champagne-cream mt-1 text-balance leading-tight">
                {calendarSettings.headerTitle || 'Kalender Butik & Hari Istimewa'}
              </h2>
              <p className="font-body text-body-md text-on-glass-surface/90 mt-2 leading-relaxed max-w-2xl">
                {calendarSettings.headerSubtitle}
              </p>
            </div>

            <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-on-glass-surface/10 backdrop-blur-sm border border-champagne-cream/25 p-3">
                <p className="font-body text-[11px] text-champagne-cream/85">Agenda Butik</p>
                <p className="font-display text-2xl font-bold text-on-glass-surface tabular-nums mt-0.5">
                  {monthEvents.length}
                </p>
                <p className="font-body text-[10px] text-on-glass-surface/75 truncate">
                  PO, Diskon &amp; Acara
                </p>
              </div>
              <div className="rounded-xl bg-on-glass-surface/10 backdrop-blur-sm border border-champagne-cream/25 p-3">
                <p className="font-body text-[11px] text-champagne-cream/85">Tanggal Merah</p>
                <p className="font-display text-2xl font-bold text-on-glass-surface tabular-nums mt-0.5">
                  {nationalHolidayCount}
                </p>
                <p className="font-body text-[10px] text-on-glass-surface/75 truncate">
                  Libur &amp; Cuti Bersama
                </p>
              </div>
              <div className="rounded-xl bg-on-glass-surface/10 backdrop-blur-sm border border-champagne-cream/25 p-3">
                <p className="font-body text-[11px] text-champagne-cream/85">Peringatan</p>
                <p className="font-display text-2xl font-bold text-on-glass-surface tabular-nums mt-0.5">
                  {observanceCount}
                </p>
                <p className="font-body text-[10px] text-on-glass-surface/75 truncate">
                  Hari Penting RI
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Category Filter Tabs */}
        <section aria-label="Filter Kategori Kalender" className="flex flex-col gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'all' as const, label: 'Semua Agenda', icon: 'calendar_month' },
              { id: 'open-po' as const, label: 'Open Pre-Order', icon: 'shopping_bag' },
              { id: 'diskon' as const, label: 'Diskon & Promo', icon: 'local_offer' },
              { id: 'acara' as const, label: 'Acara Butik', icon: 'celebration' },
              { id: 'kegiatan' as const, label: 'Kegiatan & Live', icon: 'auto_awesome' },
              { id: 'holidays' as const, label: 'Libur & Peringatan RI', icon: 'flag' },
            ].map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-body text-label-sm whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                      : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant/60 hover:border-light-primary/60'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main 2-Column Interactive Calendar + Selected Date Agenda Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Monthly Calendar Grid */}
          <section
            aria-label="Tampilan Bulanan Kalender"
            className="lg:col-span-7 rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 md:p-6 shadow-sm flex flex-col gap-4"
          >
            {/* Month Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/40">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Bulan sebelumnya"
                  className="w-9 h-9 rounded-full bg-light-surface-container-high text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <div className="px-1">
                  <h2 className="font-display italic text-headline-md md:text-headline-lg text-light-on-surface leading-tight">
                    {MONTH_NAMES_ID[viewMonth]} {viewYear}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Bulan berikutnya"
                  className="w-9 h-9 rounded-full bg-light-surface-container-high text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="calendar-month-select">
                  Pilih Bulan
                </label>
                <select
                  id="calendar-month-select"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 font-body text-label-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  {MONTH_NAMES_ID.map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor="calendar-year-select">
                  Pilih Tahun
                </label>
                <select
                  id="calendar-year-select"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 font-body text-label-sm text-light-on-surface tabular-nums focus:outline-none focus:border-light-primary"
                >
                  {[2025, 2026, 2027, 2028].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 md:gap-1.5 text-center">
              {DAY_NAMES_SHORT_ID.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`py-1.5 font-body text-label-sm ${
                    idx === 0 ? 'text-light-error' : 'text-light-on-surface-variant'
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Calendar Cells */}
            <div className="grid grid-cols-7 gap-1 md:gap-1.5">
              {gridDays.map((cell) => {
                const cellHolidays = getHolidaysOnDate(cell.dateKey);
                const cellEvents = getEventsOnDate(cell.dateKey);
                const hasRedHoliday = cellHolidays.some(
                  (h) => h.kind === 'libur-nasional' || h.kind === 'cuti-bersama'
                );
                const hasObservance = cellHolidays.some((h) => h.kind === 'peringatan');
                const isSunday = new Date(`${cell.dateKey}T00:00:00Z`).getUTCDay() === 0;
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDate;
                const totalItems = cellHolidays.length + cellEvents.length;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => handleSelectDate(cell.dateKey, cell.inCurrentMonth)}
                    aria-label={`${formatIndonesianDateLabel(cell.dateKey)}${
                      totalItems > 0 ? `, ${totalItems} agenda` : ''
                    }`}
                    aria-pressed={isSelected}
                    className={`min-h-[58px] md:min-h-[90px] rounded-xl p-1.5 md:p-2 text-left flex flex-col justify-between transition-all border ${
                      isSelected
                        ? 'bg-light-primary/8 border-light-primary ring-2 ring-light-primary/35 shadow-sm'
                        : hasRedHoliday && cell.inCurrentMonth
                          ? 'bg-rose-50/65 border-rose-200/80 hover:border-light-primary/60'
                          : cell.inCurrentMonth
                            ? 'bg-light-surface-container-low/45 border-light-outline-variant/40 hover:border-light-primary/50 hover:bg-light-surface-container-low'
                            : 'bg-light-surface-container-low/15 border-transparent opacity-45 hover:opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-body text-label-sm tabular-nums ${
                          isToday
                            ? 'bg-light-primary text-light-on-primary font-semibold shadow-sm'
                            : hasRedHoliday || isSunday
                              ? 'text-light-error font-semibold'
                              : 'text-light-on-surface'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      {totalItems > 0 && (
                        <span className="md:hidden font-mono text-[9px] text-light-primary tabular-nums">
                          {totalItems}
                        </span>
                      )}
                    </div>

                    {/* Desktop concise preview lines */}
                    <div className="hidden md:flex flex-col gap-0.5 w-full mt-1 overflow-hidden">
                      {cellHolidays.slice(0, 1).map((hol) => (
                        <span
                          key={hol.id}
                          className={`block w-full truncate rounded px-1 py-0.5 font-body text-[10px] leading-tight ${
                            hol.kind === 'peringatan'
                              ? 'bg-amber-100/90 text-amber-900'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {hol.name}
                        </span>
                      ))}
                      {cellEvents.slice(0, cellHolidays.length > 0 ? 1 : 2).map((ev) => {
                        const meta = CATEGORY_META[ev.category];
                        return (
                          <span
                            key={ev.id}
                            className={`block w-full truncate rounded px-1 py-0.5 font-body text-[10px] leading-tight border ${meta.chipClass}`}
                          >
                            {ev.title}
                          </span>
                        );
                      })}
                      {totalItems > 2 && (
                        <span className="font-body text-[9px] text-light-primary font-medium px-0.5">
                          +{totalItems - 2} lainnya
                        </span>
                      )}
                    </div>

                    {/* Mobile clean category color bars */}
                    <div className="flex md:hidden items-center gap-0.5 mt-1 flex-wrap">
                      {hasRedHoliday && (
                        <span className="w-2 h-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                      )}
                      {hasObservance && (
                        <span className="w-2 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                      )}
                      {cellEvents.slice(0, 3).map((ev) => (
                        <span
                          key={ev.id}
                          className={`w-2 h-1.5 rounded-full ${CATEGORY_META[ev.category].dotClass}`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Clean Color & Text Legend */}
            <div className="pt-3 border-t border-light-outline-variant/40 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-light-on-surface-variant font-body">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" aria-hidden="true" />
                <span>Libur Nasional / Cuti Bersama</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                <span>Hari Peringatan</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-light-primary" aria-hidden="true" />
                <span>Open PO</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-600" aria-hidden="true" />
                <span>Kegiatan</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600" aria-hidden="true" />
                <span>Acara Butik</span>
              </span>
            </div>
          </section>

          {/* Right 5 Cols: Selected Date Detailed Agenda */}
          <aside
            aria-label="Detail Agenda Tanggal Terpilih"
            className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 md:p-6 shadow-sm flex flex-col gap-4"
          >
            <div className="pb-3 border-b border-light-outline-variant/50 flex items-start justify-between gap-3">
              <div>
                <p className="font-body text-label-sm text-light-primary">
                  Agenda Tanggal Terpilih
                  {selectedDate === todayKey ? ' · Hari Ini' : ''}
                </p>
                <h3 className="font-display italic text-headline-md text-light-on-surface mt-0.5">
                  {formatIndonesianDateLabel(selectedDate)}
                </h3>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums shrink-0 pt-1">
                {selectedHolidays.length + selectedEvents.length} Catatan
              </span>
            </div>

            {selectedHolidays.length === 0 && selectedEvents.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/40 p-6 text-center flex flex-col items-center gap-2.5">
                <span
                  className="material-symbols-outlined text-[36px] text-light-primary/70"
                  aria-hidden="true"
                >
                  event_available
                </span>
                <p className="font-body text-title-md text-light-on-surface">
                  Belum ada jadwal khusus pada tanggal ini
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant max-w-xs">
                  Pilih tanggal bertanda atau lihat daftar Open Pre-Order, Promo, dan Hari Libur Indonesia di bawah.
                </p>
                {upcomingEvents[0] && (
                  <button
                    type="button"
                    onClick={() => handleJumpToEvent(upcomingEvents[0])}
                    className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      arrow_forward
                    </span>
                    <span>Ke Agenda Terdekat</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Holidays / Observances on Selected Date */}
                {selectedHolidays.map((hol) => (
                  <article
                    key={hol.id}
                    className={`rounded-xl p-3.5 border ${
                      hol.kind === 'peringatan'
                        ? 'bg-amber-50/85 border-amber-200 text-amber-950'
                        : 'bg-rose-50/90 border-rose-200 text-rose-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-body opacity-85">
                      <span>
                        {hol.kind === 'libur-nasional'
                          ? 'Hari Libur Nasional RI'
                          : hol.kind === 'cuti-bersama'
                            ? 'Cuti Bersama Resmi'
                            : 'Hari Peringatan Indonesia'}
                      </span>
                      <span className="tabular-nums">{formatShortIndonesianDate(hol.date)}</span>
                    </div>
                    <h4 className="font-headline text-title-md mt-1">{hol.name}</h4>
                    {hol.description && (
                      <p className="font-body text-[12px] opacity-85 mt-1 leading-relaxed">
                        {hol.description}
                      </p>
                    )}
                  </article>
                ))}

                {/* Admin Boutique Events on Selected Date */}
                {selectedEvents.map((ev) => {
                  const meta = CATEGORY_META[ev.category];
                  const actionMeta = ACTION_TARGET_META[ev.actionTarget || 'none'];
                  const gcalUrl = buildGoogleCalendarUrl({
                    title: ev.title,
                    startDate: ev.startDate,
                    endDate: ev.endDate,
                    description: ev.description,
                    location: ev.location,
                  });

                  return (
                    <article
                      key={ev.id}
                      className={`rounded-xl p-4 border bg-light-surface-container-lowest ${meta.surfaceClass} flex flex-col gap-2.5`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-light-on-surface-variant font-body">
                        <span className="inline-flex items-center gap-1 font-semibold text-light-primary">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {meta.icon}
                          </span>
                          <span>{meta.label}</span>
                        </span>
                        {ev.highlightBadge && (
                          <span className="font-medium text-light-on-surface tabular-nums">
                            {ev.highlightBadge}
                          </span>
                        )}
                      </div>

                      <h4 className="font-headline text-headline-md text-light-on-surface leading-snug">
                        {ev.title}
                      </h4>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-light-on-surface-variant font-body tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            calendar_today
                          </span>
                          <span>
                            {ev.endDate && ev.endDate > ev.startDate
                              ? `${formatShortIndonesianDate(ev.startDate)} – ${formatShortIndonesianDate(ev.endDate)}`
                              : formatShortIndonesianDate(ev.startDate)}
                          </span>
                        </span>
                        {ev.timeLabel && (
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              schedule
                            </span>
                            <span>{ev.timeLabel}</span>
                          </span>
                        )}
                        {ev.location && (
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              location_on
                            </span>
                            <span>{ev.location}</span>
                          </span>
                        )}
                      </div>

                      {ev.description && (
                        <p className="font-body text-body-md text-light-on-surface/90 leading-relaxed">
                          {ev.description}
                        </p>
                      )}

                      <div className="pt-2 border-t border-light-outline-variant/40 flex flex-wrap items-center gap-2">
                        {actionMeta && (
                          <button
                            type="button"
                            onClick={() => handleNavigateTarget(ev.actionTarget)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary-container transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              {actionMeta.icon}
                            </span>
                            <span>{actionMeta.label}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            downloadEventIcs({
                              id: ev.id,
                              title: ev.title,
                              startDate: ev.startDate,
                              endDate: ev.endDate,
                              description: ev.description,
                              location: ev.location,
                            });
                            showToast('Pengingat kalender (.ics) diunduh');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-high border border-light-outline-variant text-light-on-surface font-body text-label-sm whitespace-nowrap shrink-0 hover:border-light-primary transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            download
                          </span>
                          <span>Simpan (.ics)</span>
                        </button>
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            event
                          </span>
                          <span>Google Calendar</span>
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </aside>
        </div>

        {/* Upcoming Boutique Agenda Spotlight */}
        <section aria-label="Jadwal Butik Mendatang" className="flex flex-col gap-4 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-body text-label-sm text-light-primary">
                Rencana Cantik &amp; Penawaran Khusus
              </p>
              <h2 className="font-display italic text-headline-md md:text-headline-lg text-light-on-surface">
                Agenda Open PO, Diskon &amp; Acara Terjadwal
              </h2>
            </div>
            <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
              {upcomingEvents.length} jadwal ditampilkan
            </span>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant/60 p-8 text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Belum ada jadwal kegiatan untuk filter ini. Pantau terus pembaruan terbaru dari Admin Bunawan Atelier.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {upcomingEvents.map((ev) => {
                const meta = CATEGORY_META[ev.category];
                return (
                  <article
                    key={ev.id}
                    className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-3 hover:border-light-primary/60 transition-colors shadow-sm"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-body text-light-on-surface-variant">
                        <span className="inline-flex items-center gap-1 text-light-primary font-semibold">
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {meta.icon}
                          </span>
                          <span>{meta.label}</span>
                        </span>
                        <span className="tabular-nums">
                          {formatShortIndonesianDate(ev.startDate)}
                        </span>
                      </div>
                      <h3 className="font-headline text-headline-md text-light-on-surface leading-snug">
                        {ev.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant line-clamp-3">
                        {ev.description}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                      <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                        {ev.highlightBadge || ev.location || ev.timeLabel || 'Bunawan Atelier'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleJumpToEvent(ev)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-surface-container-high text-light-primary font-body text-label-sm whitespace-nowrap shrink-0 hover:bg-light-primary hover:text-light-on-primary transition-colors"
                      >
                        <span>Lihat Tanggal</span>
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* National Holidays & Observances Index for Current Month */}
        <section
          aria-label="Daftar Hari Libur dan Peringatan Bulan Ini"
          className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant/60 p-4 md:p-6 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/40">
            <div>
              <p className="font-body text-label-sm text-light-primary">Kalender Resmi Indonesia</p>
              <h2 className="font-display italic text-headline-md text-light-on-surface">
                Hari Libur &amp; Peringatan · {MONTH_NAMES_ID[viewMonth]} {viewYear}
              </h2>
            </div>
            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
              {monthHolidays.length} Hari Penting
            </span>
          </div>

          {monthHolidays.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant py-3">
              Tidak ada hari libur nasional atau peringatan tercatat pada bulan ini.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {monthHolidays.map((hol) => (
                <button
                  key={hol.id}
                  type="button"
                  onClick={() => setSelectedDate(hol.date)}
                  className="text-left rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/50 p-3 flex items-center justify-between gap-3 hover:border-light-primary transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {hol.kind === 'libur-nasional'
                        ? 'Libur Nasional'
                        : hol.kind === 'cuti-bersama'
                          ? 'Cuti Bersama'
                          : 'Hari Peringatan'}
                    </p>
                    <p className="font-body text-title-md text-light-on-surface truncate">
                      {hol.name}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-label-sm tabular-nums shrink-0 ${
                      hol.kind === 'peringatan' ? 'text-amber-700' : 'text-light-error'
                    }`}
                  >
                    {formatShortIndonesianDate(hol.date)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
          </>
        )}
      </main>

      <MobileFloatingFooterDock activeScreen="kalender" variant="home" />
    </div>
  );
}
