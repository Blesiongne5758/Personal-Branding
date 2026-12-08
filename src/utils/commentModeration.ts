export type BalqisModerationCategory =
  | 'kasar_kotor'
  | 'umpatan'
  | 'ujaran_kebencian'
  | 'pornografi';

export interface CommentModerationResult {
  allowed: boolean;
  category?: BalqisModerationCategory;
  field?: 'user' | 'text';
  reason?: string;
}

const CATEGORY_REASON: Record<BalqisModerationCategory, string> = {
  kasar_kotor:
    'Komentar ditahan oleh Balqis karena mengandung kata-kata kasar atau kotor. Mohon gunakan bahasa yang sopan.',
  umpatan:
    'Komentar ditahan oleh Balqis karena mengandung kata umpatan atau makian. Silakan sunting dengan kata-kata yang santun.',
  ujaran_kebencian:
    'Komentar ditahan oleh Balqis karena terindikasi mengandung ujaran kebencian, penghinaan, atau sentimen SARA.',
  pornografi:
    'Komentar ditahan oleh Balqis karena mengandung kata-kata bersifat pornografi atau vulgar seksual.',
};

// Kata kasar, kotor, dan vulgar umum (ID & EN)
const KASAR_KOTOR_WORDS = [
  'tai',
  'taik',
  'taek',
  'eek',
  'berak',
  'mencret',
  'kencing',
  'pesing',
  'jijik',
  'najis',
  'sampah',
  'bacot',
  'bacod',
  'bct',
  'congor',
  'cocot',
  'moncong',
  'mulut sampah',
  'otak udang',
  'kurang ajar',
  'brengsek',
  'berengsek',
  'bangke',
  'bangkai',
  'sialan',
  'keparat',
  'bedebah',
  'celaka',
  'pecundang',
  'pengecut',
  'laknat',
  'terkutuk',
  'biadab',
  'kurang otak',
  'tidak berotak',
  'ga punya otak',
  'gak punya otak',
  'muka jelek',
  'jelek banget',
  'busuk hati',
  'manusia sampah',
  'crap',
  'bullshit',
  'shit',
  'shitty',
  'asshole',
  'dumbass',
  'jackass',
  'dipshit',
  'scumbag',
  'bastard',
  'trash',
  'filthy',
  'disgusting',
];

// Kata umpatan, caci maki, makian daerah/slang (ID & EN)
const UMPATAN_WORDS = [
  'anjing',
  'anjir',
  'anjay',
  'anjrit',
  'njing',
  'njir',
  'babi',
  'monyet',
  'kunyuk',
  'bagong',
  'celeng',
  'setan',
  'iblis',
  'dajal',
  'dajjal',
  'bangsat',
  'bgst',
  'bajingan',
  'jancok',
  'jancuk',
  'jancik',
  'dancok',
  'dancuk',
  'cok',
  'coeg',
  'asu',
  'asw',
  'kampret',
  'sompret',
  'goblok',
  'goblog',
  'tolol',
  'bego',
  'begok',
  'bodoh',
  'dungu',
  'idiot',
  'moron',
  'retard',
  'retarded',
  'bloon',
  'geblek',
  'pekok',
  'koclok',
  'koplak',
  'sarap',
  'sinting',
  'gila lu',
  'edun',
  'tai lu',
  'bapak kau',
  'emak kau',
  'mak kau',
  'mampos',
  'mampus',
  'modar',
  'minggat',
  'mati aja',
  'mati saja',
  'persetan',
  'fuck',
  'fucker',
  'fucking',
  'fucked',
  'fck',
  'fuk',
  'fk',
  'motherfucker',
  'mofo',
  'bitch',
  'son of a bitch',
  'sob',
  'damn',
  'goddamn',
  'hell no',
  'wtf',
  'stfu',
  'gtfo',
  'asu tenan',
  'kirik',
  'puki',
  'pukimak',
  'pkm',
  'sundala',
  'telaso',
  'pantek',
  'pante',
  'pantat',
  'bujang inam',
  'kimak',
  'lancau',
  'kanina',
  'cibai',
  'sohai',
  'diu',
];

// Ujaran kebencian, penghinaan SARA, diskriminasi, dan hasutan kekerasan
const UJARAN_KEBENCIAN_PHRASES = [
  'benci ras',
  'dasar kafir',
  'kafir laknat',
  'kafir haram',
  'antek aseng',
  'pribumi bodoh',
  'non pribumi',
  'kaum sesat',
  'agama sesat',
  'ras terbelakang',
  'bangsa rendah',
  'etnis hama',
  'usir saja',
  'musnahkan',
  'bunuh saja',
  'habisi saja',
  'bakar hidup',
  'halal dibunuh',
  'dasar cina',
  'cina babi',
  'cina pelit',
  'dasar jawa',
  'dasar sunda',
  'dasar batak',
  'dasar papua',
  'orang hitam kotor',
  'monyet papua',
  'kaum bencong',
  'dasar bencong',
  'dasar banci',
  'dasar wadam',
  'homo menjijikkan',
  'lesbi menjijikkan',
  'cacat mental',
  'anak haram',
  'dasar cacat',
  'kadrun',
  'cebong tolol',
  'kampret tolol',
  'nigger',
  'nigga',
  'chink',
  'kike',
  'wetback',
  'faggot',
  'fag',
  'dyke',
  'tranny',
  'spic',
  'raghead',
  'towelhead',
  'white power',
  'heil hitler',
  'kill yourself',
  'kys',
  'go die',
  'hate speech',
  'terrorist scum',
  'subhuman',
];

// Pornografi dan kata-kata eksplisit seksual
const PORNOGRAFI_WORDS = [
  'porno',
  'pornografi',
  'porn',
  'pornhub',
  'xnxx',
  'xvideos',
  'xhamster',
  'bokep',
  'bkp',
  'mesum',
  'cabul',
  'ngentot',
  'entot',
  'ngentod',
  'ngewe',
  'ewe',
  'ml yuk',
  'berhubungan intim',
  'berhubungan badan',
  'open bo',
  'opbo',
  'vcs',
  'video call sex',
  'colmek',
  'coli',
  'onani',
  'masturbasi',
  'masturbate',
  'kontol',
  'kntl',
  'memek',
  'mmk',
  'pepek',
  'peler',
  'jembut',
  'pentil',
  'puting',
  'tetek',
  'toket',
  'nenen',
  'tete',
  'itil',
  'klitoris',
  'vagina',
  'penis',
  'zakar',
  'pelir',
  'sperma',
  'peju',
  'crot',
  'ngecrot',
  'sange',
  'sangean',
  'horny',
  'becek',
  'basah yuk',
  'bugil',
  'telanjang',
  'tanpa busana',
  'nude',
  'nudes',
  'nudity',
  'stripper',
  'striptease',
  'onlyfans',
  'hentai',
  'jav',
  'milf',
  'bdsm',
  'fetish',
  'blowjob',
  'handjob',
  'rimjob',
  'deepthroat',
  'cumshot',
  'creampie',
  'gangbang',
  'threesome',
  'orgasm',
  'orgasme',
  'boobs',
  'tits',
  'titties',
  'pussy',
  'cock',
  'dick',
  'dildo',
  'vibrator',
  'slut',
  'whore',
  'prostitute',
  'pelacur',
  'lonte',
  'perek',
  'jablay',
  'bispak',
  'gigolo',
  'mucikari',
  'germo',
  'kamasutra',
  'xxx',
  '18+',
  '21+',
  'nsfw',
];

// Obfuscated masked swear patterns like f*ck, k*ntol, b*kep, a*jing
const MASKED_REGEX_RULES: Array<{ category: BalqisModerationCategory; pattern: RegExp }> = [
  {
    category: 'pornografi',
    pattern:
      /(?<![a-z0-9])(?:b[*._\-\s]*o[*._\-\s]*k[*._\-\s]*e[*._\-\s]*p|p[*._\-\s]*o[*._\-\s]*r[*._\-\s]*n|k[*._\-\s]*o[*._\-\s]*n[*._\-\s]*t[*._\-\s]*o[*._\-\s]*l|m[*._\-\s]*e[*._\-\s]*m[*._\-\s]*e[*._\-\s]*k|n[*._\-\s]*g[*._\-\s]*e[*._\-\s]*n[*._\-\s]*t[*._\-\s]*[o0][*._\-\s]*t|n[*._\-\s]*g[*._\-\s]*e[*._\-\s]*w[*._\-\s]*e|p[*._\-\s]*[u*][*._\-\s]*s[*._\-\s]*s[*._\-\s]*y|c[*._\-\s]*[o*][*._\-\s]*c[*._\-\s]*k|d[*._\-\s]*[i*][*._\-\s]*c[*._\-\s]*k)(?![a-z0-9])/i,
  },
  {
    category: 'umpatan',
    pattern:
      /(?<![a-z0-9])(?:a[*._\-\s]*n[*._\-\s]*j[*._\-\s]*[i*][*._\-\s]*n[*._\-\s]*g|b[*._\-\s]*a[*._\-\s]*n[*._\-\s]*g[*._\-\s]*s[*._\-\s]*a[*._\-\s]*t|j[*._\-\s]*a[*._\-\s]*n[*._\-\s]*c[*._\-\s]*[ou*][*._\-\s]*k|f[*._\-\s]*[u*][*._\-\s]*c[*._\-\s]*k|b[*._\-\s]*[i*][*._\-\s]*t[*._\-\s]*c[*._\-\s]*h|g[*._\-\s]*o[*._\-\s]*b[*._\-\s]*l[*._\-\s]*[o0][*._\-\s]*k)(?![a-z0-9])/i,
  },
  {
    category: 'kasar_kotor',
    pattern:
      /(?<![a-z0-9])(?:s[*._\-\s]*h[*._\-\s]*[i*][*._\-\s]*t|a[*._\-\s]*s[*._\-\s]*s[*._\-\s]*h[*._\-\s]*[o0][*._\-\s]*l[*._\-\s]*e)(?![a-z0-9])/i,
  },
];

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWordRegex(terms: string[]): RegExp {
  const escaped = terms
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => escapeRegex(t).replace(/\s+/g, '\\s+'));
  return new RegExp(`(?<![a-z0-9])(?:${escaped.join('|')})(?![a-z0-9])`, 'i');
}

const PORNO_REGEX = buildWordRegex(PORNOGRAFI_WORDS);
const UJARAN_REGEX = buildWordRegex(UJARAN_KEBENCIAN_PHRASES);
const UMPATAN_REGEX = buildWordRegex(UMPATAN_WORDS);
const KASAR_REGEX = buildWordRegex(KASAR_KOTOR_WORDS);

function normalizeVariant(input: string, options: { deleet: boolean; collapseSingleChars: boolean; squeezeRepeats: boolean }): string {
  let text = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Turn underscores and slashes into spaces so usernames like "user_anjing" are tokenized
  text = text.replace(/[_/|]+/g, ' ');

  if (options.deleet) {
    text = text
      .replace(/4/g, 'a')
      .replace(/@/g, 'a')
      .replace(/3/g, 'e')
      .replace(/1/g, 'i')
      .replace(/!/g, 'i')
      .replace(/0/g, 'o')
      .replace(/\$/g, 's')
      .replace(/5/g, 's')
      .replace(/7/g, 't');
  }

  // Strip asterisks inside tokens like f*ck -> fuck? Wait: leave only letters/digits/spaces after handling masks
  text = text.replace(/[^a-z0-9+\s]+/g, ' ');

  if (options.collapseSingleChars) {
    // Merge isolated spaced single letters: "b o k e p" -> "bokep"
    text = text.replace(/\b([a-z0-9])(?:\s+(?=[a-z0-9]\b))+/g, (m) => m.replace(/\s+/g, ''));
  }

  if (options.squeezeRepeats) {
    // Reduce 2+ identical consecutive characters to 1 ONLY for squeezed variant check ("anjiiing" -> "anjing", "boookep" -> "bokep")
    text = text.replace(/(.)\1+/g, '$1');
  } else {
    // Reduce 3+ consecutive letters to 2 ("anjinggg" -> "anjingg", keeps double letters intact)
    text = text.replace(/(.)\1{2,}/g, '$1$1');
  }

  return text.replace(/\s+/g, ' ').trim();
}

function classifySingleText(raw: string): BalqisModerationCategory | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Check obfuscated symbol masks directly (e.g., f*ck, b.o.k.e.p, k*nt*l)
  for (const rule of MASKED_REGEX_RULES) {
    if (rule.pattern.test(trimmed)) {
      return rule.category;
    }
  }

  // Build normalized candidates (raw lowercase, de-leeted, spaced-collapsed, repeat-squeezed)
  const candidates = [
    normalizeVariant(trimmed, { deleet: false, collapseSingleChars: false, squeezeRepeats: false }),
    normalizeVariant(trimmed, { deleet: true, collapseSingleChars: true, squeezeRepeats: false }),
    normalizeVariant(trimmed, { deleet: true, collapseSingleChars: true, squeezeRepeats: true }),
  ];

  for (const c of candidates) {
    if (!c) continue;
    if (PORNO_REGEX.test(c)) return 'pornografi';
    if (UJARAN_REGEX.test(c)) return 'ujaran_kebencian';
    if (UMPATAN_REGEX.test(c)) return 'umpatan';
    if (KASAR_REGEX.test(c)) return 'kasar_kotor';
  }

  return null;
}

export function moderateCommentByBalqis(input: {
  user?: string;
  text?: string;
}): CommentModerationResult {
  const cleanUser = typeof input.user === 'string' ? input.user.replace(/^@/, '').trim() : '';
  const cleanText = typeof input.text === 'string' ? input.text.trim() : '';

  if (cleanUser) {
    const userCat = classifySingleText(cleanUser);
    if (userCat) {
      return {
        allowed: false,
        category: userCat,
        field: 'user',
        reason: `Nama pengguna tidak dapat digunakan. ${CATEGORY_REASON[userCat]}`,
      };
    }
  }

  if (cleanText) {
    const textCat = classifySingleText(cleanText);
    if (textCat) {
      return {
        allowed: false,
        category: textCat,
        field: 'text',
        reason: CATEGORY_REASON[textCat],
      };
    }
  }

  return { allowed: true };
}
