export interface StyleFitProfile {
  heightCm: string;
  weightKg: string;
  waistCm: string;
  skinTone: string;
  shoeSize: string;
  activity: string;
  hijabPreference: 'bebas' | 'non-hijab' | 'hijab';
}

export const STYLE_PROFILE_STORAGE_KEY = 'bunawan-ai-style-profile-v1';

export const EMPTY_STYLE_PROFILE: StyleFitProfile = {
  heightCm: '',
  weightKg: '',
  waistCm: '',
  skinTone: '',
  shoeSize: '',
  activity: '',
  hijabPreference: 'bebas',
};

export const SKIN_TONE_OPTIONS = [
  { value: '', label: 'Pilih warna kulit & undertone' },
  { value: 'Putih / Fair (Cool Undertone)', label: 'Putih / Fair (Cool Undertone)' },
  { value: 'Kuning Langsat (Warm Undertone)', label: 'Kuning Langsat (Warm Undertone)' },
  { value: 'Sawo Matang / Medium-Tan (Warm Undertone)', label: 'Sawo Matang / Medium-Tan (Warm Undertone)' },
  { value: 'Olive / Netral (Neutral Undertone)', label: 'Olive / Netral (Neutral Undertone)' },
  { value: 'Cokelat Gelap / Deep (Warm-Rich)', label: 'Cokelat Gelap / Deep (Warm-Rich)' },
];

export const ACTIVITY_PRESETS = [
  'Kerja / Kantor Eksekutif',
  'Pesta / Gala Dinner',
  'Kondangan / Acara Formal',
  'Kasual / Hangout Kafe',
  'Travelling / Wisata Kota',
  'Olahraga / Gym & Jogging',
  'Outdoor / Liburan Pantai',
  'Wawancara / Meeting Penting',
];

export function loadSavedStyleProfile(): StyleFitProfile {
  if (typeof window === 'undefined') return EMPTY_STYLE_PROFILE;
  try {
    const raw = localStorage.getItem(STYLE_PROFILE_STORAGE_KEY);
    if (!raw) return EMPTY_STYLE_PROFILE;
    const parsed = JSON.parse(raw) as Partial<StyleFitProfile>;
    return {
      heightCm: typeof parsed.heightCm === 'string' ? parsed.heightCm : '',
      weightKg: typeof parsed.weightKg === 'string' ? parsed.weightKg : '',
      waistCm: typeof parsed.waistCm === 'string' ? parsed.waistCm : '',
      skinTone: typeof parsed.skinTone === 'string' ? parsed.skinTone : '',
      shoeSize: typeof parsed.shoeSize === 'string' ? parsed.shoeSize : '',
      activity: typeof parsed.activity === 'string' ? parsed.activity : '',
      hijabPreference:
        parsed.hijabPreference === 'hijab' || parsed.hijabPreference === 'non-hijab'
          ? parsed.hijabPreference
          : 'bebas',
    };
  } catch {
    return EMPTY_STYLE_PROFILE;
  }
}

export function saveStyleProfile(profile: StyleFitProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STYLE_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function hasAnyStyleProfileData(profile: StyleFitProfile): boolean {
  return Boolean(
    profile.heightCm.trim() ||
      profile.weightKg.trim() ||
      profile.waistCm.trim() ||
      profile.skinTone.trim() ||
      profile.shoeSize.trim() ||
      profile.activity.trim() ||
      profile.hijabPreference !== 'bebas'
  );
}

export function formatStyleProfileContext(profile: StyleFitProfile): string {
  if (!hasAnyStyleProfileData(profile)) return '';
  const parts: string[] = [];
  if (profile.heightCm.trim()) parts.push(`Tinggi badan: ${profile.heightCm.trim()} cm`);
  if (profile.weightKg.trim()) parts.push(`Berat badan: ${profile.weightKg.trim()} kg`);
  if (profile.waistCm.trim()) parts.push(`Lingkar pinggang: ${profile.waistCm.trim()} cm`);
  if (profile.skinTone.trim()) parts.push(`Warna kulit: ${profile.skinTone.trim()}`);
  if (profile.shoeSize.trim()) parts.push(`Ukuran kaki/sepatu: ${profile.shoeSize.trim()}`);
  if (profile.hijabPreference === 'hijab') parts.push('Gaya busana: Berhijab');
  if (profile.hijabPreference === 'non-hijab') parts.push('Gaya busana: Non-Hijab');
  if (profile.activity.trim()) parts.push(`Aktivitas/kegiatan utama: ${profile.activity.trim()}`);

  return `\n\n[PROFIL TUBUH & KEGIATAN PENGGUNA SAAT INI]\n${parts.join(' | ')}`;
}

export function buildOutfitConsultationPrompt(profile: StyleFitProfile): string {
  const specs: string[] = [];
  if (profile.heightCm.trim()) specs.push(`tinggi badan ${profile.heightCm.trim()} cm`);
  if (profile.weightKg.trim()) specs.push(`berat badan ${profile.weightKg.trim()} kg`);
  if (profile.waistCm.trim()) specs.push(`lingkar pinggang ${profile.waistCm.trim()} cm`);
  if (profile.skinTone.trim()) specs.push(`warna kulit ${profile.skinTone.trim()}`);
  if (profile.shoeSize.trim()) specs.push(`ukuran sepatu ${profile.shoeSize.trim()}`);
  if (profile.hijabPreference === 'hijab') specs.push('gaya berhijab');
  if (profile.hijabPreference === 'non-hijab') specs.push('gaya non-hijab');

  const activityText = profile.activity.trim()
    ? `untuk kegiatan "${profile.activity.trim()}"`
    : 'untuk berbagai kegiatan (kerja, kasual, formal, hingga acara khusus)';

  if (specs.length === 0) {
    return `Berikan rekomendasi jenis outfit yang cocok ${activityText}, lengkap dengan pilihan potongan busana, warna, dan sepatunya.`;
  }

  return `Tolong rekomendasikan jenis outfit yang paling cocok ${activityText} sesuai profil saya: ${specs.join(', ')}. Sertakan pilihan potongan atasan & bawahan/dress, warna yang serasi dengan warna kulit, serta model sepatu yang nyaman dan proporsional untuk ukuran kaki saya.`;
}
