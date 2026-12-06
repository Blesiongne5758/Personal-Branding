import { CalendarEventItem, IndonesianHolidayEntry } from '../types/atelier';

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const DAY_NAMES_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const DAY_NAMES_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Daftar Hari Libur Nasional, Cuti Bersama, & Hari Peringatan Nasional Indonesia (2025 - 2027)
 */
export const INDONESIAN_HOLIDAYS: IndonesianHolidayEntry[] = [
  // ==================== 2025 ====================
  { id: 'hol-2025-01-01', date: '2025-01-01', name: 'Tahun Baru 2025 Masehi', kind: 'libur-nasional' },
  { id: 'hol-2025-01-27', date: '2025-01-27', name: 'Isra Mikraj Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2025-01-28', date: '2025-01-28', name: 'Cuti Bersama Tahun Baru Imlek 2576', kind: 'cuti-bersama' },
  { id: 'hol-2025-01-29', date: '2025-01-29', name: 'Tahun Baru Imlek 2576 Kongzili', kind: 'libur-nasional' },
  { id: 'hol-2025-03-28', date: '2025-03-28', name: 'Cuti Bersama Hari Suci Nyepi', kind: 'cuti-bersama' },
  { id: 'hol-2025-03-29', date: '2025-03-29', name: 'Hari Suci Nyepi Tahun Baru Saka 1947', kind: 'libur-nasional' },
  { id: 'hol-2025-03-31', date: '2025-03-31', name: 'Hari Raya Idul Fitri 1446 H', kind: 'libur-nasional' },
  { id: 'hol-2025-04-01', date: '2025-04-01', name: 'Hari Raya Idul Fitri 1446 H (Hari Kedua)', kind: 'libur-nasional' },
  { id: 'hol-2025-04-02', date: '2025-04-02', name: 'Cuti Bersama Idul Fitri 1446 H', kind: 'cuti-bersama' },
  { id: 'hol-2025-04-03', date: '2025-04-03', name: 'Cuti Bersama Idul Fitri 1446 H', kind: 'cuti-bersama' },
  { id: 'hol-2025-04-04', date: '2025-04-04', name: 'Cuti Bersama Idul Fitri 1446 H', kind: 'cuti-bersama' },
  { id: 'hol-2025-04-07', date: '2025-04-07', name: 'Cuti Bersama Idul Fitri 1446 H', kind: 'cuti-bersama' },
  { id: 'hol-2025-04-18', date: '2025-04-18', name: 'Wafat Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2025-04-20', date: '2025-04-20', name: 'Kebangkitan Yesus Kristus (Paskah)', kind: 'libur-nasional' },
  { id: 'hol-2025-05-01', date: '2025-05-01', name: 'Hari Buruh Internasional', kind: 'libur-nasional' },
  { id: 'hol-2025-05-12', date: '2025-05-12', name: 'Hari Raya Waisak 2569 BE', kind: 'libur-nasional' },
  { id: 'hol-2025-05-13', date: '2025-05-13', name: 'Cuti Bersama Hari Raya Waisak', kind: 'cuti-bersama' },
  { id: 'hol-2025-05-29', date: '2025-05-29', name: 'Kenaikan Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2025-05-30', date: '2025-05-30', name: 'Cuti Bersama Kenaikan Yesus Kristus', kind: 'cuti-bersama' },
  { id: 'hol-2025-06-01', date: '2025-06-01', name: 'Hari Lahir Pancasila', kind: 'libur-nasional' },
  { id: 'hol-2025-06-06', date: '2025-06-06', name: 'Hari Raya Idul Adha 1446 H', kind: 'libur-nasional' },
  { id: 'hol-2025-06-09', date: '2025-06-09', name: 'Cuti Bersama Hari Raya Idul Adha', kind: 'cuti-bersama' },
  { id: 'hol-2025-06-27', date: '2025-06-27', name: 'Tahun Baru Islam 1447 H', kind: 'libur-nasional' },
  { id: 'hol-2025-08-17', date: '2025-08-17', name: 'Hari Kemerdekaan Republik Indonesia', kind: 'libur-nasional' },
  { id: 'hol-2025-09-05', date: '2025-09-05', name: 'Maulid Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2025-12-25', date: '2025-12-25', name: 'Kelahiran Yesus Kristus (Hari Natal)', kind: 'libur-nasional' },
  { id: 'hol-2025-12-26', date: '2025-12-26', name: 'Cuti Bersama Hari Raya Natal', kind: 'cuti-bersama' },

  // ==================== 2026 ====================
  { id: 'hol-2026-01-01', date: '2026-01-01', name: 'Tahun Baru 2026 Masehi', kind: 'libur-nasional' },
  { id: 'hol-2026-01-16', date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2026-02-16', date: '2026-02-16', name: 'Cuti Bersama Tahun Baru Imlek 2577', kind: 'cuti-bersama' },
  { id: 'hol-2026-02-17', date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili', kind: 'libur-nasional' },
  { id: 'hol-2026-03-18', date: '2026-03-18', name: 'Cuti Bersama Hari Suci Nyepi', kind: 'cuti-bersama' },
  { id: 'hol-2026-03-19', date: '2026-03-19', name: 'Hari Suci Nyepi Tahun Baru Saka 1948', kind: 'libur-nasional' },
  { id: 'hol-2026-03-20', date: '2026-03-20', name: 'Cuti Bersama Idul Fitri 1447 H', kind: 'cuti-bersama' },
  { id: 'hol-2026-03-21', date: '2026-03-21', name: 'Hari Raya Idul Fitri 1447 H', kind: 'libur-nasional' },
  { id: 'hol-2026-03-22', date: '2026-03-22', name: 'Hari Raya Idul Fitri 1447 H (Hari Kedua)', kind: 'libur-nasional' },
  { id: 'hol-2026-03-23', date: '2026-03-23', name: 'Cuti Bersama Idul Fitri 1447 H', kind: 'cuti-bersama' },
  { id: 'hol-2026-03-24', date: '2026-03-24', name: 'Cuti Bersama Idul Fitri 1447 H', kind: 'cuti-bersama' },
  { id: 'hol-2026-04-03', date: '2026-04-03', name: 'Wafat Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2026-04-05', date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)', kind: 'libur-nasional' },
  { id: 'hol-2026-05-01', date: '2026-05-01', name: 'Hari Buruh Internasional', kind: 'libur-nasional' },
  { id: 'hol-2026-05-14', date: '2026-05-14', name: 'Kenaikan Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2026-05-15', date: '2026-05-15', name: 'Cuti Bersama Kenaikan Yesus Kristus', kind: 'cuti-bersama' },
  { id: 'hol-2026-05-27', date: '2026-05-27', name: 'Hari Raya Idul Adha 1447 H', kind: 'libur-nasional' },
  { id: 'hol-2026-05-28', date: '2026-05-28', name: 'Cuti Bersama Hari Raya Idul Adha', kind: 'cuti-bersama' },
  { id: 'hol-2026-05-31', date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE', kind: 'libur-nasional' },
  { id: 'hol-2026-06-01', date: '2026-06-01', name: 'Hari Lahir Pancasila', kind: 'libur-nasional' },
  { id: 'hol-2026-06-16', date: '2026-06-16', name: 'Tahun Baru Islam 1448 H', kind: 'libur-nasional' },
  { id: 'hol-2026-08-17', date: '2026-08-17', name: 'Hari Kemerdekaan Republik Indonesia ke-81', kind: 'libur-nasional' },
  { id: 'hol-2026-08-25', date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2026-12-24', date: '2026-12-24', name: 'Cuti Bersama Hari Raya Natal', kind: 'cuti-bersama' },
  { id: 'hol-2026-12-25', date: '2026-12-25', name: 'Kelahiran Yesus Kristus (Hari Natal)', kind: 'libur-nasional' },

  // ==================== 2027 ====================
  { id: 'hol-2027-01-01', date: '2027-01-01', name: 'Tahun Baru 2027 Masehi', kind: 'libur-nasional' },
  { id: 'hol-2027-01-05', date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2027-02-06', date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili', kind: 'libur-nasional' },
  { id: 'hol-2027-03-08', date: '2027-03-08', name: 'Hari Suci Nyepi Tahun Baru Saka 1949', kind: 'libur-nasional' },
  { id: 'hol-2027-03-10', date: '2027-03-10', name: 'Hari Raya Idul Fitri 1448 H', kind: 'libur-nasional' },
  { id: 'hol-2027-03-11', date: '2027-03-11', name: 'Hari Raya Idul Fitri 1448 H (Hari Kedua)', kind: 'libur-nasional' },
  { id: 'hol-2027-03-26', date: '2027-03-26', name: 'Wafat Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2027-03-28', date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)', kind: 'libur-nasional' },
  { id: 'hol-2027-05-01', date: '2027-05-01', name: 'Hari Buruh Internasional', kind: 'libur-nasional' },
  { id: 'hol-2027-05-06', date: '2027-05-06', name: 'Kenaikan Yesus Kristus', kind: 'libur-nasional' },
  { id: 'hol-2027-05-17', date: '2027-05-17', name: 'Hari Raya Idul Adha 1448 H', kind: 'libur-nasional' },
  { id: 'hol-2027-05-20', date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE', kind: 'libur-nasional' },
  { id: 'hol-2027-06-01', date: '2027-06-01', name: 'Hari Lahir Pancasila', kind: 'libur-nasional' },
  { id: 'hol-2027-06-06', date: '2027-06-06', name: 'Tahun Baru Islam 1449 H', kind: 'libur-nasional' },
  { id: 'hol-2027-08-15', date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW', kind: 'libur-nasional' },
  { id: 'hol-2027-08-17', date: '2027-08-17', name: 'Hari Kemerdekaan Republik Indonesia ke-82', kind: 'libur-nasional' },
  { id: 'hol-2027-12-25', date: '2027-12-25', name: 'Kelahiran Yesus Kristus (Hari Natal)', kind: 'libur-nasional' },
];

/**
 * Hari Peringatan Penting Indonesia & Wanita (berulang tiap tahun)
 */
const ANNUAL_OBSERVANCES: Array<{ monthDay: string; name: string; description: string }> = [
  {
    monthDay: '02-14',
    name: 'Hari Kasih Sayang',
    description: 'Momen berbagi apresiasi, hadiah manis, dan perayaan kehangatan bersama orang terkasih.',
  },
  {
    monthDay: '03-08',
    name: 'Hari Perempuan Internasional',
    description: 'Perayaan karya, kepemimpinan, dan pemberdayaan perempuan di seluruh dunia.',
  },
  {
    monthDay: '04-21',
    name: 'Hari Kartini',
    description: 'Peringatan emansipasi wanita Indonesia — momen istimewa mengenakan kebaya & wastra nusantara.',
  },
  {
    monthDay: '04-22',
    name: 'Hari Bumi',
    description: 'Peringatan kepedulian lingkungan & pilihan fashion berkelanjutan (preloved & slow fashion).',
  },
  {
    monthDay: '05-02',
    name: 'Hari Pendidikan Nasional',
    description: 'Peringatan hari kelahiran Ki Hajar Dewantara dan semangat belajar sepanjang hayat.',
  },
  {
    monthDay: '05-20',
    name: 'Hari Kebangkitan Nasional',
    description: 'Peringatan persatuan dan kebangkitan semangat nasional Indonesia.',
  },
  {
    monthDay: '06-21',
    name: 'Hari Krida Pertanian & Musik Dunia',
    description: 'Apresiasi seni musik dan kreativitas budaya.',
  },
  {
    monthDay: '07-23',
    name: 'Hari Anak Nasional',
    description: 'Peringatan perlindungan, kebahagiaan, dan tumbuh kembang anak Indonesia.',
  },
  {
    monthDay: '08-14',
    name: 'Hari Pramuka Nasional',
    description: 'Peringatan gerakan kepanduan nasional Indonesia.',
  },
  {
    monthDay: '09-04',
    name: 'Hari Pelanggan Nasional',
    description: 'Hari apresiasi spesial bagi seluruh sahabat & pelanggan setia.',
  },
  {
    monthDay: '10-01',
    name: 'Hari Kesaktian Pancasila',
    description: 'Peringatan nasional pengukuhan nilai-nilai Pancasila.',
  },
  {
    monthDay: '10-02',
    name: 'Hari Batik Nasional',
    description: 'Perayaan warisan budaya batik Indonesia sebagai kebanggaan berbusana nusantara.',
  },
  {
    monthDay: '10-28',
    name: 'Hari Sumpah Pemuda',
    description: 'Peringatan ikrar persatuan pemuda-pemudi Indonesia.',
  },
  {
    monthDay: '11-10',
    name: 'Hari Pahlawan',
    description: 'Mengenang jasa para pahlawan bangsa Indonesia.',
  },
  {
    monthDay: '11-12',
    name: 'Hari Kesehatan Nasional',
    description: 'Momentum menjaga kesehatan, kebugaran, dan perawatan diri.',
  },
  {
    monthDay: '11-25',
    name: 'Hari Guru Nasional',
    description: 'Hari penghormatan dan terima kasih kepada para pendidik Indonesia.',
  },
  {
    monthDay: '12-22',
    name: 'Hari Ibu Nasional',
    description: 'Hari spesial merayakan kasih, ketangguhan, dan peran mulia seorang ibu & perempuan Indonesia.',
  },
  {
    monthDay: '12-31',
    name: 'Malam Pergantian Tahun',
    description: 'Malam penutup tahun dan persiapan menyambut lembaran baru.',
  },
];

export function getWibTodayKey(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function toDateKey(year: number, monthIndex0: number, day: number): string {
  const mm = String(monthIndex0 + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function formatIndonesianDateLabel(dateKey: string): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const d = Number(dStr);
  if (!y || Number.isNaN(m) || !d) return dateKey;
  const dateObj = new Date(Date.UTC(y, m, d));
  const dayName = DAY_NAMES_FULL_ID[dateObj.getUTCDay()] || '';
  const monthName = MONTH_NAMES_ID[m] || '';
  return `${dayName}, ${d} ${monthName} ${y}`;
}

export function formatShortIndonesianDate(dateKey: string): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const d = Number(dStr);
  if (!y || Number.isNaN(m) || !d) return dateKey;
  return `${d} ${MONTH_NAMES_ID[m]?.slice(0, 3) || mStr} ${y}`;
}

export function getHolidaysForMonth(
  year: number,
  monthIndex0: number,
  includeObservances = true
): IndonesianHolidayEntry[] {
  const prefix = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-`;
  const fixedHolidays = INDONESIAN_HOLIDAYS.filter((h) => h.date.startsWith(prefix));

  if (!includeObservances) {
    return fixedHolidays;
  }

  const mmPrefix = `${String(monthIndex0 + 1).padStart(2, '0')}-`;
  const observances: IndonesianHolidayEntry[] = ANNUAL_OBSERVANCES.filter((obs) =>
    obs.monthDay.startsWith(mmPrefix)
  ).map((obs) => ({
    id: `obs-${year}-${obs.monthDay}`,
    date: `${year}-${obs.monthDay}`,
    name: obs.name,
    kind: 'peringatan',
    description: obs.description,
  }));

  return [...fixedHolidays, ...observances].sort((a, b) => a.date.localeCompare(b.date));
}

export function doesEventCoverDate(event: CalendarEventItem, dateKey: string): boolean {
  const start = event.startDate;
  const end = event.endDate && event.endDate >= start ? event.endDate : start;
  return dateKey >= start && dateKey <= end;
}

export function buildCalendarGridDays(year: number, monthIndex0: number): Array<{
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}> {
  const firstDayOfMonth = new Date(year, monthIndex0, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const prevMonthDays = new Date(year, monthIndex0, 0).getDate();

  const cells: Array<{ dateKey: string; dayNumber: number; inCurrentMonth: boolean }> = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevDate = new Date(year, monthIndex0 - 1, d);
    cells.push({
      dateKey: toDateKey(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      dayNumber: d,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateKey: toDateKey(year, monthIndex0, d),
      dayNumber: d,
      inCurrentMonth: true,
    });
  }

  const totalCells = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < totalCells) {
    const nextDate = new Date(year, monthIndex0 + 1, nextDay);
    cells.push({
      dateKey: toDateKey(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
      dayNumber: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  startDate: string;
  endDate?: string;
  description?: string;
  location?: string;
}): string {
  const startCompact = params.startDate.replace(/-/g, '');
  const endBase = params.endDate && params.endDate >= params.startDate ? params.endDate : params.startDate;
  const endDateObj = new Date(`${endBase}T00:00:00Z`);
  endDateObj.setUTCDate(endDateObj.getUTCDate() + 1);
  const endCompact = endDateObj.toISOString().slice(0, 10).replace(/-/g, '');

  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', `Bunawan Atelier · ${params.title}`);
  url.searchParams.set('dates', `${startCompact}/${endCompact}`);
  if (params.description) url.searchParams.set('details', params.description);
  if (params.location) url.searchParams.set('location', params.location);
  return url.toString();
}

export function downloadEventIcs(params: {
  id: string;
  title: string;
  startDate: string;
  endDate?: string;
  description?: string;
  location?: string;
}): void {
  const startCompact = params.startDate.replace(/-/g, '');
  const endBase = params.endDate && params.endDate >= params.startDate ? params.endDate : params.startDate;
  const endDateObj = new Date(`${endBase}T00:00:00Z`);
  endDateObj.setUTCDate(endDateObj.getUTCDate() + 1);
  const endCompact = endDateObj.toISOString().slice(0, 10).replace(/-/g, '');

  const escapeIcs = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bunawan Atelier//Kalender Butik//ID',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${params.id}@bunawanatelier.id`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${startCompact}`,
    `DTEND;VALUE=DATE:${endCompact}`,
    `SUMMARY:${escapeIcs(`Bunawan Atelier — ${params.title}`)}`,
    params.description ? `DESCRIPTION:${escapeIcs(params.description)}` : '',
    params.location ? `LOCATION:${escapeIcs(params.location)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'agenda-atelier'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
