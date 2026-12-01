import React, { useState } from 'react';
import { AtelierImage } from '../components/AtelierImage';
import { MobileFloatingFooterDock } from '../components/MobileFloatingFooterDock';
import { useAtelier } from '../context/AtelierContext';
import { IMAGES } from '../data/initialData';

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

const DATES = [
  { day: 'Sen', date: '01 Des' },
  { day: 'Sel', date: '02 Des' },
  { day: 'Rab', date: '03 Des' },
  { day: 'Kam', date: '04 Des' },
];

const TIMES = ['10:00 WIB', '13:30 WIB', '16:00 WIB'];

export function HalamanBookingScreen() {
  const { goBack, navigate, setCheckoutContext } = useAtelier();
  const [service, setService] = useState<ServiceType>('Private Fitting');
  const [selectedDate, setSelectedDate] = useState('01 Des');
  const [selectedTime, setSelectedTime] = useState('10:00 WIB');
  const [notes, setNotes] = useState('');

  const info = SVC_INFO[service];

  const handleContinue = () => {
    setCheckoutContext({
      mode: 'booking',
      title: `Booking ${service}`,
      items: [
        `DP Booking: ${service} (${selectedDate}, ${selectedTime})`,
        ...(notes.trim() ? [`Catatan: ${notes.trim()}`] : []),
      ],
      total: 150000,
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

          <span className="px-2.5 py-1 rounded-full bg-champagne-cream text-on-champagne-cream font-body text-label-sm shrink-0">
            DP 30%
          </span>
        </div>
      </header>

      {/* Booking Form */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 pt-3 md:pt-6 pb-36 md:pb-12 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
        <div className="md:col-span-6 flex flex-col gap-4">
        {/* Booking Service Type */}
        <section className="flex flex-col gap-2">
          <h2 className="font-body text-title-md text-light-on-surface">Pilih Layanan Booking</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(SVC_INFO) as ServiceType[]).map((svc) => {
              const isAct = svc === service;
              return (
                <button
                  key={svc}
                  type="button"
                  onClick={() => setService(svc)}
                  className={`py-2 px-2 rounded-lg font-body text-label-sm text-center transition-colors ${
                    isAct
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant'
                  }`}
                >
                  {svc}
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
          </div>
        </section>
        </div>

        <div className="md:col-span-6 flex flex-col gap-4">
        {/* Date Picker */}
        <section className="flex flex-col gap-2">
          <h2 className="font-body text-title-md text-light-on-surface">Pilih Tanggal</h2>
          <div className="grid grid-cols-4 gap-2">
            {DATES.map((d) => {
              const isAct = d.date === selectedDate;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  className={`p-2 rounded-lg flex flex-col items-center gap-0.5 transition-colors ${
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
        </section>

        {/* Time Slots */}
        <section className="flex flex-col gap-2">
          <h2 className="font-body text-title-md text-light-on-surface">Pilih Jam Sesi</h2>
          <div className="grid grid-cols-3 gap-2">
            {TIMES.map((time) => {
              const isAct = time === selectedTime;
              return (
                <button
                  key={time}
                  type="button"
                  onClick={() => setSelectedTime(time)}
                  className={`py-2 rounded-full font-body text-label-lg tabular-nums transition-colors ${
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
        </section>

        {/* Notes */}
        <section className="flex flex-col gap-1.5">
          <label htmlFor="booking-notes" className="font-body text-title-md text-light-on-surface">
            Catatan Tambahan
          </label>
          <textarea
            id="booking-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Ingin mencoba topi floral lavender & gaun midi ukuran M..."
            className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
          />
        </section>

        {/* Desktop Summary & CTA */}
        <div className="hidden md:flex items-center justify-between gap-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-4">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Uang Muka Booking
            </p>
            <p className="font-body text-headline-md text-light-primary tabular-nums">Rp 150.000</p>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change"
          >
            <span>Lanjut Data Pemesan</span>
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
          <p className="font-body text-headline-md text-light-primary tabular-nums">Rp 150.000</p>
        </div>
        <button
          type="button"
          onClick={handleContinue}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-lg shadow-md hover:bg-light-primary-container transition-colors duration-state-change"
        >
          <span>Lanjut Data Pemesan</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </MobileFloatingFooterDock>
    </div>
  );
}
