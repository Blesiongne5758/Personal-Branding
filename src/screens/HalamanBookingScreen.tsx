import React, { useEffect, useMemo, useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { IMAGES, formatRp } from '../data/initialData';

const SVC_INFO = {
  'Private Fitting': {
    title: 'Sesi Private Styling & Fitting',
    desc: 'Konsultasi padu padan topi, gaun & aksesori.',
    img: IMAGES.sunhat,
  },
  'Custom Cake': {
    title: 'Booking Kue Ulang Tahun & Acara',
    desc: 'Diskusi desain, rasa, dan ukuran kue bertingkat.',
    img: IMAGES.cake,
  },
  'Jastip Pony': {
    title: 'Pre-Order Jastip Little Pony',
    desc: 'Slot prioritas koleksi terbatas langsung dari Jepang.',
    img: IMAGES.pony,
  },
} as const;

type ServiceType = keyof typeof SVC_INFO;

export function HalamanBookingScreen() {
  const { goBack, navigate, setCheckoutContext, bookingSettings } = useAtelier();

  const serviceEnabledMap: Record<ServiceType, boolean> = useMemo(
    () => ({
      'Private Fitting': bookingSettings.privateFittingEnabled,
      'Custom Cake': bookingSettings.customCakeEnabled,
      'Jastip Pony': bookingSettings.jastipPonyEnabled,
    }),
    [
      bookingSettings.privateFittingEnabled,
      bookingSettings.customCakeEnabled,
      bookingSettings.jastipPonyEnabled,
    ]
  );

  const enabledDates = useMemo(
    () => bookingSettings.availableDates.filter((d) => d.enabled),
    [bookingSettings.availableDates]
  );

  const availableTimes = bookingSettings.availableTimes;
  const dpAmount = Math.max(0, Number(bookingSettings.dpAmount) || 0);

  const visibleServices = useMemo(
    () =>
      (Object.keys(SVC_INFO) as ServiceType[]).filter(
        (svc) => svc !== 'Private Fitting' || bookingSettings.privateFittingEnabled
      ),
    [bookingSettings.privateFittingEnabled]
  );

  const [service, setService] = useState<ServiceType>(
    () => visibleServices.find((svc) => serviceEnabledMap[svc]) || visibleServices[0] || 'Custom Cake'
  );
  const [selectedDate, setSelectedDate] = useState(
    () => enabledDates[0]?.date || ''
  );
  const [selectedTime, setSelectedTime] = useState(
    () => availableTimes[0] || ''
  );
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visibleServices.includes(service)) {
      const nextSvc = visibleServices.find((svc) => serviceEnabledMap[svc]) || visibleServices[0];
      if (nextSvc) setService(nextSvc);
    }
  }, [visibleServices, service, serviceEnabledMap]);

  useEffect(() => {
    if (enabledDates.length === 0) {
      if (selectedDate !== '') setSelectedDate('');
      return;
    }
    if (!enabledDates.some((d) => d.date === selectedDate)) {
      setSelectedDate(enabledDates[0].date);
    }
  }, [enabledDates, selectedDate]);

  useEffect(() => {
    if (availableTimes.length === 0) {
      if (selectedTime !== '') setSelectedTime('');
      return;
    }
    if (!availableTimes.includes(selectedTime)) {
      setSelectedTime(availableTimes[0]);
    }
  }, [availableTimes, selectedTime]);

  const info = SVC_INFO[service];
  const isSelectedServiceEnabled = serviceEnabledMap[service];
  const canProceed =
    isSelectedServiceEnabled && Boolean(selectedDate) && Boolean(selectedTime);

  const handleContinue = () => {
    if (!canProceed) return;
    setCheckoutContext({
      mode: 'booking',
      title: `Booking ${service}`,
      items: [
        `DP Booking: ${service} (${selectedDate}, ${selectedTime})`,
        ...(bookingSettings.locationNote ? [`Lokasi: ${bookingSettings.locationNote}`] : []),
        ...(notes.trim() ? [`Catatan: ${notes.trim()}`] : []),
      ],
      total: dpAmount,
    });
    navigate('checkout');
  };

  return (
    <div className="w-full min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Floating Header (Mobile) */}
      <header className="sticky md:static top-2.5 md:top-0 z-40 mx-3 md:mx-0 mt-2.5 md:mt-0 rounded-2xl md:rounded-none bg-light-surface/90 md:bg-transparent backdrop-blur-md border border-light-outline-variant/60 md:border-0 md:border-b md:border-light-outline-variant/40 shadow-lg md:shadow-none">
        <div className="max-w-5xl mx-auto px-3 md:px-6 py-2.5 md:pt-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => goBack('detail')}
              aria-label="Kembali ke Detail Produk"
              className="w-9 h-9 rounded-full bg-light-surface-container-high flex items-center justify-center text-light-on-surface hover:bg-light-primary-container hover:text-light-on-primary-container transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <p className="font-body text-label-sm text-light-primary">Reservasi &amp; Pre-Order</p>
              <h1 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface truncate">
                Halaman Booking
              </h1>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full font-body text-label-sm shrink-0 ${
              isSelectedServiceEnabled
                ? 'bg-champagne-cream text-on-champagne-cream'
                : 'bg-light-error-container text-light-on-error-container'
            }`}
          >
            {isSelectedServiceEnabled ? 'Jadwal Dibuka' : 'Ditutup Admin'}
          </span>
        </div>
      </header>

      {/* Booking Form */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-52 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
        <div className="md:col-span-6 flex flex-col gap-4">
          {/* Booking Service Type */}
          <section className="flex flex-col gap-2">
            <h2 className="font-body text-title-md text-light-on-surface">Pilih Layanan Booking</h2>
            <div
              className={`grid gap-2 ${
                visibleServices.length === 1
                  ? 'grid-cols-1'
                  : visibleServices.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
              }`}
            >
              {visibleServices.map((svc) => {
                const isAct = svc === service;
                const enabled = serviceEnabledMap[svc];
                return (
                  <button
                    key={svc}
                    type="button"
                    onClick={() => setService(svc)}
                    className={`py-2 px-2 rounded-lg font-body text-label-sm text-center transition-colors flex flex-col items-center gap-0.5 ${
                      isAct
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                    }`}
                  >
                    <span>{svc}</span>
                    {!enabled && (
                      <span
                        className={`text-[10px] ${
                          isAct ? 'text-light-on-primary/85' : 'text-light-error'
                        }`}
                      >
                        Ditutup
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Preview Card */}
          <section className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex items-center gap-3">
            <AtelierImage
              src={info.img}
              alt="Preview Layanan"
              className="w-16 h-16 rounded-md object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-body text-title-md text-light-on-surface">{info.title}</p>
              <p className="font-body text-body-md text-light-on-surface-variant">{info.desc}</p>
              {bookingSettings.locationNote && (
                <p className="font-body text-[11px] text-light-primary mt-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    location_on
                  </span>
                  <span className="truncate">{bookingSettings.locationNote}</span>
                </p>
              )}
            </div>
          </section>

          {!isSelectedServiceEnabled && (
            <div className="rounded-lg bg-light-error-container/70 border border-light-error/40 p-3.5 flex items-start gap-2.5 text-light-on-error-container">
              <span className="material-symbols-outlined text-[19px] shrink-0 mt-0.5" aria-hidden="true">
                event_busy
              </span>
              <div className="min-w-0">
                <p className="font-body text-label-lg font-semibold">
                  Booking {service} Sedang Dinonaktifkan
                </p>
                <p className="font-body text-label-sm mt-0.5 leading-relaxed">
                  {service === 'Private Fitting'
                    ? bookingSettings.closedMessage
                    : `Layanan ${service} sedang ditutup sementara oleh Admin. Silakan pilih layanan lain atau cek kembali nanti.`}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-6 flex flex-col gap-4">
          {/* Date Picker */}
          <section className="flex flex-col gap-2">
            <h2 className="font-body text-title-md text-light-on-surface">Pilih Tanggal</h2>
            {enabledDates.length === 0 ? (
              <p className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 font-body text-label-sm text-light-on-surface-variant">
                Belum ada tanggal fitting aktif yang dibuka oleh Admin.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {enabledDates.map((d) => {
                  const isAct = d.date === selectedDate;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={!isSelectedServiceEnabled}
                      onClick={() => setSelectedDate(d.date)}
                      className={`p-2 rounded-lg flex flex-col items-center gap-0.5 transition-colors disabled:opacity-50 ${
                        isAct
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      <span
                        className={`font-body text-label-sm ${
                          isAct ? 'text-light-on-primary' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {d.day}
                      </span>
                      <span className="font-body text-title-md tabular-nums">{d.date}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Time Slots */}
          <section className="flex flex-col gap-2">
            <h2 className="font-body text-title-md text-light-on-surface">Pilih Jam Sesi</h2>
            {availableTimes.length === 0 ? (
              <p className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3 font-body text-label-sm text-light-on-surface-variant">
                Belum ada slot jam sesi yang dibuka oleh Admin.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {availableTimes.map((time) => {
                  const isAct = time === selectedTime;
                  return (
                    <button
                      key={time}
                      type="button"
                      disabled={!isSelectedServiceEnabled}
                      onClick={() => setSelectedTime(time)}
                      className={`py-2 px-2 rounded-full font-body text-label-lg tabular-nums transition-colors disabled:opacity-50 ${
                        isAct
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                      }`}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Notes */}
          <section className="flex flex-col gap-1.5">
            <label htmlFor="booking-notes" className="font-body text-title-md text-light-on-surface">
              Catatan Tambahan
            </label>
            <textarea
              id="booking-notes"
              rows={3}
              disabled={!isSelectedServiceEnabled}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Ingin mencoba topi floral lavender & gaun midi ukuran M..."
              className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:opacity-50"
            />
          </section>

          {/* Desktop Summary & CTA */}
          <div className="hidden md:flex items-center justify-between gap-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-4">
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Uang Muka Booking
              </p>
              <p className="font-body text-headline-md text-light-primary tabular-nums">
                {formatRp(dpAmount)}
              </p>
            </div>
            <button
              type="button"
              disabled={!canProceed}
              onClick={handleContinue}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>{isSelectedServiceEnabled ? 'Lanjut Data Pemesan' : 'Booking Ditutup'}</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Mobile Floating Bottom Nav Above Booking Footer */}
      <MobileFloatingFooterDock
        activeScreen="booking"
        variant="pemesan"
        footerClassName="px-4 py-2.5 flex items-center justify-between gap-3"
      >
        <div>
          <p className="font-body text-label-sm text-light-on-surface-variant">
            Uang Muka Booking
          </p>
          <p className="font-body text-headline-md text-light-primary tabular-nums">
            {formatRp(dpAmount)}
          </p>
        </div>
        <button
          type="button"
          disabled={!canProceed}
          onClick={handleContinue}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span>{isSelectedServiceEnabled ? 'Lanjut Data Pemesan' : 'Ditutup'}</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </MobileFloatingFooterDock>
    </div>
  );
}
