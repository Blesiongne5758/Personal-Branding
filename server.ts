import 'dotenv/config';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  appendAiChatMessages,
  clearUserAiChatMessages,
  getOrCreateUser,
  getStoreSnapshot,
  getUserBootstrapData,
  listPublicComments,
  saveUserComment,
  saveUserOrder,
  toggleUserFavoriteDb,
  updateUserOrderStatus,
  upsertStoreSnapshot,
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

function getGeminiClient(): {
  client: GoogleGenAI;
  ttsClient: GoogleGenAI;
  mode: 'key' | 'vertex-adc';
} | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    const httpOptions = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    return {
      mode: 'key',
      client: new GoogleGenAI({
        apiKey,
        httpOptions,
      }),
      ttsClient: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions,
      }),
    };
  }

  // Vertex ADC is opt-in because some GCP projects restrict aiplatform.googleapis.com
  const enableVertexAdc = process.env.ENABLE_VERTEX_ADC === 'true';
  const hasGcpAdc = Boolean(
    process.env.K_SERVICE ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  if (enableVertexAdc && hasGcpAdc && FIREBASE_PROJECT_ID) {
    const project = process.env.GOOGLE_CLOUD_PROJECT || FIREBASE_PROJECT_ID;
    const location = process.env.GOOGLE_CLOUD_LOCATION || 'us-central1';
    const httpOptions = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    return {
      mode: 'vertex-adc',
      client: new GoogleGenAI({
        vertexai: true,
        project,
        location,
        httpOptions,
      }),
      ttsClient: new GoogleGenAI({
        vertexai: true,
        project,
        location,
        apiVersion: 'v1beta',
        httpOptions,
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
        'Akses layanan AI server belum aktif atau izin akses belum tersedia.',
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
  catalogSummary?: string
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

  const catalogText =
    settings.includeCatalogContext !== false &&
    typeof catalogSummary === 'string' &&
    catalogSummary.trim()
      ? `\n\n[Data Toko Live Bunawan Atelier]\n${catalogSummary.trim().slice(0, 4000)}`
      : '';

  return [
    `Kamu adalah ${assistantName} untuk butik Bunawan Atelier.`,
    TONE_GUIDES[toneKey],
    customSystem,
    'Jawab dengan akurat berdasarkan data toko yang tersedia jika ditanya mengenai produk, harga, status Ready Stock/Pre-Order, jastip, booking fitting, atau preloved. Jika ada informasi yang tidak ada di data toko, sampaikan secara jujur tanpa mengarang harga atau stok.',
    catalogText,
  ]
    .filter(Boolean)
    .join('\n\n');
}

const ADMIN_TOKEN_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface AdminAuthRecord {
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string;
  scryptSalt: string;
  scryptHash: string;
  isDefaultPassword: boolean;
}

function hashScryptPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyScryptPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function signAdminSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: email,
      role: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 24,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token: string): { sub: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin' || !parsed.sub || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return { sub: parsed.sub };
  } catch {
    return null;
  }
}

async function getOrSeedAdminAuthRecord(): Promise<AdminAuthRecord> {
  const existing = (await getStoreSnapshot('admin_auth')) as Partial<AdminAuthRecord> | null;
  if (existing && typeof existing.email === 'string' && existing.scryptSalt && existing.scryptHash) {
    return {
      email: existing.email,
      displayName: existing.displayName || 'Aurelia Bunawan',
      role: existing.role || 'Owner & Kurator Utama',
      avatarUrl: existing.avatarUrl || '',
      scryptSalt: existing.scryptSalt,
      scryptHash: existing.scryptHash,
      isDefaultPassword: Boolean(existing.isDefaultPassword),
    };
  }
  const initialRaw = process.env.ADMIN_PASSCODE?.trim() || 'aurelia2026';
  const { salt, hash } = hashScryptPassword(initialRaw);
  const seeded: AdminAuthRecord = {
    email: 'admin@aurelia.id',
    displayName: 'Aurelia Bunawan',
    role: 'Owner & Kurator Utama',
    avatarUrl: '',
    scryptSalt: salt,
    scryptHash: hash,
    isDefaultPassword: !process.env.ADMIN_PASSCODE?.trim(),
  };
  await upsertStoreSnapshot('admin_auth', seeded as unknown as Record<string, unknown>);
  return seeded;
}

async function verifyAdminAuthHeader(authHeader?: string): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const session = verifyAdminSessionToken(token);
  if (session) return session.sub;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.email === 'cs.bursalimbah@gmail.com' && decoded.email_verified) {
      return decoded.email;
    }
  } catch {
    // Not a Firebase admin token
  }
  return null;
}

type ServerAdminNotificationType = 'order' | 'comment' | 'payment' | 'booking' | 'app_request';

interface ServerAdminNotificationItem {
  id: string;
  type: ServerAdminNotificationType;
  title: string;
  message: string;
  actor: string;
  createdAt: string;
  timestamp: number;
  read: boolean;
  refId?: string;
  targetTab?: 'orders' | 'komentar' | 'apk-apps';
}

type ServerAppRequestStatus = 'Baru' | 'Diproses' | 'Selesai';

interface ServerAppPurchaseRequest {
  id: string;
  status: ServerAppRequestStatus;
  clientName: string;
  brandName: string;
  whatsapp: string;
  email: string;
  businessType: string;
  packageChoice: string;
  notes: string;
  createdAt: string;
}

function sanitizeSafeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 800);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

function formatRpServer(n: number): string {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

function formatTimeLabelServer(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function listAdminNotifications(): Promise<ServerAdminNotificationItem[]> {
  const snap = await getStoreSnapshot('admin_notifications');
  const raw = snap && Array.isArray(snap.items) ? snap.items : [];
  return raw as ServerAdminNotificationItem[];
}

async function appendAdminNotifications(
  entries: Array<Omit<ServerAdminNotificationItem, 'createdAt' | 'timestamp' | 'read'>>
): Promise<void> {
  if (entries.length === 0) return;
  const existing = await listAdminNotifications();
  const nowTs = Date.now();
  const timeLabel = `Baru saja · ${formatTimeLabelServer()}`;
  const created: ServerAdminNotificationItem[] = entries.map((entry, idx) => ({
    ...entry,
    createdAt: timeLabel,
    timestamp: nowTs + idx,
    read: false,
  }));
  const existingIds = new Set(created.map((c) => c.id));
  const merged = [...created, ...existing.filter((item) => !existingIds.has(item.id))].slice(0, 80);
  await upsertStoreSnapshot('admin_notifications', { items: merged });
}

async function listAppRequests(): Promise<ServerAppPurchaseRequest[]> {
  const snap = await getStoreSnapshot('admin_app_requests');
  const raw = snap && Array.isArray(snap.items) ? snap.items : [];
  return raw as ServerAppPurchaseRequest[];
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
    const configured = Boolean(gemini);
    res.json({
      configured,
      chatAvailable: configured,
      transcribeAvailable: configured,
      ttsAvailable: configured,
      liveAvailable: configured,
      mode: gemini?.mode || 'unavailable',
    });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Layanan AI Stylist sedang tidak tersedia di server saat ini.',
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
    const systemInstruction = buildSystemInstruction(settings, body?.catalogSummary);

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

  app.post('/api/ai/transcribe', async (req: Request, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Layanan transkripsi suara sedang tidak tersedia di server saat ini.',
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

  app.post('/api/ai/tts', async (req: Request, res: Response) => {
    const gemini = getGeminiClient();
    if (!gemini) {
      res.status(503).json({
        code: 'AI_SERVER_UNCONFIGURED',
        error: 'Suara asisten menggunakan sintesis perangkat lokal.',
      });
      return;
    }
    const ai = gemini.ttsClient;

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
      const cleanAuthor = String(body.user || u.name || 'Tamu Atelier').replace(/^@/, '').slice(0, 80);
      const saved = await saveUserComment({
        commentKey: String(body.id || `c-${Date.now()}`).slice(0, 80),
        showcaseKey,
        userUid: u.uid,
        authorName: cleanAuthor,
        timeLabel: String(body.time || 'Baru saja').slice(0, 40),
        text,
      });
      await appendAdminNotifications([
        {
          id: `notif-comment-${saved.commentKey}`,
          type: 'comment',
          title: 'Komentar Baru',
          message: `@${cleanAuthor} pada ${showcaseKey}: "${text.slice(0, 110)}"`,
          actor: `@${cleanAuthor}`,
          refId: saved.commentKey,
          targetTab: 'komentar',
        },
      ]);
      res.json({ comment: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan komentar.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/comments/submit', async (req: Request, res: Response) => {
    const body = req.body as {
      id?: string;
      showcaseKey?: string;
      user?: string;
      time?: string;
      text?: string;
    };
    const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 600) : '';
    const showcaseKey = typeof body?.showcaseKey === 'string' ? body.showcaseKey.trim().slice(0, 80) : '';
    const cleanUser =
      typeof body?.user === 'string' && body.user.trim()
        ? body.user.trim().replace(/^@/, '').slice(0, 80)
        : 'tamu_atelier';

    if (!text || !showcaseKey) {
      res.status(400).json({ error: 'Isi komentar dan target showcase wajib diisi.' });
      return;
    }

    const commentId = String(body.id || `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`).slice(0, 80);
    const timeLabel = String(body.time || 'Baru saja').slice(0, 40);

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingPublicComments =
        existingPublic.publicComments && typeof existingPublic.publicComments === 'object'
          ? (existingPublic.publicComments as Record<string, Array<{ id: string; user: string; time: string; text: string }>>)
          : {};
      const currentList = Array.isArray(existingPublicComments[showcaseKey])
        ? existingPublicComments[showcaseKey]
        : [];
      const nextList = [
        { id: commentId, user: cleanUser, time: timeLabel, text },
        ...currentList.filter((c) => c.id !== commentId),
      ].slice(0, 60);

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        publicComments: {
          ...existingPublicComments,
          [showcaseKey]: nextList,
        },
      });

      await appendAdminNotifications([
        {
          id: `notif-comment-${commentId}`,
          type: 'comment',
          title: 'Komentar Baru',
          message: `@${cleanUser} pada ${showcaseKey}: "${text.slice(0, 110)}"`,
          actor: `@${cleanUser}`,
          refId: commentId,
          targetTab: 'komentar',
        },
      ]);

      res.json({ ok: true, id: commentId });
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

  // ---------------- Public Store Catalog & Settings Hydration ----------------
  app.get('/api/store/public', async (_req: Request, res: Response) => {
    try {
      const [publicCatalog, authRec] = await Promise.all([
        getStoreSnapshot('public_catalog'),
        getStoreSnapshot('admin_auth'),
      ]);

      const safeAdminMeta = authRec
        ? {
            displayName: typeof authRec.displayName === 'string' ? authRec.displayName : 'Aurelia Bunawan',
            email: typeof authRec.email === 'string' ? authRec.email : 'admin@aurelia.id',
            role: typeof authRec.role === 'string' ? authRec.role : 'Owner & Kurator Utama',
            avatarUrl: typeof authRec.avatarUrl === 'string' ? authRec.avatarUrl : '',
            isDefaultPassword: Boolean(authRec.isDefaultPassword),
          }
        : null;

      res.json({
        catalog: publicCatalog,
        adminMeta: safeAdminMeta,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat data toko.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/orders/submit', async (req: Request, res: Response) => {
    const body = req.body as {
      id?: string;
      status?: string;
      orderType?: string;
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

    if (!body?.id || !body?.name || !Array.isArray(body.items) || typeof body.total !== 'number') {
      res.status(400).json({ error: 'Data pesanan tidak lengkap.' });
      return;
    }

    const orderType: 'cart' | 'booking' | 'jastip' =
      body.orderType === 'booking' ? 'booking' : body.orderType === 'jastip' ? 'jastip' : 'cart';

    try {
      const sanitizedOrder = {
        id: String(body.id).slice(0, 64),
        status: body.status === 'Lunas' ? 'Lunas' : 'Booking',
        orderType,
        name: String(body.name).slice(0, 120),
        wa: String(body.wa || '').slice(0, 40),
        email: String(body.email || '').slice(0, 120),
        address: String(body.address || '').slice(0, 400),
        payment: String(body.payment || 'Transfer Bank').slice(0, 60),
        proof: String(body.proof || 'bukti_bayar.jpg').slice(0, 200),
        total: Math.max(0, Math.round(body.total)),
        items: body.items.slice(0, 40).map((it) => String(it).slice(0, 200)),
        createdAt: String(body.createdAt || 'Baru saja').slice(0, 60),
      };

      const existingPrivate = (await getStoreSnapshot('admin_private')) || {};
      const existingOrders = Array.isArray(existingPrivate.orders)
        ? (existingPrivate.orders as Array<{ id?: string }>)
        : [];
      const nextPrivateOrders = [
        sanitizedOrder,
        ...existingOrders.filter((o) => o.id !== sanitizedOrder.id),
      ].slice(0, 300);

      await upsertStoreSnapshot('admin_private', {
        ...existingPrivate,
        orders: nextPrivateOrders,
      });

      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingQueue = Array.isArray(existingPublic.publicOrders)
        ? (existingPublic.publicOrders as Array<{ id?: string }>)
        : [];
      const publicSummary = {
        id: sanitizedOrder.id,
        status: sanitizedOrder.status,
        orderType: sanitizedOrder.orderType,
        name: sanitizedOrder.name,
        items: sanitizedOrder.items,
        createdAt: sanitizedOrder.createdAt,
      };
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        publicOrders: [publicSummary, ...existingQueue.filter((o) => o.id !== sanitizedOrder.id)].slice(
          0,
          150
        ),
      });

      const totalLabel = formatRpServer(sanitizedOrder.total);
      const firstItem = sanitizedOrder.items[0] || 'Pesanan Bunawan Atelier';
      const notifEntries: Array<Omit<ServerAdminNotificationItem, 'createdAt' | 'timestamp' | 'read'>> = [
        orderType === 'booking'
          ? {
              id: `notif-booking-${sanitizedOrder.id}`,
              type: 'booking',
              title: 'Booking Baru',
              message: `${sanitizedOrder.name} menjadwalkan ${firstItem} (${sanitizedOrder.id})`,
              actor: sanitizedOrder.name,
              refId: sanitizedOrder.id,
              targetTab: 'orders',
            }
          : {
              id: `notif-order-${sanitizedOrder.id}`,
              type: 'order',
              title: orderType === 'jastip' ? 'Pemesanan Jastip Baru' : 'Pemesanan Baru',
              message: `${sanitizedOrder.name} memesan ${firstItem} · ${totalLabel} (${sanitizedOrder.id})`,
              actor: sanitizedOrder.name,
              refId: sanitizedOrder.id,
              targetTab: 'orders',
            },
        {
          id: `notif-payment-${sanitizedOrder.id}`,
          type: 'payment',
          title: 'Pembayaran Baru',
          message: `Bukti ${sanitizedOrder.payment} (${totalLabel}) dari ${sanitizedOrder.name} · ${sanitizedOrder.proof}`,
          actor: sanitizedOrder.name,
          refId: sanitizedOrder.id,
          targetTab: 'orders',
        },
      ];
      await appendAdminNotifications(notifEntries);

      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan pesanan.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/app-requests/submit', async (req: Request, res: Response) => {
    const body = req.body as {
      id?: string;
      clientName?: string;
      brandName?: string;
      whatsapp?: string;
      email?: string;
      businessType?: string;
      packageChoice?: string;
      notes?: string;
    };

    const clientName = typeof body?.clientName === 'string' ? body.clientName.trim().slice(0, 120) : '';
    const brandName = typeof body?.brandName === 'string' ? body.brandName.trim().slice(0, 120) : '';
    const whatsapp = typeof body?.whatsapp === 'string' ? body.whatsapp.trim().slice(0, 40) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().slice(0, 120) : '';
    const businessType =
      typeof body?.businessType === 'string' && body.businessType.trim()
        ? body.businessType.trim().slice(0, 80)
        : 'Fashion & Personal Brand';
    const packageChoice =
      typeof body?.packageChoice === 'string' && body.packageChoice.trim()
        ? body.packageChoice.trim().slice(0, 80)
        : 'Personal Branding Apps Pro';
    const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 800) : '';

    if (!clientName || !brandName || !whatsapp || !email) {
      res.status(400).json({ error: 'Nama klien, nama brand, WhatsApp, dan email wajib diisi.' });
      return;
    }

    const reqId =
      typeof body?.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 64)
        : `REQ-APP-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;

    const createdAt = `${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })} · ${formatTimeLabelServer()}`;

    const entry: ServerAppPurchaseRequest = {
      id: reqId,
      status: 'Baru',
      clientName,
      brandName,
      whatsapp,
      email,
      businessType,
      packageChoice,
      notes,
      createdAt,
    };

    try {
      const existing = await listAppRequests();
      const updated = [entry, ...existing.filter((r) => r.id !== entry.id)].slice(0, 200);
      await upsertStoreSnapshot('admin_app_requests', { items: updated });

      await appendAdminNotifications([
        {
          id: `notif-app-req-${entry.id}`,
          type: 'app_request',
          title: 'Request Pembelian Aplikasi',
          message: `${entry.brandName} · ${entry.clientName} (${entry.packageChoice}) · WA ${entry.whatsapp}`,
          actor: entry.clientName,
          refId: entry.id,
          targetTab: 'apk-apps',
        },
      ]);

      res.json({ ok: true, request: entry });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mengirim request pembelian aplikasi.';
      res.status(500).json({ error: msg });
    }
  });

  // ---------------- Authenticated Admin Persistence Routes ----------------
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const body = req.body as { identifier?: string; password?: string };
    const cleanId = typeof body?.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!cleanId || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }

    try {
      const record = await getOrSeedAdminAuthRecord();
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      const emailMatches = cleanId === record.email.trim().toLowerCase();
      const passMatches = envPasscode
        ? password === envPasscode
        : verifyScryptPassword(password, record.scryptSalt, record.scryptHash);

      if (!emailMatches || !passMatches) {
        res.status(401).json({ error: 'Email atau kata sandi admin tidak sesuai.' });
        return;
      }

      const token = signAdminSessionToken(record.email);
      res.json({
        token,
        adminMeta: {
          displayName: record.displayName,
          email: record.email,
          role: record.role,
          avatarUrl: record.avatarUrl,
          isDefaultPassword: record.isDefaultPassword,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memverifikasi login admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/bootstrap', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    try {
      const [publicCatalog, adminPrivate, authRec, adminNotifications, appRequests] =
        await Promise.all([
          getStoreSnapshot('public_catalog'),
          getStoreSnapshot('admin_private'),
          getOrSeedAdminAuthRecord(),
          listAdminNotifications(),
          listAppRequests(),
        ]);
      res.json({
        publicCatalog,
        adminPrivate,
        adminNotifications,
        appRequests,
        adminMeta: {
          displayName: authRec.displayName,
          email: authRec.email,
          role: authRec.role,
          avatarUrl: authRec.avatarUrl,
          isDefaultPassword: authRec.isDefaultPassword,
        },
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat data admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/app-requests', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    try {
      const appRequests = await listAppRequests();
      res.json({ appRequests });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat request pembelian aplikasi.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/admin/app-requests/:id', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    const targetId = String(req.params.id || '').trim().slice(0, 64);
    const rawStatus = (req.body as { status?: string })?.status;
    const status: ServerAppRequestStatus =
      rawStatus === 'Diproses' ? 'Diproses' : rawStatus === 'Selesai' ? 'Selesai' : 'Baru';

    if (!targetId) {
      res.status(400).json({ error: 'ID request tidak valid.' });
      return;
    }
    try {
      const existing = await listAppRequests();
      const updated = existing.map((item) =>
        item.id === targetId ? { ...item, status } : item
      );
      await upsertStoreSnapshot('admin_app_requests', { items: updated });
      res.json({ appRequests: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui status request.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/app-requests/:id', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    const targetId = String(req.params.id || '').trim().slice(0, 64);
    if (!targetId) {
      res.status(400).json({ error: 'ID request tidak valid.' });
      return;
    }
    try {
      const existing = await listAppRequests();
      const updated = existing.filter((item) => item.id !== targetId);
      await upsertStoreSnapshot('admin_app_requests', { items: updated });
      res.json({ appRequests: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus request klien.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/notifications', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    try {
      const notifications = await listAdminNotifications();
      res.json({ notifications });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat notifikasi admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/notifications/read', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    const body = req.body as { ids?: string[]; all?: boolean };
    try {
      const existing = await listAdminNotifications();
      const idSet = new Set(Array.isArray(body?.ids) ? body.ids.map(String) : []);
      const updated = existing.map((item) =>
        body?.all || idSet.has(item.id) ? { ...item, read: true } : item
      );
      await upsertStoreSnapshot('admin_notifications', { items: updated });
      res.json({ notifications: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui notifikasi admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/notifications', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    const mode = req.query.mode === 'all' ? 'all' : 'read';
    try {
      const existing = await listAdminNotifications();
      const updated = mode === 'all' ? [] : existing.filter((item) => !item.read);
      await upsertStoreSnapshot('admin_notifications', { items: updated });
      res.json({ notifications: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membersihkan notifikasi admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/admin/store-sync', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }

    const body = req.body as {
      publicCatalog?: Record<string, unknown>;
      adminPrivate?: Record<string, unknown>;
      adminMeta?: {
        displayName?: string;
        email?: string;
        role?: string;
        avatarUrl?: string;
      };
    };

    try {
      if (body.publicCatalog && typeof body.publicCatalog === 'object') {
        const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
        const nextPublic: Record<string, unknown> = { ...body.publicCatalog };
        if (nextPublic.apkSettings && typeof nextPublic.apkSettings === 'object') {
          const rawApk = nextPublic.apkSettings as Record<string, unknown>;
          nextPublic.apkSettings = {
            ...rawApk,
            apkUrl: sanitizeSafeHttpUrl(rawApk.apkUrl),
          };
        }
        if (existingPublic.publicComments && !nextPublic.publicComments) {
          nextPublic.publicComments = existingPublic.publicComments;
        }
        await upsertStoreSnapshot('public_catalog', nextPublic);
      }
      if (body.adminPrivate && typeof body.adminPrivate === 'object') {
        await upsertStoreSnapshot('admin_private', body.adminPrivate);
      }
      if (body.adminMeta && typeof body.adminMeta === 'object') {
        const currentAuth = await getOrSeedAdminAuthRecord();
        const nextAuth: AdminAuthRecord = {
          ...currentAuth,
          displayName:
            typeof body.adminMeta.displayName === 'string' && body.adminMeta.displayName.trim()
              ? body.adminMeta.displayName.trim().slice(0, 80)
              : currentAuth.displayName,
          email:
            typeof body.adminMeta.email === 'string' && body.adminMeta.email.trim()
              ? body.adminMeta.email.trim().slice(0, 120)
              : currentAuth.email,
          role:
            typeof body.adminMeta.role === 'string' && body.adminMeta.role.trim()
              ? body.adminMeta.role.trim().slice(0, 80)
              : currentAuth.role,
          avatarUrl:
            typeof body.adminMeta.avatarUrl === 'string'
              ? body.adminMeta.avatarUrl
              : currentAuth.avatarUrl,
        };
        await upsertStoreSnapshot('admin_auth', nextAuth as unknown as Record<string, unknown>);
      }
      res.json({ ok: true, savedAt: new Date().toISOString() });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan pengaturan admin.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/change-password', async (req: Request, res: Response) => {
    const adminEmail = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminEmail) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }

    const body = req.body as { currentPassword?: string; newPassword?: string };
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword || newPassword.length < 6 || newPassword === currentPassword) {
      res.status(400).json({
        error:
          'Kata sandi baru minimal 6 karakter, berbeda dari kata sandi lama, dan kata sandi saat ini wajib diisi.',
      });
      return;
    }

    try {
      const record = await getOrSeedAdminAuthRecord();
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      const matchesCurrent = envPasscode
        ? currentPassword === envPasscode
        : verifyScryptPassword(currentPassword, record.scryptSalt, record.scryptHash);

      if (!matchesCurrent) {
        res.status(403).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }

      const { salt, hash } = hashScryptPassword(newPassword);
      const updated: AdminAuthRecord = {
        ...record,
        scryptSalt: salt,
        scryptHash: hash,
        isDefaultPassword: false,
      };
      await upsertStoreSnapshot('admin_auth', updated as unknown as Record<string, unknown>);
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui kata sandi admin.';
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
    const gemini = getGeminiClient();
    if (!gemini) {
      clientWs.send(
        JSON.stringify({
          error: 'Layanan Live Voice dua arah sedang tidak tersedia di server saat ini.',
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
        }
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
