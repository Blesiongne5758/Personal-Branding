import 'dotenv/config';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  appendAiChatMessages,
  clearUserAiChatMessages,
  getOrCreateUser,
  getUserBootstrapData,
  listPublicComments,
  saveUserComment,
  saveUserOrder,
  toggleUserFavoriteDb,
  updateUserOrderStatus,
} from './src/db/repository.ts';
import { adminAuth, FIREBASE_PROJECT_ID } from './src/lib/firebase-admin.ts';
import { requireAuth } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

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

interface IncomingChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingAiSettings {
  assistantName?: string;
  model?: string;
  thinkingLevel?: string;
  personaTone?: string;
  systemPrompt?: string;
  includeCatalogContext?: boolean;
}

function getGeminiClient(): { client: GoogleGenAI; mode: 'key' | 'vertex-adc' } | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return {
      mode: 'key',
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }

  // On Cloud Run / GCP with Workload Identity / Service Account ADC, initialize Vertex AI without API key
  const hasGcpAdc = Boolean(
    process.env.K_SERVICE ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  if (hasGcpAdc && FIREBASE_PROJECT_ID) {
    return {
      mode: 'vertex-adc',
      client: new GoogleGenAI({
        vertexai: true,
        project: process.env.GOOGLE_CLOUD_PROJECT || FIREBASE_PROJECT_ID,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }

  return null;
}

function mapGeminiErrorStatus(message: string): { status: number; userMessage: string } {
  const lower = message.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 503,
      userMessage:
        'Akses layanan AI server belum aktif. Menggunakan autentikasi akun Google secara langsung.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      userMessage:
        'Batas kuota permintaan AI sementara tercapai. Silakan tunggu beberapa saat lalu coba lagi.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      userMessage: 'Model AI tidak ditemukan. Silakan pilih model aktif pada pengaturan Admin.',
    };
  }
  return {
    status: 500,
    userMessage: `Gagal memproses permintaan AI: ${message}`,
  };
}

function buildSystemInstruction(
  settings: IncomingAiSettings,
  catalogSummary?: string,
  userLabel?: string
): string {
  const assistantName =
    typeof settings.assistantName === 'string' && settings.assistantName.trim()
      ? settings.assistantName.trim().slice(0, 60)
      : 'My AI Stylist';

  const toneKey =
    typeof settings.personaTone === 'string' && settings.personaTone in TONE_GUIDES
      ? settings.personaTone
      : 'ramah-butik';

  const customSystem =
    typeof settings.systemPrompt === 'string' ? settings.systemPrompt.trim().slice(0, 1500) : '';

  const userContext = userLabel
    ? `Pengguna yang sedang berbicara denganmu terverifikasi dengan akun Google (${userLabel}).`
    : '';

  const catalogText =
    settings.includeCatalogContext !== false &&
    typeof catalogSummary === 'string' &&
    catalogSummary.trim()
      ? `\n\n[Data Toko Live Bunawan Atelier]\n${catalogSummary.trim().slice(0, 4000)}`
      : '';

  return [
    `Kamu adalah ${assistantName} untuk butik Bunawan Atelier.`,
    userContext,
    TONE_GUIDES[toneKey],
    customSystem,
    'Jawab dengan akurat berdasarkan data toko yang tersedia jika ditanya mengenai produk, harga, status Ready Stock/Pre-Order, jastip, booking fitting, atau preloved. Jika ada informasi yang tidak ada di data toko, sampaikan secara jujur tanpa mengarang harga atau stok.',
    catalogText,
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const gemini = getGeminiClient();
    res.json({ configured: Boolean(gemini), mode: gemini?.mode || 'google-auth-client' });
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Mengalihkan percakapan AI ke sesi Google Auth pengguna.',
      });
      return;
    }
    const ai = gemini.client;

    const body = req.body as {
      messages?: IncomingChatMessage[];
      settings?: IncomingAiSettings;
      catalogSummary?: string;
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .filter(
        (m): m is IncomingChatMessage =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-16);

    if (cleanedMessages.length === 0) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const settings = body?.settings || {};
    const requestedModel = typeof settings.model === 'string' ? settings.model : 'gemini-4-hydrogen';
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    const userLabel = req.user?.name || req.user?.email || undefined;
    const systemInstruction = buildSystemInstruction(settings, body?.catalogSummary, userLabel);

    const contents = cleanedMessages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.text.trim().slice(0, 2000) }],
    }));

    const config: {
      systemInstruction: string;
      thinkingConfig?: { thinkingLevel: ThinkingLevel };
    } = {
      systemInstruction,
    };

    if (model === 'gemini-4-hydrogen') {
      const level = settings.thinkingLevel;
      if (level === 'LOW') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else if (level === 'MEDIUM') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
      } else if (level === 'HIGH') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
      } else if (level === 'XHIGH') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.XHIGH };
      }
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(502).json({
          error: 'Asisten AI tidak mengembalikan teks jawaban. Silakan coba ulangi pertanyaan Anda.',
        });
        return;
      }

      res.json({ reply, modelUsed: model });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Terjadi gangguan pada layanan AI.';
      const mapped = mapGeminiErrorStatus(message);
      res.status(mapped.status).json({ error: mapped.userMessage });
    }
  });

  app.post('/api/ai/transcribe', requireAuth, async (req: AuthRequest, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Mengalihkan transkripsi ke sesi Google Auth pengguna.',
      });
      return;
    }
    const ai = gemini.client;

    const body = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
    const mimeType = rawMime.split(';')[0] || 'audio/webm';

    if (!audioBase64 || audioBase64.length > 18_000_000) {
      res.status(400).json({ error: 'Data audio tidak valid atau melebihi batas ukuran.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transkripsikan ucapan audio ini secara akurat dalam bahasa Indonesia (atau bahasa asli pembicara). Kembalikan hanya teks transkrip tanpa komentar tambahan.',
            },
          ],
        },
      });

      const transcript = (response.text || '').trim();
      if (!transcript) {
        res.status(422).json({ error: 'Suara tidak terdeteksi dengan jelas. Coba rekam ulang.' });
        return;
      }

      res.json({ transcript });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mentranskripsi audio.';
      const mapped = mapGeminiErrorStatus(message);
      res.status(mapped.status).json({ error: mapped.userMessage });
    }
  });

  app.post('/api/ai/tts', requireAuth, async (req: AuthRequest, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Suara asisten menggunakan sintesis perangkat lokal.',
      });
      return;
    }
    const ai = gemini.client;

    const body = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };

    const cleanText = typeof body?.text === 'string' ? body.text.trim().slice(0, 1200) : '';
    if (!cleanText) {
      res.status(400).json({ error: 'Teks untuk dibacakan tidak boleh kosong.' });
      return;
    }

    const voiceName =
      typeof body?.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
        ? body.voiceName
        : 'Kore';

    const style =
      typeof body?.style === 'string' && body.style.trim()
        ? body.style.trim().slice(0, 120)
        : 'Warm, articulate, refined boutique stylist speaking Indonesian';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Audio suara gagal dihasilkan.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menghasilkan audio TTS.';
      const mapped = mapGeminiErrorStatus(message);
      res.status(mapped.status).json({ error: mapped.userMessage });
    }
  });

  // ---------------- Authenticated Cloud SQL Routes ----------------
  app.post('/api/db/me', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    try {
      const dbUser = await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || '',
        photoUrl: u.picture || '',
      });
      res.json({ user: dbUser });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyinkronkan akun.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/db/bootstrap', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || '',
        photoUrl: u.picture || '',
      });
      const data = await getUserBootstrapData(u.uid);
      res.json(data);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat data tersimpan.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/db/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const body = req.body as {
      id?: string;
      status?: string;
      name?: string;
      wa?: string;
      email?: string;
      address?: string;
      payment?: string;
      proof?: string;
      total?: number;
      items?: string[];
      createdAt?: string;
    };

    if (!body?.id || !body?.name || typeof body.total !== 'number' || !Array.isArray(body.items)) {
      res.status(400).json({ error: 'Data pesanan tidak lengkap.' });
      return;
    }

    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || body.email || `${u.uid}@user.local`,
        displayName: u.name || body.name,
        photoUrl: u.picture || '',
      });
      const saved = await saveUserOrder({
        orderCode: String(body.id).slice(0, 64),
        userUid: u.uid,
        status: body.status === 'Lunas' ? 'Lunas' : 'Booking',
        customerName: String(body.name).slice(0, 120),
        wa: String(body.wa || '').slice(0, 40),
        email: String(body.email || u.email || '').slice(0, 120),
        address: String(body.address || '').slice(0, 400),
        payment: String(body.payment || 'Transfer Bank').slice(0, 60),
        proof: String(body.proof || 'bukti_bayar.jpg').slice(0, 200),
        total: Math.max(0, Math.round(body.total)),
        items: body.items.slice(0, 40).map((it) => String(it).slice(0, 200)),
        createdAtLabel: String(body.createdAt || 'Baru saja').slice(0, 60),
      });
      res.json({ order: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan pesanan.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/db/orders/:orderCode', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const orderCode = String(req.params.orderCode || '').trim();
    const status = (req.body as { status?: string })?.status === 'Lunas' ? 'Lunas' : 'Booking';
    if (!orderCode) {
      res.status(400).json({ error: 'Kode pesanan diperlukan.' });
      return;
    }
    try {
      const updated = await updateUserOrderStatus(u.uid, orderCode, status);
      res.json({ order: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui status pesanan.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/db/comments', async (_req: Request, res: Response) => {
    try {
      const rows = await listPublicComments();
      res.json({
        comments: rows.map((r) => ({
          id: r.commentKey,
          showcaseKey: r.showcaseKey,
          user: r.authorName,
          time: r.timeLabel,
          text: r.text,
        })),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat komentar.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/db/comments', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const body = req.body as {
      id?: string;
      showcaseKey?: string;
      user?: string;
      time?: string;
      text?: string;
    };
    const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 600) : '';
    const showcaseKey = typeof body?.showcaseKey === 'string' ? body.showcaseKey.trim().slice(0, 80) : '';
    if (!text || !showcaseKey) {
      res.status(400).json({ error: 'Isi komentar dan target showcase wajib diisi.' });
      return;
    }

    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || body.user || '',
        photoUrl: u.picture || '',
      });
      const saved = await saveUserComment({
        commentKey: String(body.id || `c-${Date.now()}`).slice(0, 80),
        showcaseKey,
        userUid: u.uid,
        authorName: String(body.user || u.name || 'Tamu Atelier').replace(/^@/, '').slice(0, 80),
        timeLabel: String(body.time || 'Baru saja').slice(0, 40),
        text,
      });
      res.json({ comment: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan komentar.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/db/favorites/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const body = req.body as { key?: string; isFavorite?: boolean };
    const key = typeof body?.key === 'string' ? body.key.trim().slice(0, 120) : '';
    if (!key) {
      res.status(400).json({ error: 'Kunci item diperlukan.' });
      return;
    }
    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || '',
        photoUrl: u.picture || '',
      });
      await toggleUserFavoriteDb(u.uid, key, Boolean(body.isFavorite));
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui favorit.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/db/ai-history', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    const body = req.body as {
      entries?: Array<{
        id: string;
        role: 'user' | 'assistant';
        text: string;
        modelUsed?: string;
        time: string;
      }>;
    };
    const entries = Array.isArray(body?.entries) ? body.entries.slice(0, 10) : [];
    if (entries.length === 0) {
      res.json({ ok: true });
      return;
    }
    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || '',
        photoUrl: u.picture || '',
      });
      await appendAiChatMessages(
        u.uid,
        entries.map((e) => ({
          msgKey: String(e.id).slice(0, 80),
          role: e.role === 'user' ? 'user' : 'assistant',
          text: String(e.text || '').slice(0, 4000),
          modelUsed: e.modelUsed ? String(e.modelUsed).slice(0, 80) : undefined,
          timeLabel: String(e.time || '').slice(0, 40),
        }))
      );
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan riwayat AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/db/ai-history', requireAuth, async (req: AuthRequest, res: Response) => {
    const u = req.user;
    if (!u?.uid) {
      res.status(401).json({ error: 'Akun tidak valid.' });
      return;
    }
    try {
      await clearUserAiChatMessages(u.uid);
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus riwayat AI.';
      res.status(500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/ai/live') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request, url);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  liveWss.on('connection', async (clientWs: WebSocket, _req: http.IncomingMessage, url: URL) => {
    const token = url.searchParams.get('token')?.trim() || '';
    if (!token) {
      clientWs.send(
        JSON.stringify({
          error: 'Silakan masuk dengan akun Google Anda terlebih dahulu untuk memakai Live Voice.',
        })
      );
      clientWs.close();
      return;
    }

    let authedUserLabel: string | undefined;
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      authedUserLabel = decoded.name || decoded.email || undefined;
    } catch {
      clientWs.send(
        JSON.stringify({
          error: 'Sesi Google Anda tidak valid atau kedaluwarsa. Silakan masuk ulang.',
        })
      );
      clientWs.close();
      return;
    }

    const gemini = getGeminiClient();
    if (!gemini) {
      clientWs.send(
        JSON.stringify({
          error:
            'Layanan Live Voice dua arah belum aktif di lingkungan ini. Gunakan tab Chat & Dikte dengan akun Google Anda.',
        })
      );
      clientWs.close();
      return;
    }
    const ai = gemini.client;

    const assistantName = url.searchParams.get('name') || 'Aurelia Voice Stylist';
    const rawVoice = url.searchParams.get('voice') || 'Zephyr';
    const voiceName = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Zephyr';
    const tone = url.searchParams.get('tone') || 'ramah-butik';

    let sessionClosed = false;
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;

    try {
      const systemInstruction = buildSystemInstruction(
        {
          assistantName,
          personaTone: tone,
          systemPrompt:
            'Ini adalah percakapan suara real-time dengan pelanggan butik Bunawan Atelier. Berikan jawaban lisan yang natural, singkat, jelas, dan hangat dalam bahasa Indonesia.',
        },
        undefined,
        authedUserLabel
      );

      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ ready: true }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Koneksi suara live mengalami gangguan.';
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: msg }));
            }
          },
          onclose: () => {
            sessionClosed = true;
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai sesi suara live Gemini.';
      const mapped = mapGeminiErrorStatus(msg);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: mapped.userMessage }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession || sessionClosed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
        };
        if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (typeof parsed.text === 'string' && parsed.text.trim()) {
          liveSession.sendRealtimeInput({
            text: parsed.text.trim().slice(0, 1000),
          });
        }
      } catch {
        // Ignore malformed client audio chunk
      }
    });

    clientWs.on('close', () => {
      sessionClosed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Bunawan Atelier server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
