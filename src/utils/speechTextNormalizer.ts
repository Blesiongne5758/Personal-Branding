export type BalqisSpeechMood = 'singing' | 'flirting' | 'joking' | 'casual';

export const SINGING_REQUEST_REGEX =
  /\b(nyanyi|menyanyi|bernyanyi|nyanyiin|nyanyikan|nyanyian|senandung|karaoke|buatkan\s+lagu|bikin\s+lagu|lagu\s+dong|sing\s+a?\s*song|sing\s+for\s+me)\b/i;

export const SINGING_REPLY_REGEX =
  /[🎵🎶♪]|\[(?:reff|chorus|verse|nyanyi(?:\s+balqis)?|lirik)\]/i;

export const FLIRTING_OR_TEASING_REGEX =
  /\b(gombal|gombalin|goda|godain|menggoda|salting|baper|kangen|sayang|manja|cie+|peluk|tatap|kepikiran|kepincut|gebet|gemes\s+banget|bisikin|jangan\s+cuek|ngambek)\b/i;

export const JOKING_OR_HUMOR_REGEX =
  /\b(ha(?:\s*ha)+|he(?:\s*he)+|hi(?:\s*hi)+|wk(?:\s*wk)+|kocak|ngakak|receh|candaa?n?|bercanda|jokes?|selengean|tengil|tebak-?tebakan|pingsan|roasting|ee+h+|waduh+)\b|[😂🤣😆😜]/iu;

export const DEFAULT_CASUAL_TTS_STYLE =
  'Very natural, spontaneous, warm Indonesian young-adult female bestie chatting effortlessly—fluid human breathing, relaxed friendly rhythm, lively cheeky (selengean) yet affectionate and coquettish (manja) charm, genuinely smiling through her voice with bright spontaneous chuckles whenever amused, never robotic or stiff and never reading punctuation symbols';

export const SINGING_TTS_STYLE =
  'Melodically singing in a sweet, silky-smooth, joyful, cheeky-manja Indonesian young-female pop acoustic vocalist voice—sing the lyrics musically with clear pitch melody, warm light vibrato, lilting humming runs, gentle breaths between lyric bars, and playful charm rather than speaking flatly';

export const FLIRTING_TTS_STYLE =
  'Warm, breathy, sweetly coquettish (manja) and playfully teasing (menggoda) Indonesian young-female voice—speak softly and intimately with unhurried teasing pauses, a smiling upward vocal lilt, mischievous selengean charm, and natural soft airy giggles that sound genuinely human';

export const JOKING_TTS_STYLE =
  'Bright, carefree, lively Indonesian young-female bestie laughing naturally and freely—deliver cheeky (selengean) banter, witty jokes, and playful teasing with genuine relaxed open laughter (light bright chuckles and airy giggles flowing effortlessly into words), crisp comedic timing, and zero robotic stiffness';

export function getTtsStyleForMood(mood: BalqisSpeechMood): string {
  switch (mood) {
    case 'singing':
      return SINGING_TTS_STYLE;
    case 'flirting':
      return FLIRTING_TTS_STYLE;
    case 'joking':
      return JOKING_TTS_STYLE;
    default:
      return DEFAULT_CASUAL_TTS_STYLE;
  }
}

export function isSingingRequest(rawText: string): boolean {
  const clean = rawText.trim();
  if (!clean) return false;
  if (
    /\b(youtube|playlist|my\s*channel)\b/i.test(clean) &&
    !/\b(balqis\s+nyanyi|kamu\s+nyanyi)\b/i.test(clean)
  ) {
    return false;
  }
  return SINGING_REQUEST_REGEX.test(clean);
}

export function isSingingReply(rawText: string): boolean {
  const clean = rawText.trim();
  if (!clean) return false;
  return SINGING_REPLY_REGEX.test(clean) || /\b(?:la\s+la\s+la|na\s+na\s+na|hu+\s*hu+)\b/i.test(clean);
}

export function detectBalqisSpeechMood(
  rawText: string,
  opts?: { singing?: boolean }
): BalqisSpeechMood {
  const clean = rawText.trim();
  if (opts?.singing || isSingingReply(clean)) {
    return 'singing';
  }
  if (FLIRTING_OR_TEASING_REGEX.test(clean)) {
    return 'flirting';
  }
  if (JOKING_OR_HUMOR_REGEX.test(clean)) {
    return 'joking';
  }
  return 'casual';
}

function normalizeTypedLaughterForSpeech(text: string): string {
  return text
    .replace(/\b(?:wkw+|wk(?:wk)+|kw(?:kw)+|awok(?:wok)+|xi(?:xi)+|hue(?:he)+|kekw)\b/gi, ' ha ha ha! ')
    .replace(/\bha(?:ha)+h*\b/gi, (match) => (match.length >= 6 ? ' ha ha ha! ' : ' ha ha, '))
    .replace(/\bhe(?:he)+h*\b/gi, (match) => (match.length >= 6 ? ' he he he, ' : ' he he, '))
    .replace(/\bhi(?:hi)+h*\b/gi, (match) => (match.length >= 6 ? ' hi hi hi, ' : ' hi hi, '));
}

/**
 * Sanitizes assistant text for spoken output (Gemini TTS & Browser SpeechSynthesis):
 * - Strips URLs, markdown, emoticons, emojis, stage directions, brackets, quotes, and symbols
 * - Converts slashes, colons, semicolons, ellipsis, tildes, and dashes into natural speech pauses
 * - Normalizes Indonesian prices/percentages/times and turns typed laughs into natural vocal cadence
 *   so TTS NEVER reads out punctuation marks like "titik dua", "garis miring", or "tutup kurung".
 */
export function cleanSpeechText(raw: string, opts?: { singing?: boolean }): string {
  if (!raw || typeof raw !== 'string') return '';
  const singing = Boolean(opts?.singing || isSingingReply(raw));

  let text = raw
    // 1. Remove hidden Balqis UI action tags and XML speech tags
    .replace(/\[\[BALQIS_ACTION:[\s\S]*?\]\]/gi, ' ')
    .replace(/<\/?(?:laugh|breath|gasp|sigh|music|pause)[^>]*>/gi, ' ')
    // 2. Remove code blocks & unwrap markdown links (never speak URLs)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // 3. Strip bare URLs, domains with paths, and email addresses
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, ' ')
    // 4. Convert repeated laughing emojis into natural light chuckle cue before emoji removal
    .replace(/[😂🤣]{2,}/gu, ' ha ha ha! ')
    // 5. Strip ASCII emoticons before symbol cleanup so ":)" isn't read as punctuation
    .replace(/(?:^|\s)[:;=xX][-']?[)DPOp(\/\\|3*]+(?=\s|[,.!?]|$)/g, ' ')
    .replace(/(?:^|\s)(?:<3+|\^\^+|>_<|-_-|T_T|:\*)(?=\s|[,.!?]|$)/g, ' ')
    // 6. Convert stage-direction laughter like (tertawa), *ngakak*, [laugh] into spoken laugh; strip other stage cues
    .replace(
      /(?:\(|\[|\*)\s*(?:tertawa[^)\]*]*|ketawa[^)\]*]*|terkekeh[^)\]*]*|cekikikan[^)\]*]*|ngakak[^)\]*]*|laugh(?:ing|s)?[^)\]*]*|giggle(?:s|ing)?[^)\]*]*|chuckle(?:s|ing)?[^)\]*]*)\s*(?:\)|\]|\*)/gi,
      ' ha ha ha! '
    )
    .replace(
      /(?:\(|\[|\*)\s*(?:tersenyum[^)\]*]*|senyum[^)\]*]*|bisik[^)\]*]*|berbisik[^)\]*]*|nyengir[^)\]*]*|menghela\s+napas[^)\]*]*|napas[^)\]*]*|kedip[^)\]*]*|gasp|sigh|breath|musik|music|reff|chorus|verse|intro|outro|lirik|nyanyi(?:\s+balqis)?)\s*(?:\)|\]|\*)/gi,
      ', '
    )
    // 7. Convert Indonesian currency, shorthand values, percentages, and times into natural spoken words
    .replace(/Rp\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?\b/gi, (_m, num: string) => {
      return ` ${num.replace(/\./g, '')} rupiah `;
    })
    .replace(/\b(\d+)\s*rb\b/gi, '$1 ribu')
    .replace(/\b(\d+)\s*jt\b/gi, '$1 juta')
    .replace(/\b(\d+)\s*k\b/gi, '$1 ribu')
    .replace(/(\d+)\s*%/g, '$1 persen')
    .replace(/\b(\d{1,2}):(\d{2})\b/g, '$1 $2')
    // Remove thousand-separator dots in standalone numbers (e.g. 150.000 -> 150000) so TTS never says "titik"
    .replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, (_m, num: string) => num.replace(/\./g, ''))
    // Trim excessive GPS/decimal precision into clean comma speech
    .replace(/(-?\d+)\.(\d{2,})/g, (_m, whole: string, frac: string) => {
      const signed = whole.startsWith('-') ? `minus ${whole.slice(1)}` : whole;
      return `${signed} koma ${frac.slice(0, 2)}`;
    })
    // 8. Normalize typed slang laughter (wkwk, haha, hehe, hihi) into natural voiced cadence
    ;

  text = normalizeTypedLaughterForSpeech(text);

  text = text
    // 9. Strip all emojis, symbols, variation selectors, and zero-width joiners
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0E\uFE0F\u200D]/gu, ' ')
    // 10. Clean hashtags/mentions without speaking symbols
    .replace(/#([A-Za-z0-9_]+)/g, '$1')
    .replace(/@([A-Za-z0-9_.]+)/g, '$1')
    // 11. Replace connectors and typography marks that TTS would otherwise name aloud
    .replace(/\s*&\s*/g, ' dan ')
    .replace(/(?:^|\n)\s*\+\s+/g, ' Tambah ')
    .replace(/\s+\+\s+/g, ' dan ')
    .replace(/~+/g, ', ')
    .replace(/\.{2,}|\u2026/g, ', ')
    .replace(/\/+/g, ', ')
    .replace(/[:;]+/g, ', ')
    .replace(/[•·❖★☆✓✔✕✖➜→←↑↓]/g, ', ')
    .replace(/[—–]/g, ', ')
    .replace(/--+/g, ', ')
    .replace(/(?:^|\s)-(?=\s|$)/g, ', ')
    // Remove apostrophes/quotes/brackets/remaining symbols cleanly without leaving dangling gaps
    .replace(/['’‘"“”„«»()\[\]{}<>*_`#|\\^=+~@$%]/g, '')
    // Clean numbered list dots at line starts ("1. Pilih" -> "1, Pilih")
    .replace(/(?:^|\n)\s*(\d+)\.\s+/g, '\n$1, ')
    // Collapse multiple !/? into single punctuation
    .replace(/([!?])[!?]+/g, '$1')
    // Replace line breaks with gentle pause or sentence boundary
    .replace(/\n+/g, singing ? ', ' : '. ')
    // Normalize punctuation clusters so TTS sees clean prose only
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/,\s*([,.!?])/g, '$1')
    .replace(/([.!?])\s*[,.!?]+/g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, ' ')
    // Collapse duplicate consecutive laugh bursts (e.g. "Hahaha 😂😂" or "wkwk (tertawa)")
    .replace(/\b((?:ha|he|hi)(?:\s+(?:ha|he|hi)){1,2})(?:[!,]*\s+\1[!,]*)+(?=\s|$|[.,!?])/gi, '$1!')
    .replace(/^[,.\s!?-]+/, '')
    .replace(/,\s*$/, '')
    .trim();

  return text;
}
