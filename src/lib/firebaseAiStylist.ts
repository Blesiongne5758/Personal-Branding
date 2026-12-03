import { AgentPlatformBackend, getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { app, auth } from './firebase';

const TONE_GUIDES: Record<string, string> = {
  'ramah-butik':
    'Gunakan gaya bahasa Indonesia yang hangat, sopan, elegan layaknya personal stylist butik mewah Bunawan Atelier.',
  profesional:
    'Gunakan bahasa Indonesia yang profesional, informatif, terstruktur, dan meyakinkan.',
  'playful-kawaii':
    'Gunakan bahasa Indonesia yang ceria, manis, ramah, dan antusias tanpa berlebihan.',
  ringkas:
    'Berikan jawaban yang singkat, padat, langsung ke poin penting dengan bullet seperlunya.',
};

interface StylistFallbackOptions {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  assistantName: string;
  personaTone: string;
  systemPrompt: string;
  catalogSummary: string;
  userDisplayName?: string;
}

function buildInstruction(opts: StylistFallbackOptions): string {
  const toneText = TONE_GUIDES[opts.personaTone] || TONE_GUIDES['ramah-butik'];
  const userGreeting = opts.userDisplayName
    ? `Pelanggan yang sedang berbicara denganmu masuk dengan akun Google bernama "${opts.userDisplayName}".`
    : '';
  const catalogBlock = opts.catalogSummary.trim()
    ? `\n\n[Data Toko Live Bunawan Atelier]\n${opts.catalogSummary.trim().slice(0, 4000)}`
    : '';

  return [
    `Kamu adalah ${opts.assistantName || 'My AI Stylist'} untuk butik Bunawan Atelier.`,
    userGreeting,
    toneText,
    opts.systemPrompt?.trim(),
    'Jawab dengan akurat berdasarkan data toko yang tersedia jika ditanya mengenai produk, harga, status Ready Stock/Pre-Order, jastip, booking fitting, atau preloved. Jika ada informasi yang tidak ada di data toko, sampaikan secara jujur tanpa mengarang harga atau stok.',
    catalogBlock,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function createFirebaseModel(backendType: 'googleai' | 'vertex', systemInstruction: string) {
  const ai =
    backendType === 'vertex'
      ? getAI(app, { backend: new AgentPlatformBackend('us-central1') })
      : getAI(app, { backend: new GoogleAIBackend() });

  return getGenerativeModel(ai, {
    model: 'gemini-2.5-flash',
    systemInstruction,
  });
}

export async function generateStylistViaGoogleAuth(
  opts: StylistFallbackOptions
): Promise<{ reply: string; modelUsed: string }> {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk dengan akun Google Anda terlebih dahulu.');
  }

  const systemInstruction = buildInstruction(opts);
  const history = opts.messages.slice(0, -1).map((m) => ({
    role: (m.role === 'assistant' ? 'model' : 'user') as 'model' | 'user',
    parts: [{ type: 'text' as const, text: m.text }],
  }));
  const latest = opts.messages[opts.messages.length - 1]?.text || '';

  const backends: Array<'googleai' | 'vertex'> = ['googleai', 'vertex'];
  let lastError: unknown = null;

  for (const backend of backends) {
    try {
      const model = createFirebaseModel(backend, systemInstruction);
      const chat = model.startChat({ history });
      const result = await chat.sendMessage(latest);
      const reply = result.response.text().trim();
      if (reply) {
        return { reply, modelUsed: 'gemini-2.5-flash (Google Auth)' };
      }
    } catch (err) {
      lastError = err;
    }
  }

  const rawMsg = lastError instanceof Error ? lastError.message : '';
  if (rawMsg.toLowerCase().includes('api-not-enabled') || rawMsg.toLowerCase().includes('permission')) {
    throw new Error(
      'Layanan Gemini via Google Auth belum diaktifkan pada proyek Firebase aplikasi ini. Aktifkan Firebase AI Logic di konsol proyek atau hubungi pengelola butik.'
    );
  }
  throw new Error(
    rawMsg || 'Gagal menghubungi asisten AI dengan akun Google Anda. Silakan coba lagi sebentar lagi.'
  );
}

export async function transcribeViaGoogleAuth(
  audioBase64: string,
  mimeType: string
): Promise<string> {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk dengan akun Google Anda terlebih dahulu.');
  }

  const model = createFirebaseModel(
    'googleai',
    'Transkripsikan ucapan audio menjadi teks bahasa Indonesia yang akurat tanpa komentar tambahan.'
  );

  const result = await model.generateContent([
    {
      type: 'inlineData',
      inlineData: {
        mimeType,
        data: audioBase64,
      },
    },
    'Transkripsikan ucapan audio ini secara akurat dalam bahasa Indonesia.',
  ]);

  const text = result.response.text().trim();
  if (!text) {
    throw new Error('Suara tidak terdengar jelas. Silakan coba rekam ulang.');
  }
  return text;
}
