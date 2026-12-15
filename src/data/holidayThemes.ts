import {
  CalendarEventItem,
  HolidayAnimationSettings,
  HolidayAnimationThemeId,
  IndonesianHolidayEntry,
} from '../types/atelier';
import { doesEventCoverDate, getHolidaysForMonth, getWibTodayKey } from './indonesianHolidays';
import { IMAGES, INITIAL_HOLIDAY_ANIMATION_SETTINGS } from './initialData';

export interface HolidayAnimationThemeSpec {
  id: HolidayAnimationThemeId;
  label: string;
  webappThemeName: string;
  fashionStyleName: string;
  fashionStyleSummary: string;
  shortDesc: string;
  motifLabel: string;
  backgroundLabel: string;
  backgroundWashCss: string;
  defaultGreeting: string;
  exampleHolidays: string;
  accentColor: string;
  secondaryColor: string;
  badgeBg: string;
  badgeText: string;
  bannerIcon: string;
  webappSwatches: [string, string, string, string];
  heroMobile: string;
  heroDesktop: string;
  heroMobileObjClass: string;
  heroDesktopObjClass: string;
  cakeTitle: string;
  cakeStyleDesc: string;
  cakeImg: string;
  ponyTitle: string;
  ponyStyleDesc: string;
  ponyImg: string;
}

export const HOLIDAY_ANIMATION_THEME_IDS: HolidayAnimationThemeId[] = [
  'new-year',
  'imlek',
  'islamic-lantern',
  'nyepi',
  'idul-fitri',
  'paskah',
  'waisak',
  'kemerdekaan',
  'natal',
  'kasih-sayang',
  'wanita-kartini-ibu',
  'batik-bumi',
];

export const HOLIDAY_ANIMATION_THEMES: Record<HolidayAnimationThemeId, HolidayAnimationThemeSpec> = {
  'new-year': {
    id: 'new-year',
    label: 'Tahun Baru & Pergantian Tahun',
    webappThemeName: 'Champagne Midnight',
    fashionStyleName: 'Evening Haute Couture Gala · Ivory Tweed & Mutiara',
    fashionStyleSummary:
      'Gaya pesta malam mewah berbalut gaun blazer tweed gading, aksesori mutiara klasik, dan siluet salon malam tahun baru.',
    shortDesc: 'Pijar kembang api champagne gold & bintang berkilau penuh sukacita.',
    motifLabel: 'Kembang Api & Bintang Emas',
    backgroundLabel: 'Langit Malam Champagne & Kilau Pesta',
    backgroundWashCss:
      'radial-gradient(circle at 22% 18%, rgba(233, 185, 73, 0.28), transparent 46%), radial-gradient(circle at 82% 24%, rgba(255, 132, 174, 0.2), transparent 44%), linear-gradient(150deg, rgba(20, 14, 10, 0.42) 0%, rgba(36, 24, 14, 0.16) 55%, rgba(20, 14, 10, 0.45) 100%)',
    defaultGreeting: 'Selamat Tahun Baru · Sambut Lembaran Penuh Keanggunan',
    exampleHolidays: 'Tahun Baru Masehi, Malam Pergantian Tahun',
    accentColor: '#E9B949',
    secondaryColor: '#FFF3C4',
    badgeBg: 'rgba(32, 22, 12, 0.88)',
    badgeText: '#F5DFBB',
    bannerIcon: 'celebration',
    webappSwatches: ['#FCF9F2', '#694D18', '#211916', '#F5DEA8'],
    heroMobile: IMAGES.heroParisCoutureMobile,
    heroDesktop: IMAGES.heroParisCoutureDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_20%] lg:object-center',
    cakeTitle: 'Midnight Champagne Gala Cake',
    cakeStyleDesc: 'Tier cake ivory tweed berhias makaron champagne & pita mutiara pesta malam.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Gala New Year Tiara',
    ponyStyleDesc: 'Figur pony berhias tiara champagne & tas mini gala pergantian tahun.',
    ponyImg: IMAGES.pony,
  },
  imlek: {
    id: 'imlek',
    label: 'Tahun Baru Cina (Imlek)',
    webappThemeName: 'Imperial Crimson & Gold',
    fashionStyleName: 'Modern Oriental Silk Cheongsam · Crimson & Ivory Cape',
    fashionStyleSummary:
      'Busana qipao brokat sutra merah bermotif bunga emas dipadukan capelet putih gading dan anting mutiara di bawah pendar lampion.',
    shortDesc: 'Lampion merah-emas berayun lembut & kelopak bunga mei-hua melayang.',
    motifLabel: 'Lampion Merah & Bunga Mei-Hua',
    backgroundLabel: 'Sutra Crimson Imperial & Cahaya Lampion Emas',
    backgroundWashCss:
      'radial-gradient(circle at 18% 16%, rgba(214, 40, 40, 0.34), transparent 48%), radial-gradient(circle at 86% 22%, rgba(244, 196, 78, 0.24), transparent 44%), linear-gradient(160deg, rgba(96, 12, 22, 0.42) 0%, rgba(120, 18, 28, 0.14) 52%, rgba(84, 10, 18, 0.46) 100%)',
    defaultGreeting: 'Gong Xi Fa Cai · Selamat Tahun Baru Imlek',
    exampleHolidays: 'Tahun Baru Imlek, Tahun Baru Cina & Cuti Bersama Imlek',
    accentColor: '#D62828',
    secondaryColor: '#F4C44E',
    badgeBg: 'rgba(110, 14, 24, 0.90)',
    badgeText: '#FFE7B3',
    bannerIcon: 'festival',
    webappSwatches: ['#FDF8F6', '#B01D24', '#5D1016', '#F8DFAA'],
    heroMobile: IMAGES.heroHolidayImlek,
    heroDesktop: IMAGES.heroHolidayImlek,
    heroMobileObjClass: 'w-full h-full object-cover object-[64%_14%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[64%_16%]',
    cakeTitle: 'Crimson Imperial Mei-Hua Cake',
    cakeStyleDesc: 'Kue beludru merah berdaun emas 24k & pita qipao Imlek penuh keberuntungan.',
    cakeImg: IMAGES.cakeFestiveCrimson,
    ponyTitle: 'Pony Qipao Crimson Gold',
    ponyStyleDesc: 'Figur pony berjubah merah-emas brokat oriental & mahkota mutiara Imlek.',
    ponyImg: IMAGES.ponyFestiveCape,
  },
  'islamic-lantern': {
    id: 'islamic-lantern',
    label: 'Peringatan Hari Besar Islam',
    webappThemeName: 'Fanoos Zamrud Malam',
    fashionStyleName: 'Modest Silk Couture · Grand Salon Hijab',
    fashionStyleSummary:
      'Busana muslimah sutra champagne bernuansa anggun berpadu hijab satin halus di dalam salon marmer bercahaya lembut.',
    shortDesc: 'Cahaya lentera fanoos keemasan, bulan sabit & bintang geometris yang syahdu.',
    motifLabel: 'Lentera Fanoos & Bulan Sabit',
    backgroundLabel: 'Langit Zamrud Malam & Lengkungan Fanoos Emas',
    backgroundWashCss:
      'radial-gradient(circle at 80% 18%, rgba(212, 160, 62, 0.28), transparent 45%), radial-gradient(circle at 16% 78%, rgba(30, 91, 69, 0.32), transparent 48%), linear-gradient(160deg, rgba(16, 48, 36, 0.42) 0%, rgba(20, 56, 42, 0.14) 55%, rgba(14, 42, 32, 0.46) 100%)',
    defaultGreeting: 'Memperingati Hari Besar Islam Penuh Berkah',
    exampleHolidays: 'Isra Mikraj, Tahun Baru Islam, Maulid Nabi SAW',
    accentColor: '#D4A03E',
    secondaryColor: '#1E5B45',
    badgeBg: 'rgba(20, 58, 44, 0.90)',
    badgeText: '#F8E3B4',
    bannerIcon: 'nights_stay',
    webappSwatches: ['#F7FAF8', '#18574A', '#14362D', '#F3DFB4'],
    heroMobile: IMAGES.heroHijabLuxuryMobile,
    heroDesktop: IMAGES.heroHijabLuxuryDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_22%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[74%_25%] lg:object-center',
    cakeTitle: 'Fanoos Zamrud Filigree Cake',
    cakeStyleDesc: 'Kue gading ukiran arsitektur lengkung fanoos emas & selendang zamrud.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Fanoos Silk Hijab Style',
    ponyStyleDesc: 'Figur pony bermantel sulaman zamrud-emas & kekang mutiara fanoos.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  nyepi: {
    id: 'nyepi',
    label: 'Hari Suci Nyepi',
    webappThemeName: 'Twilight Indigo Hening',
    fashionStyleName: 'Serene Bali Lace Kebaya · Songket Emas Senja',
    fashionStyleSummary:
      'Kebaya brokat renda gading dipadukan kain songket tenun emas antik dan sanggul bunga kamboja Bali yang tenang dan syahdu.',
    shortDesc: 'Kunang-kunang keemasan lembut & kerlip bintang tenang bernuansa hening.',
    motifLabel: 'Kunang-Kunang Senja & Bintang Teduh',
    backgroundLabel: 'Senja Indigo Hening & Cahaya Mandala Teduh',
    backgroundWashCss:
      'radial-gradient(circle at 50% 35%, rgba(229, 185, 92, 0.22), transparent 52%), radial-gradient(circle at 18% 20%, rgba(124, 145, 194, 0.26), transparent 46%), linear-gradient(170deg, rgba(22, 26, 42, 0.48) 0%, rgba(30, 36, 56, 0.2) 55%, rgba(18, 22, 36, 0.5) 100%)',
    defaultGreeting: 'Selamat Hari Suci Nyepi · Rahajeng Rahina Nyepi',
    exampleHolidays: 'Hari Suci Nyepi & Cuti Bersama Nyepi',
    accentColor: '#E5B95C',
    secondaryColor: '#A7B8D9',
    badgeBg: 'rgba(24, 29, 44, 0.90)',
    badgeText: '#F4DFB0',
    bannerIcon: 'auto_awesome',
    webappSwatches: ['#F7F8FC', '#2E3B63', '#1B2136', '#EAE3CF'],
    heroMobile: IMAGES.heroHolidayNyepi,
    heroDesktop: IMAGES.heroHolidayNyepi,
    heroMobileObjClass: 'w-full h-full object-cover object-[61%_15%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[62%_16%]',
    cakeTitle: 'Senja Songket & Teratai Cake',
    cakeStyleDesc: 'Kue gading ukiran mandala emas lembut berhias bunga kamboja tenang Nyepi.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Kebaya Bali Hening',
    ponyStyleDesc: 'Figur pony bersadle songket emas lembut & ornamen teratai senja Nyepi.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  'idul-fitri': {
    id: 'idul-fitri',
    label: 'Lebaran (Idul Fitri & Idul Adha)',
    webappThemeName: 'Fitri Emerald & Ketupat Gold',
    fashionStyleName: 'Modest Kaftan Sulam Zamrud · Hijab Satin & Clutch Mutiara',
    fashionStyleSummary:
      'Kaftan sutra gading bersulam benang hijau zamrud dan emas dipadukan hijab satin champagne serta tas clutch mutiara elegan.',
    shortDesc: 'Ornamen ketupat zamrud-emas, bulan sabit & taburan cahaya Fitri hangat.',
    motifLabel: 'Ketupat Emas & Cahaya Fitri',
    backgroundLabel: 'Nuansa Zamrud Fitri & Anyaman Ketupat Emas',
    backgroundWashCss:
      'radial-gradient(circle at 16% 18%, rgba(27, 107, 72, 0.34), transparent 48%), radial-gradient(circle at 84% 20%, rgba(229, 188, 91, 0.28), transparent 44%), linear-gradient(155deg, rgba(16, 58, 39, 0.42) 0%, rgba(24, 78, 52, 0.14) 52%, rgba(14, 52, 35, 0.45) 100%)',
    defaultGreeting: 'Selamat Hari Raya Idul Fitri · Mohon Maaf Lahir & Batin',
    exampleHolidays: 'Lebaran, Idul Fitri, Cuti Bersama Idul Fitri, Idul Adha',
    accentColor: '#1B6B48',
    secondaryColor: '#E5BC5B',
    badgeBg: 'rgba(18, 66, 45, 0.92)',
    badgeText: '#F8E7B9',
    bannerIcon: 'mosque',
    webappSwatches: ['#F7FBF8', '#146342', '#113828', '#F3E0B4'],
    heroMobile: IMAGES.heroHolidayLebaran,
    heroDesktop: IMAGES.heroHolidayLebaran,
    heroMobileObjClass: 'w-full h-full object-cover object-[65%_14%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[65%_16%]',
    cakeTitle: 'Ketupat Zamrud Couture Cake',
    cakeStyleDesc: 'Tier cake gading berselendang sutra zamrud & motif sulam emas Lebaran.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Kaftan Zamrud Fitri',
    ponyStyleDesc: 'Figur pony berbusana kain zamrud sulam emas senada kaftan Idul Fitri.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  paskah: {
    id: 'paskah',
    label: 'Paskah & Wafat/Kenaikan Yesus Kristus',
    webappThemeName: 'Easter Lily & Ivory',
    fashionStyleName: 'Linen & Silk Resort Grace · Ivory Morning Chic',
    fashionStyleSummary:
      'Gaun sutra putih gading bermandikan cahaya pagi damai yang anggun, bersih, dan penuh kelembutan hari suci Paskah.',
    shortDesc: 'Kelopak lili putih suci & pijar cahaya lembut penuh kedamaian.',
    motifLabel: 'Kelopak Lili Putih & Cahaya Damai',
    backgroundLabel: 'Cahaya Fajar Damai & Siluet Lili Putih',
    backgroundWashCss:
      'radial-gradient(circle at 78% 18%, rgba(233, 211, 157, 0.30), transparent 48%), radial-gradient(circle at 20% 80%, rgba(255, 255, 255, 0.18), transparent 44%), linear-gradient(155deg, rgba(48, 36, 56, 0.36) 0%, rgba(62, 48, 72, 0.12) 55%, rgba(42, 30, 48, 0.4) 100%)',
    defaultGreeting: 'Damai & Berkah Hari Suci Paskah',
    exampleHolidays: 'Wafat Yesus Kristus, Paskah, Kenaikan Yesus Kristus',
    accentColor: '#E9D39D',
    secondaryColor: '#FFFFFF',
    badgeBg: 'rgba(54, 42, 62, 0.90)',
    badgeText: '#FFF4DA',
    bannerIcon: 'spa',
    webappSwatches: ['#FBF9FC', '#5E456B', '#31243B', '#EFE2C4'],
    heroMobile: IMAGES.heroResortGoldMobile,
    heroDesktop: IMAGES.heroResortGoldDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_18%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[68%_18%] lg:object-center',
    cakeTitle: 'Easter Lily Pearl Cake',
    cakeStyleDesc: 'Kue putih gading dengan pita lavender lembut & bunga gula fajar Paskah.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Pastel Lily Grace',
    ponyStyleDesc: 'Figur pony berhias pita gading mutiara & tas klasik perayaan Paskah.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  waisak: {
    id: 'waisak',
    label: 'Hari Raya Waisak',
    webappThemeName: 'Pelita Waisak & Teratai',
    fashionStyleName: 'Saffron Lotus Silk Wrap · Evening Terrace Gown',
    fashionStyleSummary:
      'Gaun lilit sutra berwarna amber kunyit dengan selendang tenun emas dan perhiasan teratai di bawah cahaya lampion Waisak.',
    shortDesc: 'Lampion pelita Waisak melayang naik bersama kelopak teratai lembut.',
    motifLabel: 'Pelita Langit & Teratai Waisak',
    backgroundLabel: 'Cahaya Pelita Amber & Teratai Waisak',
    backgroundWashCss:
      'radial-gradient(circle at 50% 82%, rgba(229, 154, 70, 0.32), transparent 52%), radial-gradient(circle at 22% 20%, rgba(247, 183, 200, 0.22), transparent 45%), linear-gradient(160deg, rgba(58, 26, 40, 0.4) 0%, rgba(72, 34, 48, 0.14) 52%, rgba(52, 22, 34, 0.44) 100%)',
    defaultGreeting: 'Selamat Hari Raya Waisak · Damai untuk Semua Makhluk',
    exampleHolidays: 'Hari Raya Waisak & Cuti Bersama Waisak',
    accentColor: '#E59A46',
    secondaryColor: '#F7B7C8',
    badgeBg: 'rgba(69, 32, 48, 0.90)',
    badgeText: '#FFE5C4',
    bannerIcon: 'flare',
    webappSwatches: ['#FCF8F4', '#9E5114', '#3B1F2D', '#F7DEBC'],
    heroMobile: IMAGES.heroHolidayWaisak,
    heroDesktop: IMAGES.heroHolidayWaisak,
    heroMobileObjClass: 'w-full h-full object-cover object-[63%_14%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[62%_16%]',
    cakeTitle: 'Teratai Emas Waisak Cake',
    cakeStyleDesc: 'Kue gading bertabur kelopak bunga teratai suci & aksen emas pelita Waisak.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Teratai Pelita Waisak',
    ponyStyleDesc: 'Figur pony bersulam bunga teratai emas & tali kekang mutiara Waisak.',
    ponyImg: IMAGES.ponyModestSilk,
  },
  kemerdekaan: {
    id: 'kemerdekaan',
    label: 'Kemerdekaan RI & Hari Nasional',
    webappThemeName: 'Merah Putih Nusantara',
    fashionStyleName: 'Contemporary Kebaya-Blazer · Merah Putih Executive Chic',
    fashionStyleSummary:
      'Blazer kebaya merah merdeka bersulam emas berpadu rok plisket sutra putih gading yang tegas, modern, dan membanggakan.',
    shortDesc: 'Pita satin Merah Putih berkibar anggun berpadu kilau bintang perjuangan.',
    motifLabel: 'Pita Merah Putih & Bintang Garuda',
    backgroundLabel: 'Satin Merah Putih & Semangat Kemerdekaan RI',
    backgroundWashCss:
      'radial-gradient(circle at 14% 14%, rgba(206, 17, 38, 0.34), transparent 48%), radial-gradient(circle at 86% 14%, rgba(255, 255, 255, 0.22), transparent 44%), linear-gradient(155deg, rgba(118, 14, 26, 0.4) 0%, rgba(92, 16, 28, 0.12) 55%, rgba(102, 12, 22, 0.44) 100%)',
    defaultGreeting: 'Dirgahayu Republik Indonesia · Merdeka!',
    exampleHolidays: 'Hari Kemerdekaan RI (17 Agustus), Lahir Pancasila, Sumpah Pemuda, Hari Pahlawan',
    accentColor: '#CE1126',
    secondaryColor: '#FFFFFF',
    badgeBg: 'rgba(132, 17, 30, 0.92)',
    badgeText: '#FFF7F7',
    bannerIcon: 'flag',
    webappSwatches: ['#FCF8F8', '#B81427', '#640E1A', '#F7E3C6'],
    heroMobile: IMAGES.heroHolidayKemerdekaan,
    heroDesktop: IMAGES.heroHolidayKemerdekaan,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_12%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[50%_14%]',
    cakeTitle: 'Merah Putih Garuda Cake',
    cakeStyleDesc: 'Tier cake beludru merah merdeka dengan pita emas & kilau kemerdekaan RI.',
    cakeImg: IMAGES.cakeFestiveCrimson,
    ponyTitle: 'Pony Blazer Merah Merdeka',
    ponyStyleDesc: 'Figur pony berjubah merah-emas bersulam bros kebanggaan Kemerdekaan RI.',
    ponyImg: IMAGES.ponyFestiveCape,
  },
  natal: {
    id: 'natal',
    label: 'Hari Raya Natal',
    webappThemeName: 'Festive Pine & Holly Natal',
    fashionStyleName: 'Emerald Velvet Coat-Dress · Champagne Brooch Couture',
    fashionStyleSummary:
      'Gaun blazer beludru hijau zamrud berhias bros emas champagne dan anting mutiara di ruang butik hangat bernuansa Natal klasik.',
    shortDesc: 'Kepingan salju kristal, bintang Natal champagne gold & kilau hangat.',
    motifLabel: 'Salju Kristal & Bintang Natal Emas',
    backgroundLabel: 'Musim Salju Pinus Zamrud & Emas Natal',
    backgroundWashCss:
      'radial-gradient(circle at 20% 18%, rgba(197, 41, 62, 0.26), transparent 44%), radial-gradient(circle at 82% 20%, rgba(29, 94, 67, 0.34), transparent 46%), linear-gradient(160deg, rgba(20, 46, 36, 0.42) 0%, rgba(26, 54, 42, 0.14) 54%, rgba(18, 40, 32, 0.45) 100%)',
    defaultGreeting: 'Selamat Hari Raya Natal · Damai & Sukacita',
    exampleHolidays: 'Hari Raya Natal & Cuti Bersama Natal',
    accentColor: '#C5293E',
    secondaryColor: '#E9C46A',
    badgeBg: 'rgba(26, 54, 42, 0.92)',
    badgeText: '#F9E7C0',
    bannerIcon: 'ac_unit',
    webappSwatches: ['#F9FBF9', '#1B5E42', '#17382A', '#F4DEC0'],
    heroMobile: IMAGES.heroHolidayNatal,
    heroDesktop: IMAGES.heroHolidayNatal,
    heroMobileObjClass: 'w-full h-full object-cover object-[64%_14%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[62%_16%]',
    cakeTitle: 'Holly Crimson & Pine Yule Cake',
    cakeStyleDesc: 'Kue Natal beludru merah & glasir pinus zamrud berdaun emas dan beri.',
    cakeImg: IMAGES.cakeFestiveCrimson,
    ponyTitle: 'Pony Emerald Velvet Natal',
    ponyStyleDesc: 'Figur pony berjubah beludru pinus-merah & bros emas senada gaun Natal.',
    ponyImg: IMAGES.ponyFestiveCape,
  },
  'kasih-sayang': {
    id: 'kasih-sayang',
    label: 'Hari Kasih Sayang',
    webappThemeName: 'Rose Velvet Romance',
    fashionStyleName: 'Romantic Rose Couture · Blush Atelier Silk',
    fashionStyleSummary:
      'Gaya feminin bernuansa mawar pastel dan gaun sutra atelier untuk merayakan kehangatan Hari Kasih Sayang.',
    shortDesc: 'Hati sutra rose-gold & kelopak mawar merah muda jatuh romantis.',
    motifLabel: 'Kelopak Mawar & Hati Rose Gold',
    backgroundLabel: 'Beludru Rose-Gold & Kilau Romantis',
    backgroundWashCss:
      'radial-gradient(circle at 22% 18%, rgba(214, 69, 118, 0.3), transparent 48%), radial-gradient(circle at 80% 80%, rgba(247, 194, 213, 0.24), transparent 46%), linear-gradient(155deg, rgba(96, 18, 52, 0.38) 0%, rgba(112, 24, 60, 0.14) 55%, rgba(84, 16, 46, 0.42) 100%)',
    defaultGreeting: 'Selamat Hari Kasih Sayang',
    exampleHolidays: 'Hari Kasih Sayang (14 Februari)',
    accentColor: '#D64576',
    secondaryColor: '#F7C2D5',
    badgeBg: 'rgba(112, 23, 60, 0.90)',
    badgeText: '#FFE5EF',
    bannerIcon: 'favorite',
    webappSwatches: ['#FFF7FA', '#B2275A', '#5B1433', '#FAD9E6'],
    heroMobile: IMAGES.hero,
    heroDesktop: IMAGES.heroDesktop,
    heroMobileObjClass: 'w-[110%] h-full max-w-none object-cover object-top',
    heroDesktopObjClass: 'w-full h-full object-cover object-[78%_20%] lg:object-[72%_center]',
    cakeTitle: 'Rose Velvet Romance Cake',
    cakeStyleDesc: 'Kue tingkat blush mawar romantis dengan makaron champagne & pita mutiara.',
    cakeImg: IMAGES.cakePastelCouture,
    ponyTitle: 'Pony Blush Romance Bag',
    ponyStyleDesc: 'Figur pony berbusana tweed rose & tas quilted mini Hari Kasih Sayang.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'wanita-kartini-ibu': {
    id: 'wanita-kartini-ibu',
    label: 'Hari Kartini, Hari Ibu & Perempuan',
    webappThemeName: 'Melati Kebaya Kartini',
    fashionStyleName: 'Kebaya Modern Joglo · Keanggunan Perempuan RI',
    fashionStyleSummary:
      'Wanita Indonesia berkebaya modern di halaman rumah Joglo tradisional bermandikan bunga bougainvillea, simbol emansipasi Kartini & kasih ibu.',
    shortDesc: 'Kelopak bunga melati & mawar lembut merayakan keanggunan perempuan Indonesia.',
    motifLabel: 'Bunga Melati & Mawar Keanggunan',
    backgroundLabel: 'Sutra Melati Mawar & Ukiran Anggun Kartini',
    backgroundWashCss:
      'radial-gradient(circle at 20% 20%, rgba(184, 51, 106, 0.28), transparent 46%), radial-gradient(circle at 82% 24%, rgba(245, 223, 187, 0.26), transparent 46%), linear-gradient(155deg, rgba(84, 16, 48, 0.38) 0%, rgba(102, 22, 60, 0.12) 55%, rgba(76, 14, 44, 0.42) 100%)',
    defaultGreeting: 'Merayakan Keanggunan & Karya Perempuan Indonesia',
    exampleHolidays: 'Hari Kartini, Hari Ibu Nasional, Hari Perempuan Internasional',
    accentColor: '#B8336A',
    secondaryColor: '#F5DFBB',
    badgeBg: 'rgba(90, 17, 52, 0.90)',
    badgeText: '#FDE8EF',
    bannerIcon: 'local_florist',
    webappSwatches: ['#FDF7F9', '#9E2459', '#4E1330', '#F5DFBB'],
    heroMobile: IMAGES.heroKebayaJogloMobile,
    heroDesktop: IMAGES.heroKebayaJogloDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_20%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_25%] lg:object-center',
    cakeTitle: 'Melati Kartini Couture Cake',
    cakeStyleDesc: 'Kue blush rose-champagne berhias pita mutiara merayakan keanggunan Kartini.',
    cakeImg: IMAGES.cake,
    ponyTitle: 'Pony Melati Kebaya Anggun',
    ponyStyleDesc: 'Figur pony berhias pita tweed rose & aksesori kebaya modern Kartini.',
    ponyImg: IMAGES.ponyChicAtelier,
  },
  'batik-bumi': {
    id: 'batik-bumi',
    label: 'Hari Batik & Peringatan Nusantara',
    webappThemeName: 'Sogan Kawung Nusantara',
    fashionStyleName: 'Velvet Kebaya & Songket Wastra · Warisan Nusantara',
    fashionStyleSummary:
      'Kebaya beludru sulaman benang emas berpadu kain tenun wastra tradisional, memuliakan Hari Batik Nasional dan peringatan nusantara.',
    shortDesc: 'Ornamen kembang kawung emas & dedaunan nusantara bergerak halus penuh apresiasi.',
    motifLabel: 'Kembang Kawung Emas & Daun Nusantara',
    backgroundLabel: 'Motif Sogan Batik Emas & Warisan Nusantara',
    backgroundWashCss:
      'radial-gradient(circle at 22% 18%, rgba(156, 98, 38, 0.32), transparent 48%), radial-gradient(circle at 80% 78%, rgba(240, 213, 156, 0.24), transparent 46%), linear-gradient(155deg, rgba(58, 34, 14, 0.4) 0%, rgba(74, 44, 18, 0.14) 55%, rgba(52, 30, 12, 0.44) 100%)',
    defaultGreeting: 'Merayakan Warisan Budaya & Hari Peringatan Nasional',
    exampleHolidays: 'Hari Batik Nasional, Hari Bumi, Hari Guru, Pendidikan, Buruh, Pelanggan, Anak',
    accentColor: '#9C6226',
    secondaryColor: '#F0D59C',
    badgeBg: 'rgba(66, 39, 17, 0.90)',
    badgeText: '#FAEBCC',
    bannerIcon: 'eco',
    webappSwatches: ['#FBF8F3', '#7D4A1D', '#3B2512', '#F1D8A8'],
    heroMobile: IMAGES.heroHolidayVelvetKebaya,
    heroDesktop: IMAGES.heroKebayaJogloDesktop,
    heroMobileObjClass: 'w-full h-full object-cover object-[50%_15%]',
    heroDesktopObjClass: 'w-full h-full object-cover object-[72%_25%] lg:object-center',
    cakeTitle: 'Sogan Kawung Batik Cake',
    cakeStyleDesc: 'Patisserie marmer ukiran emas tradisional selaras wastra Batik Nusantara.',
    cakeImg: IMAGES.cakeModestEmerald,
    ponyTitle: 'Pony Wastra Sogan Nusantara',
    ponyStyleDesc: 'Figur pony berbalut selendang bordir emas & kekang mutiara Hari Batik.',
    ponyImg: IMAGES.ponyFestiveCape,
  },
};

export function normalizeHolidayAnimationSettings(
  raw?: Partial<HolidayAnimationSettings> | null
): HolidayAnimationSettings {
  const mode =
    raw?.mode === 'auto' || raw?.mode === 'manual' || raw?.mode === 'off'
      ? raw.mode
      : INITIAL_HOLIDAY_ANIMATION_SETTINGS.mode;
  const manualThemeId =
    typeof raw?.manualThemeId === 'string' && raw.manualThemeId in HOLIDAY_ANIMATION_THEMES
      ? (raw.manualThemeId as HolidayAnimationThemeId)
      : INITIAL_HOLIDAY_ANIMATION_SETTINGS.manualThemeId;
  const intensity =
    raw?.intensity === 'halus' || raw?.intensity === 'meriah'
      ? raw.intensity
      : INITIAL_HOLIDAY_ANIMATION_SETTINGS.intensity;
  return {
    enabled:
      typeof raw?.enabled === 'boolean' ? raw.enabled : INITIAL_HOLIDAY_ANIMATION_SETTINGS.enabled,
    mode,
    manualThemeId,
    includeObservances:
      typeof raw?.includeObservances === 'boolean'
        ? raw.includeObservances
        : INITIAL_HOLIDAY_ANIMATION_SETTINGS.includeObservances,
    showGreetingBanner:
      typeof raw?.showGreetingBanner === 'boolean'
        ? raw.showGreetingBanner
        : INITIAL_HOLIDAY_ANIMATION_SETTINGS.showGreetingBanner,
    syncBackground:
      typeof raw?.syncBackground === 'boolean'
        ? raw.syncBackground
        : INITIAL_HOLIDAY_ANIMATION_SETTINGS.syncBackground,
    syncWebappTheme:
      typeof raw?.syncWebappTheme === 'boolean'
        ? raw.syncWebappTheme
        : INITIAL_HOLIDAY_ANIMATION_SETTINGS.syncWebappTheme,
    intensity,
  };
}

export function resolveHolidayThemeId(holidayName: string): HolidayAnimationThemeId {
  const lower = holidayName.toLowerCase();
  if (
    lower.includes('imlek') ||
    lower.includes('tahun baru cina') ||
    lower.includes('kongzili') ||
    lower.includes('gong xi')
  ) {
    return 'imlek';
  }
  if (lower.includes('nyepi')) return 'nyepi';
  if (
    lower.includes('idul fitri') ||
    lower.includes('idul adha') ||
    lower.includes('lebaran') ||
    lower.includes('hari raya idul')
  ) {
    return 'idul-fitri';
  }
  if (
    lower.includes('isra mikraj') ||
    lower.includes('maulid nabi') ||
    lower.includes('tahun baru islam')
  ) {
    return 'islamic-lantern';
  }
  if (
    lower.includes('wafat yesus') ||
    lower.includes('paskah') ||
    lower.includes('kenaikan yesus')
  ) {
    return 'paskah';
  }
  if (lower.includes('waisak')) return 'waisak';
  if (lower.includes('natal') || lower.includes('christmas')) return 'natal';
  if (lower.includes('tahun baru') || lower.includes('pergantian tahun')) return 'new-year';
  if (lower.includes('kasih sayang')) return 'kasih-sayang';
  if (lower.includes('kartini') || lower.includes('hari ibu') || lower.includes('perempuan')) {
    return 'wanita-kartini-ibu';
  }
  if (
    lower.includes('kemerdekaan') ||
    lower.includes('hut ri') ||
    lower.includes('proklamasi') ||
    lower.includes('17 agustus') ||
    lower.includes('pancasila') ||
    lower.includes('sumpah pemuda') ||
    lower.includes('pahlawan') ||
    lower.includes('kebangkitan nasional')
  ) {
    return 'kemerdekaan';
  }
  return 'batik-bumi';
}

export function buildHolidayGreeting(holidayName: string, themeId: HolidayAnimationThemeId): string {
  const lower = holidayName.toLowerCase();
  if (themeId === 'idul-fitri' && lower.includes('idul adha')) {
    return 'Selamat Hari Raya Idul Adha · Penuh Keikhlasan & Berkah';
  }
  if (themeId === 'idul-fitri') {
    return `Selamat ${holidayName} · Mohon Maaf Lahir & Batin`;
  }
  if (themeId === 'imlek') {
    return `Gong Xi Fa Cai · ${holidayName}`;
  }
  if (themeId === 'kemerdekaan' && lower.includes('kemerdekaan')) {
    return `Dirgahayu RI · ${holidayName}`;
  }
  if (themeId === 'natal') {
    return `Selamat Merayakan ${holidayName}`;
  }
  return `Memperingati ${holidayName}`;
}

export interface ActiveHolidayCelebration {
  source: 'auto' | 'manual';
  themeId: HolidayAnimationThemeId;
  theme: HolidayAnimationThemeSpec;
  holidayName: string;
  greetingText: string;
  dateKey: string;
  kindLabel: string;
}

const KIND_PRIORITY: Record<IndonesianHolidayEntry['kind'], number> = {
  'libur-nasional': 0,
  'cuti-bersama': 1,
  peringatan: 2,
};

export function resolveActiveHolidayCelebration(params: {
  settings: HolidayAnimationSettings;
  calendarEvents: CalendarEventItem[];
  dateKey?: string;
}): ActiveHolidayCelebration | null {
  const { settings, calendarEvents, dateKey } = params;
  if (!settings.enabled || settings.mode === 'off') {
    return null;
  }

  const resolvedDateKey = dateKey || getWibTodayKey();

  if (settings.mode === 'manual') {
    const theme =
      HOLIDAY_ANIMATION_THEMES[settings.manualThemeId] || HOLIDAY_ANIMATION_THEMES.natal;
    return {
      source: 'manual',
      themeId: theme.id,
      theme,
      holidayName: theme.label,
      greetingText: theme.defaultGreeting,
      dateKey: resolvedDateKey,
      kindLabel: 'Tema Pilihan Admin',
    };
  }

  const [yStr, mStr] = resolvedDateKey.split('-');
  const year = Number(yStr);
  const monthIndex0 = Number(mStr) - 1;
  if (!year || Number.isNaN(monthIndex0) || monthIndex0 < 0 || monthIndex0 > 11) {
    return null;
  }

  const monthHolidays = getHolidaysForMonth(year, monthIndex0, settings.includeObservances)
    .filter((h) => h.date === resolvedDateKey)
    .sort((a, b) => KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind]);

  const nationalOrLeaveHoliday = monthHolidays.find(
    (h) => h.kind === 'libur-nasional' || h.kind === 'cuti-bersama'
  );

  if (nationalOrLeaveHoliday) {
    const themeId = resolveHolidayThemeId(nationalOrLeaveHoliday.name);
    const theme = HOLIDAY_ANIMATION_THEMES[themeId];
    return {
      source: 'auto',
      themeId,
      theme,
      holidayName: nationalOrLeaveHoliday.name,
      greetingText: buildHolidayGreeting(nationalOrLeaveHoliday.name, themeId),
      dateKey: resolvedDateKey,
      kindLabel:
        nationalOrLeaveHoliday.kind === 'libur-nasional'
          ? 'Libur Nasional RI'
          : 'Cuti Bersama RI',
    };
  }

  const customHoliday = calendarEvents.find(
    (ev) =>
      ev.published &&
      ev.category === 'libur-kustom' &&
      doesEventCoverDate(ev, resolvedDateKey)
  );
  if (customHoliday) {
    const themeId = resolveHolidayThemeId(customHoliday.title);
    const theme = HOLIDAY_ANIMATION_THEMES[themeId];
    return {
      source: 'auto',
      themeId,
      theme,
      holidayName: customHoliday.title,
      greetingText: buildHolidayGreeting(customHoliday.title, themeId),
      dateKey: resolvedDateKey,
      kindLabel: 'Hari Libur Kalender Butik',
    };
  }

  if (monthHolidays.length > 0) {
    const observance = monthHolidays[0];
    const themeId = resolveHolidayThemeId(observance.name);
    const theme = HOLIDAY_ANIMATION_THEMES[themeId];
    return {
      source: 'auto',
      themeId,
      theme,
      holidayName: observance.name,
      greetingText: buildHolidayGreeting(observance.name, themeId),
      dateKey: resolvedDateKey,
      kindLabel: 'Hari Peringatan',
    };
  }

  return null;
}

export function findNextIndonesianHoliday(
  fromDateKey?: string,
  includeObservances = true
): { holiday: IndonesianHolidayEntry; themeId: HolidayAnimationThemeId } | null {
  const baseKey = fromDateKey || getWibTodayKey();
  const [yStr, mStr] = baseKey.split('-');
  const startYear = Number(yStr) || new Date().getFullYear();
  const startMonth0 = (Number(mStr) || 1) - 1;

  for (let offset = 0; offset <= 12; offset += 1) {
    const dt = new Date(Date.UTC(startYear, startMonth0 + offset, 1));
    const list = getHolidaysForMonth(dt.getUTCFullYear(), dt.getUTCMonth(), includeObservances)
      .filter((h) => h.date >= baseKey)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (list.length > 0) {
      return {
        holiday: list[0],
        themeId: resolveHolidayThemeId(list[0].name),
      };
    }
  }
  return null;
}
