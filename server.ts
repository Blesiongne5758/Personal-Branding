import 'dotenv/config';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import compression from 'compression';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  appendAiChatMessages,
  clearUserAiChatMessages,
  deleteCommentByKey,
  deleteStoreSnapshot,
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
import {
  buildStrictStylistInstruction,
  checkOffTopicGuard,
  generateBuiltinFreeStylistReply,
  type PublicCatalogSnapshot,
  type StylistAgentRole,
} from './src/lib/stylistChatEngine.ts';
import {
  buildAgentCharacterPromptBlock,
  buildAgentVoiceStyleHint,
  normalizeAiAgentProfiles,
} from './src/lib/aiAgentProfiles.ts';
import {
  buildProductDeepLink,
  buildWhatsAppFallbackReply,
  buildWhatsAppSystemPrompt,
  computeComplaintReportSummary,
  computeWaShippingFee,
  DEFAULT_WHATSAPP_SETTINGS,
  detectComplaintFromText,
  extractCustomerNameFromText,
  extractWaActionsFromReply,
  extractWaCatalogProducts,
  extractWaPaymentInfo,
  extractWaShippingCouriers,
  extractWaShippingSettings,
  formatComplaintTicketMessage,
  formatOrderReceiptMessage,
  formatRpId,
  normalizeWaPhone,
  sanitizeCustomerName,
  sanitizeProofImageDataUrl,
  sanitizePublicBaseUrl,
  toProductRecommendation,
  type WaParsedAction,
} from './src/lib/whatsappBalqisEngine.ts';
import {
  buildGatewayAuthHeaders,
  buildGatewayEndpoints,
  extractQrFromGatewayJson,
  isSameGatewayOrigin,
  normalizeGatewayProvider,
  normalizeGatewayQrPayload,
  normalizeGatewaySessionState,
  parseAnyGatewayWebhookPayload,
  sanitizeGatewaySessionName,
  validateGatewayBaseUrl,
  type ParsedGatewayInboundEvent,
} from './src/lib/whatsappQrGateway.ts';
import type {
  WhatsAppComplaintCategory,
  WhatsAppComplaintPriority,
  WhatsAppComplaintStatus,
  WhatsAppComplaintTicket,
  WhatsAppConversation,
  WhatsAppCustomerRecord,
  WhatsAppEnvStatus,
  WhatsAppGatewayProvider,
  WhatsAppGatewayStatusPayload,
  WhatsAppMessage,
  WhatsAppPaymentProof,
  WhatsAppProductRecommendation,
  WhatsAppSettings,
} from './src/types/atelier.ts';
import {
  fetchExternalFashionResearch,
  parseDirectGpsCoordinates,
  searchExternalGeocode,
  searchExternalYouTube,
  shouldPerformExternalFashionSearch,
} from './src/lib/externalFashionSearch.ts';
import {
  buildSalesKnowledgePromptBlock,
  buildUnifiedCatalogFromSnapshots,
  parseSalesCriteriaFromConversation,
  searchAndMatchBunawanProducts,
} from './src/lib/bunawanProductKnowledge.ts';
import { moderateCommentByBalqis } from './src/utils/commentModeration.ts';
import {
  cleanSpeechText,
  detectBalqisSpeechMood,
  getTtsStyleForMood,
  type BalqisSpeechMood,
} from './src/utils/speechTextNormalizer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const cliPortIdx = process.argv.indexOf('--port');
const cliPort = cliPortIdx !== -1 ? Number(process.argv[cliPortIdx + 1]) : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

function resolveFreeGeminiModel(requested?: unknown): 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' {
  if (requested === 'gemini-3.5-flash-lite' || requested === 'gemini-3.1-flash-lite') {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-4-hydrogen';
}

const aiChatRateBuckets = new Map<string, number[]>();
const AI_CHAT_RATE_WINDOW_MS = 60_000;
const AI_CHAT_MAX_REQ_PER_MIN = 30;

function checkAiChatRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const prev = (aiChatRateBuckets.get(ipKey) || []).filter(
    (ts) => now - ts < AI_CHAT_RATE_WINDOW_MS
  );
  if (prev.length >= AI_CHAT_MAX_REQ_PER_MIN) {
    aiChatRateBuckets.set(ipKey, prev);
    return false;
  }
  prev.push(now);
  aiChatRateBuckets.set(ipKey, prev);
  if (aiChatRateBuckets.size > 1000) {
    for (const [k, list] of aiChatRateBuckets.entries()) {
      if (list.every((ts) => now - ts >= AI_CHAT_RATE_WINDOW_MS)) {
        aiChatRateBuckets.delete(k);
      }
    }
  }
  return true;
}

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

function cleanSecretKey(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw
    .trim()
    .replace(/^Bearer\s+/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!cleaned || /^(MY_|YOUR_|undefined|null|none)/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

interface CachedGeminiBundle {
  cacheKey: string;
  client: GoogleGenAI;
  ttsClient: GoogleGenAI;
  liveClient: GoogleGenAI;
  mode: 'key' | 'vertex-adc';
}

let cachedGeminiBundle: CachedGeminiBundle | null = null;

function getGeminiClient(): {
  client: GoogleGenAI;
  ttsClient: GoogleGenAI;
  liveClient: GoogleGenAI;
  mode: 'key' | 'vertex-adc';
} | null {
  const apiKey =
    cleanSecretKey(process.env.GEMINI_API_KEY) || cleanSecretKey(process.env.GOOGLE_API_KEY);
  if (apiKey) {
    if (cachedGeminiBundle?.mode === 'key' && cachedGeminiBundle.cacheKey === apiKey) {
      return cachedGeminiBundle;
    }
    const httpOptions = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    const v1betaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions,
    });
    cachedGeminiBundle = {
      cacheKey: apiKey,
      mode: 'key',
      client: new GoogleGenAI({
        apiKey,
        httpOptions,
      }),
      ttsClient: v1betaClient,
      liveClient: v1betaClient,
    };
    return cachedGeminiBundle;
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
    const cacheKey = `vertex:${project}:${location}`;
    if (cachedGeminiBundle?.mode === 'vertex-adc' && cachedGeminiBundle.cacheKey === cacheKey) {
      return cachedGeminiBundle;
    }
    const httpOptions = {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    };
    const v1betaVertex = new GoogleGenAI({
      vertexai: true,
      project,
      location,
      apiVersion: 'v1beta',
      httpOptions,
    });
    cachedGeminiBundle = {
      cacheKey,
      mode: 'vertex-adc',
      client: new GoogleGenAI({
        vertexai: true,
        project,
        location,
        httpOptions,
      }),
      ttsClient: v1betaVertex,
      liveClient: v1betaVertex,
    };
    return cachedGeminiBundle;
  }

  return null;
}

let geminiChatQuotaCooldownUntil = 0;
let geminiTtsQuotaCooldownUntil = 0;
let geminiFlashTtsCooldownUntil = 0;
const GEMINI_CHAT_QUOTA_COOLDOWN_MS = 18_000;
const GEMINI_TTS_QUOTA_COOLDOWN_MS = 18_000;
const GEMINI_FLASH_TTS_COOLDOWN_MS = 10 * 60_000;

const EXTERNAL_MODEL_COOLDOWN_MAP = new Map<string, number>();
const EXTERNAL_PROVIDER_QUOTA_COOLDOWN_MS = 45_000;
const EXTERNAL_PROVIDER_AUTH_COOLDOWN_MS = 5 * 60_000;

interface ServerTtsCacheEntry {
  audioBase64: string;
  mimeType: string;
  modelUsed: string;
  voiceName: string;
  ts: number;
}
const SERVER_TTS_CACHE = new Map<string, ServerTtsCacheEntry>();
const SERVER_TTS_CACHE_MAX = 64;
const SERVER_TTS_CACHE_TTL_MS = 20 * 60_000;
const SERVER_INFLIGHT_TTS = new Map<string, Promise<ServerTtsCacheEntry>>();

let cachedFallbackCatalog: { snapshot: PublicCatalogSnapshot | null; expiresAt: number } | null = null;
const FALLBACK_CATALOG_TTL_MS = 15_000;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`DEADLINE_EXCEEDED: ${label} timed out after ${ms}ms`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getCachedPublicCatalogSnapshot(): Promise<PublicCatalogSnapshot | null> {
  if (cachedFallbackCatalog && Date.now() < cachedFallbackCatalog.expiresAt) {
    return cachedFallbackCatalog.snapshot;
  }
  const snapshot = (await getStoreSnapshot('public_catalog').catch(
    () => null
  )) as PublicCatalogSnapshot | null;
  cachedFallbackCatalog = { snapshot, expiresAt: Date.now() + FALLBACK_CATALOG_TTL_MS };
  return snapshot;
}

function isGeminiStrictQuotaError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('limit exceeded')
  );
}

function isGeminiQuotaOrTransientError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    isGeminiStrictQuotaError(lower) ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('capacity') ||
    lower.includes('deadline') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed')
  );
}

function isTransientGeminiError(message: string): boolean {
  return isGeminiQuotaOrTransientError(message);
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      if (attempt >= maxRetries || !isTransientGeminiError(msg)) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function mapGeminiErrorStatus(message: string): { status: number; userMessage: string } {
  const lower = message.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 503,
      userMessage:
        'Akses Gemini API belum aktif atau kunci API di Settings > Secrets belum valid.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      userMessage:
        'Layanan suara dan AI sedang cukup padat. Mohon tunggu beberapa detik lalu coba kembali.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      userMessage: 'Model Gemini yang dipilih tidak ditemukan. Pilih model gratis aktif pada pengaturan Admin.',
    };
  }
  return {
    status: 500,
    userMessage: `Gagal memproses permintaan AI: ${message}`,
  };
}

interface ExternalProviderCallResult {
  reply: string;
  modelUsed: string;
  engineTier: 'openrouter' | 'xai-grok' | 'groq';
  engineProvider: string;
}

function extractOpenAiReplyText(choice?: {
  message?: {
    content?: string | Array<{ type?: string; text?: string }>;
  };
}): string {
  const rawContent = choice?.message?.content;
  if (typeof rawContent === 'string') return rawContent.trim();
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join(' ')
      .trim();
  }
  return '';
}

async function callOpenAiCompatibleChatProvider(params: {
  providerLabel: string;
  engineTier: 'openrouter' | 'xai-grok' | 'groq';
  endpoint: string;
  apiKey: string;
  models: string[];
  systemInstruction: string;
  messages: IncomingChatMessage[];
  extraHeaders?: Record<string, string>;
  timeoutMs?: number;
  maxModels?: number;
}): Promise<ExternalProviderCallResult | null> {
  const uniqueModels = Array.from(new Set(params.models.map((m) => m.trim()).filter(Boolean)));
  const candidates = uniqueModels.slice(0, params.maxModels ?? 3);
  const now = Date.now();
  const providerCooldownKey = `provider:${params.engineTier}`;
  if ((EXTERNAL_MODEL_COOLDOWN_MAP.get(providerCooldownKey) || 0) > now) {
    return null;
  }

  for (const model of candidates) {
    const modelCooldownKey = `${params.engineTier}:${model}`;
    if ((EXTERNAL_MODEL_COOLDOWN_MAP.get(modelCooldownKey) || 0) > Date.now()) {
      continue;
    }
    try {
      const apiRes = await fetch(params.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
          ...(params.extraHeaders || {}),
        },
        signal: AbortSignal.timeout(params.timeoutMs ?? 7_500),
        body: JSON.stringify({
          model,
          temperature: 0.8,
          max_tokens: 900,
          messages: [
            { role: 'system', content: params.systemInstruction },
            ...params.messages.map((m) => ({
              role: m.role,
              content: m.text.trim().slice(0, 1800),
            })),
          ],
        }),
      });
      const json = (await apiRes.json().catch(() => ({}))) as {
        choices?: Array<{
          message?: { content?: string | Array<{ type?: string; text?: string }> };
        }>;
        error?: { message?: string };
      };
      const reply = extractOpenAiReplyText(json?.choices?.[0]);
      if (apiRes.ok && reply) {
        EXTERNAL_MODEL_COOLDOWN_MAP.delete(modelCooldownKey);
        EXTERNAL_MODEL_COOLDOWN_MAP.delete(providerCooldownKey);
        return {
          reply,
          modelUsed: model,
          engineTier: params.engineTier,
          engineProvider: params.providerLabel,
        };
      }
      console.warn(
        `[AI Stylist][${params.providerLabel}:${model}] HTTP ${apiRes.status}:`,
        json?.error?.message || 'empty response'
      );
      if (apiRes.status === 401 || apiRes.status === 403) {
        EXTERNAL_MODEL_COOLDOWN_MAP.set(
          providerCooldownKey,
          Date.now() + EXTERNAL_PROVIDER_AUTH_COOLDOWN_MS
        );
        break;
      }
      if (apiRes.status === 429 || apiRes.status === 404 || apiRes.status >= 500) {
        EXTERNAL_MODEL_COOLDOWN_MAP.set(
          modelCooldownKey,
          Date.now() + EXTERNAL_PROVIDER_QUOTA_COOLDOWN_MS
        );
      }
    } catch (err: unknown) {
      EXTERNAL_MODEL_COOLDOWN_MAP.set(
        modelCooldownKey,
        Date.now() + EXTERNAL_PROVIDER_QUOTA_COOLDOWN_MS
      );
      console.warn(
        `[AI Stylist][${params.providerLabel}:${model}] network error:`,
        err instanceof Error ? err.message : 'unknown'
      );
    }
  }
  return null;
}

function buildSystemInstruction(
  settings: IncomingAiSettings,
  catalogSummary?: string,
  agentRole: StylistAgentRole = 'stylist'
): string {
  const base = buildStrictStylistInstruction(settings, catalogSummary, agentRole);
  const jakartaDate = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
  const personaDisplay = agentRole === 'customer-care' ? 'BALQIS (AI Sales Agent)' : (settings.assistantName?.trim() || 'BUNA');
  return `${base}\n\n[ADAPTASI SUARA & GAYA BICARA ELEGAN UNTUK SEMUA ENGINE AI]\nApa pun mesin AI yang aktif (Google Gemini, OpenRouter, xAI Grok, Groq), WAJIB tampilkan kepribadian ${personaDisplay} yang ELEGAN, SOPAN, JENAKA, PINTAR MENGHIBUR, dan HANGAT seperti host butik kelas atas: NONAKTIFKAN total gaya manja, ngambek, kekanak-kanakan, atau genit. Gunakan bahasa Indonesia lisan yang anggun, santun, cerdas, namun tetap santai dan menyenangkan; selipkan humor cerdas dan tawa ringan yang berkelas ("haha", "hehe" seperlunya secara alami—JANGAN pernah menulis ekspresi dalam kurung/bintang seperti "(tertawa)", "*senyum*", "[laugh]", jangan pakai emotikon teks seperti ":)" atau ":D", dan hindari tanda baca aneh seperti "/", ":", ";", atau "..." berlebih agar saat disuarakan tidak pernah terdengar menyebut nama tanda baca!). Ikuti setiap perubahan tema, produk, jadwal jastip, peta (Map Lunea), TV/playlist, dan agenda di [Data Toko Live Bunawan Atelier].\n\n[PERAN HOSPITALITY UTAMA]\nSelalu melayani dengan kelembutan, kesabaran, dan perhatian tulus. Prioritaskan mendengarkan pengguna terlebih dahulu, jangan memotong atau terburu-buru menyimpulkan bila maksud pengguna belum lengkap, serta persilakan dengan ramah untuk melanjutkan pembicaraan.\n\n[KONTEKS WAKTU SAAT INI]\nTanggal hari ini (WIB): ${jakartaDate}. Jika membahas film layar lebar Indonesia yang sedang tayang, berita viral, cuaca, kurs, atau gosip lokal terbaru, prioritaskan informasi terkini sesuai tanggal ini dan data riset eksternal yang disematkan.`;
}

let ADMIN_TOKEN_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
let adminTokenSecretLoaded = Boolean(process.env.ADMIN_SESSION_SECRET?.trim());

const ADMIN_SESSION_COOKIE_NAME = 'bunawan_admin_session';
const ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365 * 10; // 10 years — stays active until explicit logout

async function ensureAdminTokenSecret(): Promise<string> {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) {
    ADMIN_TOKEN_SECRET = envSecret;
    adminTokenSecretLoaded = true;
    return ADMIN_TOKEN_SECRET;
  }
  if (adminTokenSecretLoaded) return ADMIN_TOKEN_SECRET;
  try {
    const stored = (await getStoreSnapshot('admin_session_secret')) as { secret?: unknown } | null;
    if (stored && typeof stored.secret === 'string' && stored.secret.length >= 32) {
      ADMIN_TOKEN_SECRET = stored.secret;
      adminTokenSecretLoaded = true;
      return ADMIN_TOKEN_SECRET;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await upsertStoreSnapshot('admin_session_secret', {
      secret: generated,
      createdAt: new Date().toISOString(),
    });
    ADMIN_TOKEN_SECRET = generated;
    adminTokenSecretLoaded = true;
    return ADMIN_TOKEN_SECRET;
  } catch {
    return ADMIN_TOKEN_SECRET;
  }
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const val = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

function buildAdminSessionCookieHeader(value: string, maxAgeSeconds: number): string {
  const expires = maxAgeSeconds <= 0 ? 'Thu, 01 Jan 1970 00:00:00 GMT' : new Date(Date.now() + maxAgeSeconds * 1000).toUTCString();
  return `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=${Math.max(0, maxAgeSeconds)}; Expires=${expires}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function setAdminSessionCookie(res: Response, token: string): void {
  res.append('Set-Cookie', buildAdminSessionCookieHeader(token, ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS));
}

function clearAdminSessionCookie(res: Response): void {
  res.append('Set-Cookie', buildAdminSessionCookieHeader('', 0));
}

function isTrustedCookieMutation(req: Request): boolean {
  const xrw = req.headers['x-requested-with'];
  if (typeof xrw === 'string' && xrw === 'BunawanAdmin') {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !origin.trim()) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const rawHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : req.headers.host) || '';
    return Boolean(rawHost && originHost === rawHost.toLowerCase());
  } catch {
    return false;
  }
}

type ServerAdminTab =
  | 'notifications'
  | 'analytics'
  | 'sales-report'
  | 'orders'
  | 'whatsapp'
  | 'products'
  | 'branches'
  | 'shipping'
  | 'mitra'
  | 'kasir-qr'
  | 'marketing'
  | 'preloved'
  | 'jastip'
  | 'movies'
  | 'diary'
  | 'calendar'
  | 'payment'
  | 'integrations'
  | 'apk-apps'
  | 'ai'
  | 'theme'
  | 'team'
  | 'profile';

type ServerJobDeskKey =
  | 'owner'
  | 'cashier'
  | 'marketing'
  | 'finance-orders'
  | 'catalog-curator'
  | 'content-media'
  | 'jastip-ops'
  | 'custom';

const ALL_OWNER_TABS: ServerAdminTab[] = [
  'notifications',
  'analytics',
  'sales-report',
  'orders',
  'whatsapp',
  'products',
  'branches',
  'shipping',
  'mitra',
  'kasir-qr',
  'marketing',
  'preloved',
  'jastip',
  'movies',
  'diary',
  'calendar',
  'payment',
  'integrations',
  'apk-apps',
  'ai',
  'theme',
  'team',
  'profile',
];

const STAFF_ASSIGNABLE_TABS: ReadonlySet<ServerAdminTab> = new Set([
  'notifications',
  'analytics',
  'sales-report',
  'orders',
  'whatsapp',
  'products',
  'branches',
  'shipping',
  'mitra',
  'kasir-qr',
  'marketing',
  'preloved',
  'jastip',
  'movies',
  'diary',
  'calendar',
  'payment',
  'integrations',
  'apk-apps',
  'ai',
  'theme',
  'profile',
]);

const VALID_JOB_DESK_KEYS: ReadonlySet<Exclude<ServerJobDeskKey, 'owner'>> = new Set([
  'cashier',
  'marketing',
  'finance-orders',
  'catalog-curator',
  'content-media',
  'jastip-ops',
  'custom',
]);

interface AdminAuthRecord {
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string;
  scryptSalt: string;
  scryptHash: string;
  isDefaultPassword: boolean;
  passwordOverridden?: boolean;
  tokenVersion?: number;
}

interface ServerStaffAccount {
  id: string;
  displayName: string;
  email: string;
  jobDeskKey: Exclude<ServerJobDeskKey, 'owner'>;
  jobDeskTitle: string;
  jobDeskSummary: string;
  allowedTabs: Exclude<ServerAdminTab, 'team'>[];
  assignedBranchId?: string;
  active: boolean;
  scryptSalt: string;
  scryptHash: string;
  tokenVersion?: number;
  createdAt: string;
  updatedAt: string;
}

interface AdminSessionContext {
  accountType: 'owner' | 'staff';
  staffId?: string;
  email: string;
  displayName: string;
  role: string;
  jobDeskKey: ServerJobDeskKey;
  jobDeskSummary: string;
  allowedTabs: ServerAdminTab[];
  assignedBranchId?: string;
  tokenVersion?: number;
}

function sanitizeAllowedStaffTabs(rawTabs: unknown): Exclude<ServerAdminTab, 'team'>[] {
  const list = Array.isArray(rawTabs) ? rawTabs : [];
  const valid = list.filter(
    (t): t is Exclude<ServerAdminTab, 'team'> =>
      typeof t === 'string' && t !== 'team' && STAFF_ASSIGNABLE_TABS.has(t as ServerAdminTab)
  );
  if (!valid.includes('profile')) valid.push('profile');
  if (valid.length === 1 && valid[0] === 'profile') valid.unshift('notifications');
  return Array.from(new Set(valid));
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

function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyOwnerPasswordMatches(password: string, record: AdminAuthRecord): boolean {
  if (record.passwordOverridden) {
    return verifyScryptPassword(password, record.scryptSalt, record.scryptHash);
  }
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    return timingSafeEqualString(password, envPasscode);
  }
  return verifyScryptPassword(password, record.scryptSalt, record.scryptHash);
}

let cachedOwnerAuthRecord: { record: AdminAuthRecord; expiresAt: number } | null = null;
const OWNER_AUTH_CACHE_TTL_MS = 4_000;

function signAdminSessionToken(session: AdminSessionContext): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: session.email,
      role: 'admin',
      accountType: session.accountType,
      staffId: session.staffId,
      displayName: session.displayName,
      roleTitle: session.role,
      jobDeskKey: session.jobDeskKey,
      jobDeskSummary: session.jobDeskSummary,
      allowedTabs: session.allowedTabs,
      assignedBranchId: session.assignedBranchId,
      tv: typeof session.tokenVersion === 'number' ? session.tokenVersion : 0,
      persistent: true,
      iat: Date.now(),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token: string): AdminSessionContext | null {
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
      accountType?: 'owner' | 'staff';
      staffId?: string;
      displayName?: string;
      roleTitle?: string;
      jobDeskKey?: ServerJobDeskKey;
      jobDeskSummary?: string;
      allowedTabs?: ServerAdminTab[];
      assignedBranchId?: string;
      tv?: number;
      persistent?: boolean;
      exp?: number;
    };
    if (parsed.role !== 'admin' || !parsed.sub) return null;
    if (!parsed.persistent) {
      if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    }
    const isStaff = parsed.accountType === 'staff';
    return {
      accountType: isStaff ? 'staff' : 'owner',
      staffId: isStaff ? parsed.staffId : undefined,
      email: parsed.sub,
      displayName: parsed.displayName || 'Bunawan',
      role: parsed.roleTitle || (isStaff ? 'Tim Atelier' : 'Owner & Kurator Utama'),
      jobDeskKey: parsed.jobDeskKey || (isStaff ? 'custom' : 'owner'),
      tokenVersion: typeof parsed.tv === 'number' ? parsed.tv : 0,
      jobDeskSummary:
        parsed.jobDeskSummary ||
        (isStaff ? 'Akses terbatas sesuai job desk' : 'Akses penuh seluruh modul & manajemen tim.'),
      allowedTabs: isStaff
        ? sanitizeAllowedStaffTabs(parsed.allowedTabs)
        : ALL_OWNER_TABS,
      assignedBranchId:
        typeof parsed.assignedBranchId === 'string' && parsed.assignedBranchId.trim()
          ? parsed.assignedBranchId.trim().slice(0, 48)
          : undefined,
    };
  } catch {
    return null;
  }
}

async function getOrSeedAdminAuthRecord(): Promise<AdminAuthRecord> {
  const existing = (await getStoreSnapshot('admin_auth')) as Partial<AdminAuthRecord> | null;
  const initialRaw = process.env.ADMIN_PASSCODE?.trim() || 'bunawan2026';

  if (existing && typeof existing.email === 'string' && existing.scryptSalt && existing.scryptHash) {
    const legacyEmailMismatch =
      existing.email.trim().toLowerCase().endsWith('.id') &&
      existing.email.trim().toLowerCase().startsWith('admin@') &&
      !existing.email.trim().toLowerCase().includes('bunawanatelier') &&
      typeof existing.displayName === 'string' &&
      existing.displayName.endsWith('Bunawan') &&
      existing.displayName !== 'Bunawan';

    if (legacyEmailMismatch) {
      const upgraded: AdminAuthRecord = {
        email: 'admin@bunawanatelier.id',
        displayName: 'Bunawan',
        role: existing.role || 'Owner & Kurator Utama',
        avatarUrl: existing.avatarUrl || '',
        scryptSalt: existing.isDefaultPassword ? hashScryptPassword(initialRaw).salt : existing.scryptSalt,
        scryptHash: existing.isDefaultPassword ? hashScryptPassword(initialRaw).hash : existing.scryptHash,
        isDefaultPassword: Boolean(existing.isDefaultPassword),
      };
      if (existing.isDefaultPassword) {
        const rehashed = hashScryptPassword(initialRaw);
        upgraded.scryptSalt = rehashed.salt;
        upgraded.scryptHash = rehashed.hash;
      }
      await upsertStoreSnapshot('admin_auth', upgraded as unknown as Record<string, unknown>);
      cachedOwnerAuthRecord = { record: upgraded, expiresAt: Date.now() + OWNER_AUTH_CACHE_TTL_MS };
      return upgraded;
    }

    const hydrated: AdminAuthRecord = {
      email: existing.email,
      displayName: existing.displayName || 'Bunawan',
      role: existing.role || 'Owner & Kurator Utama',
      avatarUrl: existing.avatarUrl || '',
      scryptSalt: existing.scryptSalt,
      scryptHash: existing.scryptHash,
      isDefaultPassword: Boolean(existing.isDefaultPassword),
      passwordOverridden: Boolean(existing.passwordOverridden),
      tokenVersion: typeof existing.tokenVersion === 'number' ? existing.tokenVersion : 0,
    };
    cachedOwnerAuthRecord = { record: hydrated, expiresAt: Date.now() + OWNER_AUTH_CACHE_TTL_MS };
    return hydrated;
  }
  const { salt, hash } = hashScryptPassword(initialRaw);
  const seeded: AdminAuthRecord = {
    email: 'admin@bunawanatelier.id',
    displayName: 'Bunawan',
    role: 'Owner & Kurator Utama',
    avatarUrl: '',
    scryptSalt: salt,
    scryptHash: hash,
    isDefaultPassword: !process.env.ADMIN_PASSCODE?.trim(),
    passwordOverridden: false,
    tokenVersion: 0,
  };
  await upsertStoreSnapshot('admin_auth', seeded as unknown as Record<string, unknown>);
  cachedOwnerAuthRecord = { record: seeded, expiresAt: Date.now() + OWNER_AUTH_CACHE_TTL_MS };
  return seeded;
}

async function listStaffAccounts(): Promise<ServerStaffAccount[]> {
  const snap = (await getStoreSnapshot('admin_staff_accounts')) as {
    accounts?: ServerStaffAccount[];
  } | null;
  if (!snap || !Array.isArray(snap.accounts)) return [];
  return snap.accounts.filter((a) => a && typeof a.id === 'string' && typeof a.email === 'string');
}

function toPublicStaffView(acc: ServerStaffAccount) {
  return {
    id: acc.id,
    displayName: acc.displayName,
    email: acc.email,
    jobDeskKey: acc.jobDeskKey,
    jobDeskTitle: acc.jobDeskTitle,
    jobDeskSummary: acc.jobDeskSummary,
    allowedTabs: sanitizeAllowedStaffTabs(acc.allowedTabs),
    assignedBranchId: acc.assignedBranchId || undefined,
    active: Boolean(acc.active),
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  };
}

async function verifyAdminAuthHeader(authHeader?: string): Promise<AdminSessionContext | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  const session = verifyAdminSessionToken(token);
  if (session) {
    if (session.accountType === 'staff') {
      const accounts = await listStaffAccounts();
      const found = accounts.find(
        (acc) => acc.id === session.staffId || acc.email.toLowerCase() === session.email.toLowerCase()
      );
      if (!found || !found.active) return null;
      if ((found.tokenVersion ?? 0) !== (session.tokenVersion ?? 0)) return null;
      return {
        accountType: 'staff',
        staffId: found.id,
        email: found.email,
        displayName: found.displayName,
        role: found.jobDeskTitle,
        jobDeskKey: found.jobDeskKey,
        jobDeskSummary: found.jobDeskSummary,
        allowedTabs: sanitizeAllowedStaffTabs(found.allowedTabs),
        assignedBranchId: found.assignedBranchId || undefined,
        tokenVersion: found.tokenVersion ?? 0,
      };
    }
    const ownerRecord =
      cachedOwnerAuthRecord && Date.now() < cachedOwnerAuthRecord.expiresAt
        ? cachedOwnerAuthRecord.record
        : await getOrSeedAdminAuthRecord();
    if ((ownerRecord.tokenVersion ?? 0) !== (session.tokenVersion ?? 0)) return null;
    return session;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.email === 'cs.bursalimbah@gmail.com' && decoded.email_verified) {
      return {
        accountType: 'owner',
        email: decoded.email,
        displayName: 'Bunawan',
        role: 'Owner & Kurator Utama',
        jobDeskKey: 'owner',
        jobDeskSummary: 'Akses penuh seluruh modul & manajemen tim.',
        allowedTabs: ALL_OWNER_TABS,
      };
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
  targetTab?: 'orders' | 'whatsapp' | 'komentar' | 'apk-apps' | 'mitra';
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

function sanitizeSafeMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 500);
  }
  if (
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed) ||
    /^data:video\/(mp4|webm|quicktime);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed) ||
    /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4|aac|x-m4a);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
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

type ServerActivityLogCategory = 'admin' | 'order' | 'catalog' | 'visitor' | 'team';

interface ServerActivityLogEntry {
  id: string;
  category: ServerActivityLogCategory;
  actor: string;
  actorRole: string;
  action: string;
  detail: string;
  target?: string;
  ipAddress?: string;
  country?: string;
  countryCode?: string;
  createdAt: string;
  timestamp: number;
}

interface ServerActiveVisitorEntry {
  visitorHash: string;
  visitorCode: string;
  screen: string;
  screenLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browserLabel: string;
  ipAddress: string;
  country: string;
  countryCode: string;
  pagesViewed: number;
  connectedAt: number;
  connectedAtLabel: string;
  lastSeenAt: number;
}

interface ServerDailyAnalyticsBucket {
  pageviews: number;
  uniqueHashes: string[];
  orders: number;
  revenue: number;
}

interface ServerVisitorAnalyticsStore {
  totalPageviews: number;
  uniqueVisitorHashes: string[];
  productViewsTotal: number;
  cartAddsTotal: number;
  dailyStats: Record<string, ServerDailyAnalyticsBucket>;
  screenCounts: Record<string, number>;
  productStats: Record<string, { productId: number; name: string; views: number; cartAdds: number }>;
  deviceBreakdown: { mobile: number; tablet: number; desktop: number };
  recentVisits: Array<{
    id: string;
    visitorCode: string;
    eventType: string;
    screen: string;
    screenLabel: string;
    detail: string;
    deviceType: 'mobile' | 'tablet' | 'desktop';
    browserLabel: string;
    ipAddress?: string;
    country?: string;
    countryCode?: string;
    createdAt: string;
    timestamp: number;
  }>;
}

const SCREEN_LABEL_MAP: Record<string, string> = {
  home: 'Beranda Utama',
  etalase: 'Etalase Produk',
  detail: 'Detail Produk',
  preloved: 'Koleksi Preloved',
  cart: 'Keranjang Belanja',
  checkout: 'Checkout Pesanan',
  pemesan: 'Daftar Pemesan',
  booking: 'Private Fitting',
  jastip: 'Pemesanan Jastip',
  mytrip: 'My Trip & Jadwal',
  komentar: 'Kolom Komentar',
  hiburan: 'Ruang Hiburan & TV',
  '3d-showroom': '3D Showroom',
  'ai-assistant': 'My AI Stylist',
  'download-apk': 'Download APK',
  'my-diary': 'My Diary',
  kalender: 'Kalender & Agenda',
};

const activeVisitorsMap = new Map<string, ServerActiveVisitorEntry>();

function pruneActiveVisitors(now = Date.now()): void {
  for (const [key, entry] of activeVisitorsMap.entries()) {
    if (now - entry.lastSeenAt > 180_000) {
      activeVisitorsMap.delete(key);
    }
  }
}

function getWibDateKey(ts = Date.now()): string {
  return new Date(ts + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function formatWibDateShort(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const mIdx = Math.max(0, Math.min(11, Number(month || 1) - 1));
  return `${day} ${months[mIdx]}`;
}

function formatWibLogTimestamp(ts = Date.now()): string {
  const d = new Date(ts);
  const datePart = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  });
  const timePart = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
  return `${datePart} · ${timePart}`;
}

function detectBrowserLabel(userAgentRaw: unknown): string {
  const ua = typeof userAgentRaw === 'string' ? userAgentRaw : '';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Firefox\//i.test(ua)
      ? 'Firefox'
      : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /iPhone|iPad|iOS/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS/i.test(ua)
          ? 'macOS'
          : 'Web';
  return `${browser} · ${os}`;
}

function sanitizeLogText(raw: unknown, maxLen = 180): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

interface ClientGeoInfo {
  ipAddress: string;
  country: string;
  countryCode: string;
}

const countryDisplayNamesId = (() => {
  try {
    return new Intl.DisplayNames(['id'], { type: 'region' });
  } catch {
    return null;
  }
})();

function normalizeClientIpCandidate(raw: string): string {
  let candidate = raw.trim();
  if (!candidate) return '';
  if (candidate.startsWith('[')) {
    const closeIdx = candidate.indexOf(']');
    if (closeIdx > 1) {
      candidate = candidate.slice(1, closeIdx);
    }
  } else if (candidate.includes('.') && candidate.includes(':')) {
    const lastColon = candidate.lastIndexOf(':');
    const maybeIp = candidate.slice(0, lastColon);
    if (net.isIPv4(maybeIp)) {
      candidate = maybeIp;
    }
  }
  const lower = candidate.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return mapped;
  }
  return net.isIP(candidate) ? candidate : '';
}

function isPrivateOrLocalClientIp(ip: string): boolean {
  if (!ip) return true;
  const lower = ip.toLowerCase();
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(lower)) {
    if (lower === '::' || lower === '::1' || lower === '0:0:0:0:0:0:0:1' || lower === '0:0:0:0:0:0:0:0') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(lower)) return true;
    if (lower.startsWith('ff')) return true;
    return false;
  }
  return true;
}

function extractClientIp(req: Request): string {
  const candidates: string[] = [];
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string') candidates.push(cfIp);
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string') candidates.push(realIp);
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    const first = forwarded.split(',')[0];
    if (first) candidates.push(first);
  }
  if (typeof req.ip === 'string') candidates.push(req.ip);
  if (typeof req.socket?.remoteAddress === 'string') candidates.push(req.socket.remoteAddress);

  for (const raw of candidates) {
    const normalized = normalizeClientIpCandidate(raw);
    if (normalized) return normalized;
  }
  return '';
}

function resolveCountryNameFromCode(codeRaw: string): { country: string; countryCode: string } | null {
  const code = codeRaw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1' || code === 'ZZ') {
    return null;
  }
  try {
    const name = countryDisplayNamesId?.of(code);
    if (name && name.toUpperCase() !== code) {
      return { country: sanitizeLogText(name, 60), countryCode: code };
    }
  } catch {
    // ignore Intl error
  }
  return { country: code, countryCode: code };
}

function readProxyGeoHeader(req: Request): { country: string; countryCode: string } | null {
  const headerNames = [
    'cf-ipcountry',
    'x-appengine-country',
    'x-vercel-ip-country',
    'cloudfront-viewer-country',
    'x-geo-country',
    'x-country-code',
  ] as const;
  for (const header of headerNames) {
    const val = req.headers[header];
    if (typeof val === 'string' && val.trim()) {
      const resolved = resolveCountryNameFromCode(val);
      if (resolved) return resolved;
    }
  }
  return null;
}

const ipGeoCache = new Map<string, { country: string; countryCode: string; expiresAt: number }>();
const ipGeoInFlight = new Map<string, Promise<{ country: string; countryCode: string }>>();
const IP_GEO_CACHE_MAX = 1000;
const IP_GEO_TTL_MS = 24 * 60 * 60 * 1000;
const IP_GEO_NEG_TTL_MS = 30 * 60 * 1000;

function setIpGeoCache(ip: string, value: { country: string; countryCode: string }, ttlMs: number): void {
  if (ipGeoCache.has(ip)) {
    ipGeoCache.delete(ip);
  } else if (ipGeoCache.size >= IP_GEO_CACHE_MAX) {
    const oldestKey = ipGeoCache.keys().next().value;
    if (oldestKey) ipGeoCache.delete(oldestKey);
  }
  ipGeoCache.set(ip, { ...value, expiresAt: Date.now() + ttlMs });
}

async function lookupCountryForPublicIp(ip: string): Promise<{ country: string; countryCode: string }> {
  if (!ip || net.isIP(ip) === 0 || isPrivateOrLocalClientIp(ip)) {
    return { country: 'Jaringan Lokal', countryCode: 'LOCAL' };
  }
  const cached = ipGeoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return { country: cached.country, countryCode: cached.countryCode };
  }
  const pending = ipGeoInFlight.get(ip);
  if (pending) return pending;

  const task = (async (): Promise<{ country: string; countryCode: string }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    try {
      const resp = await fetch(`https://get.geojs.io/v1/ip/country/${encodeURIComponent(ip)}.json`, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        setIpGeoCache(ip, { country: 'Tidak diketahui', countryCode: '' }, IP_GEO_NEG_TTL_MS);
        return { country: 'Tidak diketahui', countryCode: '' };
      }
      const data = (await resp.json()) as { country?: unknown; name?: unknown };
      const codeRaw = typeof data?.country === 'string' ? data.country : '';
      const fromCode = resolveCountryNameFromCode(codeRaw);
      const fallbackName = typeof data?.name === 'string' ? sanitizeLogText(data.name, 60) : '';
      if (fromCode) {
        const result = {
          country: fromCode.country || fallbackName || fromCode.countryCode,
          countryCode: fromCode.countryCode,
        };
        setIpGeoCache(ip, result, IP_GEO_TTL_MS);
        return result;
      }
      if (fallbackName && fallbackName.toLowerCase() !== 'nil') {
        const result = { country: fallbackName, countryCode: '' };
        setIpGeoCache(ip, result, IP_GEO_TTL_MS);
        return result;
      }
      setIpGeoCache(ip, { country: 'Tidak diketahui', countryCode: '' }, IP_GEO_NEG_TTL_MS);
      return { country: 'Tidak diketahui', countryCode: '' };
    } catch {
      setIpGeoCache(ip, { country: 'Tidak diketahui', countryCode: '' }, IP_GEO_NEG_TTL_MS);
      return { country: 'Tidak diketahui', countryCode: '' };
    } finally {
      clearTimeout(timer);
      ipGeoInFlight.delete(ip);
    }
  })();

  ipGeoInFlight.set(ip, task);
  return task;
}

async function resolveClientGeo(req: Request, allowRemoteLookup = true): Promise<ClientGeoInfo> {
  const validIp = extractClientIp(req);
  const ipAddress = validIp || 'Tidak diketahui';
  const proxyGeo = readProxyGeoHeader(req);
  if (proxyGeo) {
    return { ipAddress, country: proxyGeo.country, countryCode: proxyGeo.countryCode };
  }
  if (!validIp) {
    return { ipAddress, country: 'Tidak diketahui', countryCode: '' };
  }
  if (isPrivateOrLocalClientIp(validIp)) {
    return { ipAddress: validIp, country: 'Jaringan Lokal', countryCode: 'LOCAL' };
  }
  const cached = ipGeoCache.get(validIp);
  if (cached && cached.expiresAt > Date.now()) {
    return { ipAddress: validIp, country: cached.country, countryCode: cached.countryCode };
  }
  if (!allowRemoteLookup) {
    void lookupCountryForPublicIp(validIp);
    return { ipAddress: validIp, country: 'Mendeteksi...', countryCode: '' };
  }
  const looked = await lookupCountryForPublicIp(validIp);
  return { ipAddress: validIp, country: looked.country, countryCode: looked.countryCode };
}

async function listActivityLogs(): Promise<ServerActivityLogEntry[]> {
  const snap = await getStoreSnapshot('admin_activity_logs');
  const raw = snap && Array.isArray(snap.items) ? snap.items : [];
  return raw as ServerActivityLogEntry[];
}

async function appendActivityLogs(
  entries: Array<Omit<ServerActivityLogEntry, 'id' | 'createdAt' | 'timestamp'>>
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const existing = await listActivityLogs();
    const nowTs = Date.now();
    const label = formatWibLogTimestamp(nowTs);
    const created: ServerActivityLogEntry[] = entries.map((entry, idx) => ({
      id: `log-${nowTs}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
      category: entry.category,
      actor: sanitizeLogText(entry.actor, 80) || 'Sistem',
      actorRole: sanitizeLogText(entry.actorRole, 60) || 'Otomatis',
      action: sanitizeLogText(entry.action, 100),
      detail: sanitizeLogText(entry.detail, 260),
      ...(entry.target ? { target: sanitizeLogText(entry.target, 80) } : {}),
      ...(entry.ipAddress ? { ipAddress: sanitizeLogText(entry.ipAddress, 64) } : {}),
      ...(entry.country ? { country: sanitizeLogText(entry.country, 60) } : {}),
      ...(entry.countryCode ? { countryCode: sanitizeLogText(entry.countryCode, 10) } : {}),
      createdAt: label,
      timestamp: nowTs + idx,
    }));
    const merged = [...created, ...existing].slice(0, 250);
    await upsertStoreSnapshot('admin_activity_logs', { items: merged });
  } catch (err) {
    console.error('Failed to append activity log:', err);
  }
}

async function getOrInitVisitorAnalyticsStore(): Promise<ServerVisitorAnalyticsStore> {
  const snap = await getStoreSnapshot('visitor_analytics');
  const obj = snap && typeof snap === 'object' ? (snap as Partial<ServerVisitorAnalyticsStore>) : {};
  return {
    totalPageviews: typeof obj.totalPageviews === 'number' ? obj.totalPageviews : 0,
    uniqueVisitorHashes: Array.isArray(obj.uniqueVisitorHashes) ? obj.uniqueVisitorHashes.slice(-5000) : [],
    productViewsTotal: typeof obj.productViewsTotal === 'number' ? obj.productViewsTotal : 0,
    cartAddsTotal: typeof obj.cartAddsTotal === 'number' ? obj.cartAddsTotal : 0,
    dailyStats: obj.dailyStats && typeof obj.dailyStats === 'object' ? obj.dailyStats : {},
    screenCounts: obj.screenCounts && typeof obj.screenCounts === 'object' ? obj.screenCounts : {},
    productStats: obj.productStats && typeof obj.productStats === 'object' ? obj.productStats : {},
    deviceBreakdown:
      obj.deviceBreakdown && typeof obj.deviceBreakdown === 'object'
        ? {
            mobile: Number(obj.deviceBreakdown.mobile || 0),
            tablet: Number(obj.deviceBreakdown.tablet || 0),
            desktop: Number(obj.deviceBreakdown.desktop || 0),
          }
        : { mobile: 0, tablet: 0, desktop: 0 },
    recentVisits: Array.isArray(obj.recentVisits) ? obj.recentVisits.slice(0, 80) : [],
  };
}

const DIARY_AUDIO_UPLOAD_DIR = path.resolve(__dirname, '.uploads', 'diary-audio');
const SONGS_UPLOAD_DIR = path.resolve(__dirname, '.uploads', 'songs');
const MAX_DIARY_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_SONG_AUDIO_BYTES = 35 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/x-aac': '.aac',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/webm': '.webm',
};
const ALLOWED_AUDIO_EXTS = new Set([
  '.mp3',
  '.wav',
  '.ogg',
  '.oga',
  '.m4a',
  '.aac',
  '.flac',
  '.webm',
  '.opus',
]);
const SAFE_DIARY_AUDIO_FILENAME_RE = /^diary-audio-\d+-[a-f0-9]{12}\.(mp3|wav|ogg|m4a|aac|webm)$/i;
const SAFE_SONG_AUDIO_FILENAME_RE = /^song-\d+-[a-f0-9]{12}\.(mp3|wav|ogg|oga|m4a|aac|flac|webm|opus)$/i;

function resolveUploadedAudioExt(contentTypeHeader: string | undefined, fileNameHeader: string | undefined): string | null {
  const mime = String(contentTypeHeader || '').split(';')[0].trim().toLowerCase();
  if (mime && ALLOWED_AUDIO_MIME_TO_EXT[mime]) {
    return ALLOWED_AUDIO_MIME_TO_EXT[mime];
  }
  if (fileNameHeader) {
    let decoded = fileNameHeader;
    try {
      decoded = decodeURIComponent(fileNameHeader);
    } catch {
      // keep raw
    }
    const ext = path.extname(decoded).toLowerCase();
    if (ALLOWED_AUDIO_EXTS.has(ext)) {
      return ext;
    }
  }
  return null;
}

const TRIP_PHOTO_UPLOAD_DIR = path.resolve(__dirname, '.uploads', 'trip-photos');
const APK_DIST_DIR = path.resolve(__dirname, 'apk');
const SAFE_APK_FILENAME_RE = /^[a-z0-9._-]+\.apk$/i;
const SAFE_IOS_FILENAME_RE = /^[a-z0-9._-]+\.ipa$/i;
const SAFE_MOBILE_PKG_FILENAME_RE = /^[a-z0-9._-]+\.(apk|ipa)$/i;
const MAX_TRIP_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const SAFE_TRIP_PHOTO_FILENAME_RE = /^trip-photo-\d+-[a-f0-9]{12}\.(jpg|jpeg|png|webp|gif)$/i;

const tripUploadRateBuckets = new Map<string, number[]>();
function checkTripUploadRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const prev = (tripUploadRateBuckets.get(ipKey) || []).filter((ts) => now - ts < 60_000);
  if (prev.length >= 25) {
    tripUploadRateBuckets.set(ipKey, prev);
    return false;
  }
  prev.push(now);
  tripUploadRateBuckets.set(ipKey, prev);
  return true;
}

function resolveUploadedImageExt(contentTypeHeader: string | undefined, fileNameHeader: string | undefined): string | null {
  const mime = String(contentTypeHeader || '').split(';')[0].trim().toLowerCase();
  if (mime && ALLOWED_IMAGE_MIME_TO_EXT[mime]) {
    return ALLOWED_IMAGE_MIME_TO_EXT[mime];
  }
  if (fileNameHeader) {
    let decoded = fileNameHeader;
    try {
      decoded = decodeURIComponent(fileNameHeader);
    } catch {
      // keep raw
    }
    const ext = path.extname(decoded).toLowerCase();
    if (ALLOWED_IMAGE_EXTS.has(ext)) {
      return ext;
    }
  }
  return null;
}

function detectImageMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  // WebP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function hasValidImageMagicBytes(buf: Buffer): boolean {
  return detectImageMimeFromMagicBytes(buf) !== null;
}

const TRIP_PHOTO_DB_SCOPE_PREFIX = 'trip_photo:';

async function startServer() {
  fs.mkdirSync(DIARY_AUDIO_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(SONGS_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(TRIP_PHOTO_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(APK_DIST_DIR, { recursive: true });
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.path.startsWith('/api/tv/proxy') || req.path.startsWith('/apk/')) return false;
        return compression.filter(req, res);
      },
    })
  );
  await ensureAdminTokenSecret();
  app.use(
    express.json({
      limit: '20mb',
      verify: (req: Request, _res: Response, buf: Buffer) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/whatsapp/')) {
          (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    })
  );
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const p = req.path;
    const wantsAdminCookie =
      p.startsWith('/api/admin') ||
      p === '/api/ai/chat' ||
      p.startsWith('/api/map/destinations') ||
      p === '/api/youtube/playlist/public-add';
    if (!wantsAdminCookie || req.headers.authorization) {
      next();
      return;
    }
    const cookieToken = parseCookieValue(req.headers.cookie, ADMIN_SESSION_COOKIE_NAME);
    if (!cookieToken) {
      next();
      return;
    }
    const isMutating =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (isMutating && !isTrustedCookieMutation(req)) {
      next();
      return;
    }
    req.headers.authorization = `Bearer ${cookieToken}`;
    next();
  });

  app.get('/apk/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_MOBILE_PKG_FILENAME_RE.test(rawName)) {
      res.status(404).json({ error: 'File installer tidak ditemukan.' });
      return;
    }
    const resolved = path.resolve(APK_DIST_DIR, rawName);
    if (!resolved.startsWith(APK_DIST_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File installer belum tersedia di folder apk/.' });
      return;
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(resolved);
    } catch {
      res.status(404).json({ error: 'File installer belum tersedia di folder apk/.' });
      return;
    }
    if (!stat.isFile() || stat.size <= 0) {
      res.status(404).json({ error: 'File installer belum lengkap atau kosong.' });
      return;
    }
    const isIpa = rawName.toLowerCase().endsWith('.ipa');
    res.setHeader(
      'Content-Type',
      isIpa ? 'application/octet-stream' : 'application/vnd.android.package-archive'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${rawName}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  app.get('/api/apk/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const files = fs.existsSync(APK_DIST_DIR) ? fs.readdirSync(APK_DIST_DIR) : [];
      const inspectPackage = (name: string) => {
        try {
          const full = path.resolve(APK_DIST_DIR, name);
          if (!full.startsWith(APK_DIST_DIR + path.sep)) return null;
          const st = fs.statSync(full);
          if (!st.isFile() || st.size <= 0) return null;
          return {
            fileName: name,
            url: `/apk/${name}`,
            sizeBytes: st.size,
            updatedAt: st.mtime.toISOString(),
          };
        } catch {
          return null;
        }
      };

      const availableApkFiles = files
        .filter((name) => SAFE_APK_FILENAME_RE.test(name))
        .map(inspectPackage)
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => (a.fileName === 'bunawan-atelier.apk' ? -1 : b.fileName === 'bunawan-atelier.apk' ? 1 : a.fileName.localeCompare(b.fileName)));

      const availableIosFiles = files
        .filter((name) => SAFE_IOS_FILENAME_RE.test(name))
        .map(inspectPackage)
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => (a.fileName === 'bunawan-atelier.ipa' ? -1 : b.fileName === 'bunawan-atelier.ipa' ? 1 : a.fileName.localeCompare(b.fileName)));

      const primaryApk = availableApkFiles[0] || null;
      const primaryIos = availableIosFiles[0] || null;

      res.json({
        hasRepoApk: Boolean(primaryApk),
        fileName: primaryApk ? primaryApk.fileName : null,
        apkUrl: primaryApk ? primaryApk.url : null,
        sizeBytes: primaryApk ? primaryApk.sizeBytes : 0,
        updatedAt: primaryApk ? primaryApk.updatedAt : undefined,
        hasRepoIos: Boolean(primaryIos),
        iosFileName: primaryIos ? primaryIos.fileName : null,
        iosUrl: primaryIos ? primaryIos.url : null,
        iosSizeBytes: primaryIos ? primaryIos.sizeBytes : 0,
        availableApkFiles,
        availableIosFiles,
      });
    } catch {
      res.json({
        hasRepoApk: false,
        fileName: null,
        apkUrl: null,
        sizeBytes: 0,
        hasRepoIos: false,
        iosFileName: null,
        iosUrl: null,
        iosSizeBytes: 0,
        availableApkFiles: [],
        availableIosFiles: [],
      });
    }
  });

  app.get('/uploads/diary-audio/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_DIARY_AUDIO_FILENAME_RE.test(rawName)) {
      res.status(404).json({ error: 'File audio tidak ditemukan.' });
      return;
    }
    const resolved = path.resolve(DIARY_AUDIO_UPLOAD_DIR, rawName);
    if (!resolved.startsWith(DIARY_AUDIO_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File audio tidak ditemukan.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  app.get('/uploads/songs/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_SONG_AUDIO_FILENAME_RE.test(rawName)) {
      res.status(404).json({ error: 'File lagu tidak ditemukan.' });
      return;
    }
    const resolved = path.resolve(SONGS_UPLOAD_DIR, rawName);
    if (!resolved.startsWith(SONGS_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File lagu tidak ditemukan.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  app.get('/uploads/trip-photos/:filename', async (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_TRIP_PHOTO_FILENAME_RE.test(rawName)) {
      res.status(404).json({ error: 'Foto trip tidak ditemukan.' });
      return;
    }
    const resolved = path.resolve(TRIP_PHOTO_UPLOAD_DIR, rawName);
    if (!resolved.startsWith(TRIP_PHOTO_UPLOAD_DIR + path.sep)) {
      res.status(404).json({ error: 'Foto trip tidak ditemukan.' });
      return;
    }
    if (fs.existsSync(resolved)) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.sendFile(resolved);
      return;
    }

    try {
      const dbPhoto = await getStoreSnapshot(`${TRIP_PHOTO_DB_SCOPE_PREFIX}${rawName}`);
      const dataBase64 = typeof dbPhoto?.dataBase64 === 'string' ? dbPhoto.dataBase64 : '';
      if (!dataBase64) {
        res.status(404).json({ error: 'Foto trip tidak ditemukan.' });
        return;
      }
      const buf = Buffer.from(dataBase64, 'base64');
      const detectedMime = detectImageMimeFromMagicBytes(buf);
      if (!detectedMime) {
        res.status(404).json({ error: 'Foto trip tidak ditemukan.' });
        return;
      }
      void fs.promises
        .mkdir(TRIP_PHOTO_UPLOAD_DIR, { recursive: true })
        .then(() => fs.promises.writeFile(resolved, buf))
        .catch(() => {});

      res.setHeader('Content-Type', detectedMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.send(buf);
    } catch {
      res.status(404).json({ error: 'Foto trip tidak ditemukan.' });
    }
  });

  app.post(
    '/api/trip-posts/upload-photo',
    express.raw({ type: ['image/*', 'application/octet-stream'], limit: '11mb' }),
    async (req: Request, res: Response) => {
      const ipKey = req.ip || 'anon';
      if (!checkTripUploadRateLimit(ipKey)) {
        res.status(429).json({ error: 'Terlalu banyak unggahan dalam waktu singkat. Coba lagi sebentar.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'File foto kosong atau format tidak didukung.' });
        return;
      }
      if (req.body.length > MAX_TRIP_PHOTO_BYTES) {
        res.status(413).json({ error: 'Ukuran file foto trip maksimal 10 MB.' });
        return;
      }
      const detectedMime = detectImageMimeFromMagicBytes(req.body);
      const extFromHeaders = resolveUploadedImageExt(
        req.headers['content-type'],
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined
      );
      const mimeToExt: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
        'image/gif': '.gif',
      };
      const ext = detectedMime ? mimeToExt[detectedMime] : extFromHeaders;
      if (!detectedMime || !ext) {
        res.status(400).json({
          error: 'Format gambar tidak valid. Gunakan file JPG, PNG, WebP, atau GIF.',
        });
        return;
      }
      const normalizedExt = ext === '.jpeg' ? '.jpg' : ext;
      const fileName = `trip-photo-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${normalizedExt}`;
      const targetPath = path.resolve(TRIP_PHOTO_UPLOAD_DIR, fileName);
      if (!targetPath.startsWith(TRIP_PHOTO_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Lokasi penyimpanan foto tidak valid.' });
        return;
      }

      let savedToDisk = false;
      let savedToDb = false;
      try {
        await fs.promises.mkdir(TRIP_PHOTO_UPLOAD_DIR, { recursive: true });
        await fs.promises.writeFile(targetPath, req.body);
        savedToDisk = true;
      } catch (diskErr) {
        console.warn('[TripPhoto] Disk cache write warning:', diskErr);
      }

      try {
        await upsertStoreSnapshot(`${TRIP_PHOTO_DB_SCOPE_PREFIX}${fileName}`, {
          mimeType: detectedMime,
          size: req.body.length,
          dataBase64: req.body.toString('base64'),
          createdAt: new Date().toISOString(),
        });
        savedToDb = true;
      } catch (dbErr) {
        console.error('[TripPhoto] DB persist error:', dbErr);
      }

      if (!savedToDb && !savedToDisk) {
        res.status(500).json({ error: 'Gagal menyimpan foto trip di server.' });
        return;
      }

      res.status(201).json({
        ok: true,
        url: `/uploads/trip-photos/${fileName}`,
        size: req.body.length,
        persistedInDb: savedToDb,
      });
    }
  );

  app.post(
    '/api/admin/diary/upload-audio',
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '21mb' }),
    async (req: Request, res: Response) => {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      if (!adminSession) {
        res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
        return;
      }
      if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('diary')) {
        res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul My Diary.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'File audio kosong atau format tidak didukung.' });
        return;
      }
      if (req.body.length > MAX_DIARY_AUDIO_BYTES) {
        res.status(413).json({ error: 'Ukuran file audio/musik maksimal 20 MB.' });
        return;
      }
      const ext = resolveUploadedAudioExt(
        req.headers['content-type'],
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined
      );
      if (!ext) {
        res.status(400).json({
          error: 'Format audio tidak didukung. Gunakan MP3, WAV, M4A, AAC, OGG, atau WebM.',
        });
        return;
      }
      const fileName = `diary-audio-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const targetPath = path.resolve(DIARY_AUDIO_UPLOAD_DIR, fileName);
      if (!targetPath.startsWith(DIARY_AUDIO_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Lokasi file tidak valid.' });
        return;
      }
      try {
        await fs.promises.writeFile(targetPath, req.body);
        res.status(201).json({
          ok: true,
          url: `/uploads/diary-audio/${fileName}`,
          size: req.body.length,
        });
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan file audio backsound di server.' });
      }
    }
  );

  app.post(
    '/api/admin/songs/upload-audio',
    express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '36mb' }),
    async (req: Request, res: Response) => {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      if (!adminSession) {
        res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
        return;
      }
      if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('movies')) {
        res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke manajemen playlist lagu.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'File audio kosong atau format tidak didukung.' });
        return;
      }
      if (req.body.length > MAX_SONG_AUDIO_BYTES) {
        res.status(413).json({ error: 'Ukuran file lagu maksimal 35 MB per file.' });
        return;
      }
      const ext = resolveUploadedAudioExt(
        req.headers['content-type'],
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined
      );
      if (!ext) {
        res.status(400).json({
          error: 'Format lagu tidak didukung. Gunakan MP3, M4A, WAV, OGG, AAC, FLAC, WebM, atau OPUS.',
        });
        return;
      }
      const fileName = `song-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const targetPath = path.resolve(SONGS_UPLOAD_DIR, fileName);
      if (!targetPath.startsWith(SONGS_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Lokasi file tidak valid.' });
        return;
      }
      try {
        await fs.promises.writeFile(targetPath, req.body);
        const normalizedFormat = ext.replace('.', '').toLowerCase();
        res.status(201).json({
          ok: true,
          url: `/uploads/songs/${fileName}`,
          format: normalizedFormat === 'oga' ? 'ogg' : normalizedFormat === 'opus' ? 'webm' : normalizedFormat,
          size: req.body.length,
        });
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan file lagu di server.' });
      }
    }
  );

  app.delete('/api/admin/songs/file/:filename', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('movies')) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_SONG_AUDIO_FILENAME_RE.test(rawName)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    const targetPath = path.resolve(SONGS_UPLOAD_DIR, rawName);
    if (!targetPath.startsWith(SONGS_UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Lokasi file tidak valid.' });
      return;
    }
    try {
      if (fs.existsSync(targetPath)) {
        await fs.promises.unlink(targetPath);
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus file lagu dari server.' });
    }
  });

  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const gemini = getGeminiClient();
    const openrouterConfigured = Boolean(cleanSecretKey(process.env.OPENROUTER_API_KEY));
    const grokConfigured = Boolean(
      cleanSecretKey(process.env.XAI_API_KEY) || cleanSecretKey(process.env.GROK_API_KEY)
    );
    const groqConfigured = Boolean(cleanSecretKey(process.env.GROQ_API_KEY));
    const geminiConfigured = Boolean(gemini);
    const inQuotaCooldown = Date.now() < geminiChatQuotaCooldownUntil;
    const enginePriorityOrder = [
      ...(geminiConfigured ? ['Google Gemini (Buna · AI Stylist Suara, Map Lunea & YouTube)'] : []),
      ...(openrouterConfigured ? ['OpenRouter AI (BALQIS · AI Sales Agent)'] : []),
      ...(grokConfigured ? ['xAI Grok (Bunawan Customer Support · WhatsApp)'] : []),
      ...(groqConfigured ? ['Groq'] : []),
      'Bunawan Free Public AI',
    ];
    const fallbackEngines = [
      ...(openrouterConfigured ? ['OpenRouter AI'] : []),
      ...(grokConfigured ? ['xAI Grok'] : []),
      ...(groqConfigured ? ['Groq'] : []),
      'Bunawan Free Public AI',
    ];
    const roleAssignments = {
      stylist: {
        name: 'BUNA',
        role: 'AI Stylist Bunawan AI, Panduan Fitur, Map Lunea & Playlist YouTube',
        engine: 'Google Gemini',
        configured: geminiConfigured,
      },
      customerCare: {
        name: 'BALQIS',
        role: 'AI Sales Agent (Rekomendasi, Harga/Stok, Keranjang, Checkout & Info Pesanan)',
        engine: 'OpenRouter.ai',
        configured: openrouterConfigured,
      },
      whatsapp: {
        name: 'Bunawan Customer Support',
        role: 'AI Customer Experience & Marketing (WhatsApp, Tiket Komplain, Eskalasi & Draft Kampanye)',
        engine: 'xAI Grok',
        configured: grokConfigured,
      },
    };
    res.json({
      configured: true,
      primaryEngine: geminiConfigured ? 'gemini-free' : grokConfigured ? 'xai-grok' : 'openrouter-fallback',
      geminiConfigured,
      geminiFreeEngine: geminiConfigured,
      geminiQuotaCooldown: inQuotaCooldown,
      openrouterConfigured,
      grokConfigured,
      groqConfigured,
      enginePriorityOrder,
      fallbackEngines,
      roleAssignments,
      chatAvailable: true,
      freePublicChat: true,
      transcribeAvailable: geminiConfigured,
      ttsAvailable: geminiConfigured,
      liveAvailable: geminiConfigured,
      defaultChatModel: 'gemini-4-hydrogen',
      defaultTtsModel: 'gemini-3.8-flash-tts',
      defaultLiveModel: 'gemini-4-live',
      mode:
        gemini && !inQuotaCooldown
          ? gemini.mode
          : openrouterConfigured
            ? 'openrouter-fallback'
            : grokConfigured
              ? 'xai-grok'
              : groqConfigured
                ? 'groq-fallback'
                : 'stylist-free-public',
    });
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan pencarian YouTube. Coba sebentar lagi.' });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 140) : '';
    if (q.length < 2) {
      res.status(400).json({ error: 'Kata kunci pencarian YouTube minimal 2 karakter.' });
      return;
    }
    try {
      const items = await searchExternalYouTube(q);
      res.json({ items });
    } catch {
      res.status(502).json({ error: 'Gagal mencari video YouTube saat ini.', items: [] });
    }
  });

  app.post('/api/public/playlist/add', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan ke playlist publik. Coba sebentar lagi.' });
      return;
    }

    const body = (req.body || {}) as {
      title?: string;
      streamUrl?: string;
      genre?: string;
      duration?: string;
      poster?: string;
      desc?: string;
      channel?: string;
    };

    const rawUrl = typeof body.streamUrl === 'string' ? body.streamUrl.trim().slice(0, 400) : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Tautan video YouTube tidak boleh kosong.' });
      return;
    }

    const extractSafeYtVideoId = (u: string): string | null => {
      try {
        const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        if (host === 'youtu.be') {
          const seg = parsed.pathname.split('/').filter(Boolean)[0];
          return seg && /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
        }
        if (
          host === 'youtube.com' ||
          host === 'm.youtube.com' ||
          host === 'music.youtube.com' ||
          host === 'youtube-nocookie.com'
        ) {
          const v = parsed.searchParams.get('v');
          if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
          const parts = parsed.pathname.split('/').filter(Boolean);
          if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
            return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
          }
        }
      } catch {
        return null;
      }
      return null;
    };

    const extractSafeYtPlaylistId = (u: string): string | null => {
      try {
        const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        if (
          host === 'youtube.com' ||
          host === 'm.youtube.com' ||
          host === 'music.youtube.com' ||
          host === 'youtube-nocookie.com' ||
          host === 'youtu.be'
        ) {
          const list = parsed.searchParams.get('list')?.trim();
          if (list && /^[A-Za-z0-9_-]{10,80}$/.test(list)) return list;
        }
      } catch {
        return null;
      }
      return null;
    };

    const videoId = extractSafeYtVideoId(rawUrl);
    const playlistId = extractSafeYtPlaylistId(rawUrl);
    if (!videoId && !playlistId) {
      res.status(400).json({ error: 'Hanya tautan video atau playlist YouTube valid yang diizinkan.' });
      return;
    }

    const canonicalUrl = videoId
      ? `https://www.youtube.com/watch?v=${videoId}`
      : `https://www.youtube.com/playlist?list=${playlistId}`;
    const safeTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 140)
        : videoId
          ? `Video YouTube (${videoId})`
          : `Playlist YouTube (${playlistId})`;
    const safeGenre =
      typeof body.genre === 'string' && body.genre.trim()
        ? body.genre.trim().slice(0, 48)
        : 'Musik / Hiburan';
    const safeDuration =
      typeof body.duration === 'string' && body.duration.trim()
        ? body.duration.trim().slice(0, 28)
        : videoId
          ? 'YouTube'
          : 'Playlist';
    const safePoster =
      typeof body.poster === 'string' && /^https:\/\//i.test(body.poster.trim())
        ? body.poster.trim().slice(0, 320)
        : videoId
          ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
          : '';
    const safeChannel =
      typeof body.channel === 'string' && body.channel.trim()
        ? body.channel.trim().slice(0, 80)
        : 'YouTube';
    const safeDesc =
      typeof body.desc === 'string' && body.desc.trim()
        ? body.desc.trim().slice(0, 260)
        : `Ditambahkan ke Playlist Publik Bunawan Atelier oleh Balqis · ${safeChannel}`;

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingMovies = Array.isArray(existingPublic.movies)
        ? (existingPublic.movies as Array<Record<string, unknown>>)
        : [];
      const duplicate = existingMovies.find((m) => {
        const sUrl = typeof m.streamUrl === 'string' ? m.streamUrl : '';
        if (videoId) return extractSafeYtVideoId(sUrl) === videoId;
        return Boolean(playlistId && extractSafeYtPlaylistId(sUrl) === playlistId);
      });

      if (duplicate) {
        const existingSettings =
          existingPublic.movieApiSettings && typeof existingPublic.movieApiSettings === 'object'
            ? (existingPublic.movieApiSettings as Record<string, unknown>)
            : {};
        await upsertStoreSnapshot('public_catalog', {
          ...existingPublic,
          movieApiSettings: {
            ...existingSettings,
            enableMovies: true,
            autoPlay: true,
            autoPlayNext: true,
          },
        });
        res.json({ ok: true, duplicate: true, item: duplicate });
        return;
      }

      const newItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: safeTitle,
        genre: safeGenre,
        year: '2026',
        duration: safeDuration,
        totalTime: safeDuration,
        rating: '4.9',
        featured: false,
        published: true,
        poster: safePoster,
        streamUrl: canonicalUrl,
        desc: safeDesc,
      };

      const nextMovies = [newItem, ...existingMovies].slice(0, 120);
      const existingSettings =
        existingPublic.movieApiSettings && typeof existingPublic.movieApiSettings === 'object'
          ? (existingPublic.movieApiSettings as Record<string, unknown>)
          : {};

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        movies: nextMovies,
        movieApiSettings: {
          ...existingSettings,
          enableMovies: true,
          autoPlay: true,
          autoPlayNext: true,
        },
      });

      res.json({ ok: true, duplicate: false, item: newItem });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan lagu ke playlist publik saat ini.' });
    }
  });

  const detectAudioFmtServer = (
    u: string
  ): 'mp3' | 'm4a' | 'wav' | 'ogg' | 'aac' | 'flac' | 'webm' | 'stream' => {
    if (/\.mp3(\?|$|#)/i.test(u)) return 'mp3';
    if (/\.m4a(\?|$|#)/i.test(u)) return 'm4a';
    if (/\.wav(\?|$|#)/i.test(u)) return 'wav';
    if (/\.ogg(\?|$|#)|\.oga(\?|$|#)/i.test(u)) return 'ogg';
    if (/\.aac(\?|$|#)/i.test(u)) return 'aac';
    if (/\.flac(\?|$|#)/i.test(u)) return 'flac';
    if (/\.webm(\?|$|#)|\.opus(\?|$|#)/i.test(u)) return 'webm';
    return 'stream';
  };

  const isSafeExternalAudioUrl = (raw: string): boolean => {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const cleanSongSearchTerm = (raw: string): string =>
    raw
      .replace(
        /\b(tolong|coba|buna|balqis|cari(?:kan|in)?|temukan|putar(?:kan)?|play|main(?:kan)?|setel|tambah(?:kan|in)?|masukkan|masukin|simpan|lagu|musik|audio|mp3|m4a|wav|ogg|flac|aac|link|url|tautan|ke|dalam|tab|hiburan|playlist|dong|ya)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);

  async function searchExternalAudioTracks(rawQuery: string) {
    const cleaned = cleanSongSearchTerm(rawQuery) || rawQuery.trim().slice(0, 120);
    if (cleaned.length < 2) return [];

    type AudioSearchItem = {
      title: string;
      artist: string;
      audioUrl: string;
      format: 'mp3' | 'm4a' | 'wav' | 'ogg' | 'aac' | 'flac' | 'webm' | 'stream';
      coverUrl?: string;
      duration?: string;
      genre?: string;
      source: 'itunes' | 'archive';
    };

    const fetchItunes = async (): Promise<AudioSearchItem[]> => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3800);
      try {
        const resp = await fetch(
          `https://itunes.apple.com/search?media=music&entity=song&limit=10&term=${encodeURIComponent(cleaned)}`,
          { signal: ctrl.signal }
        );
        if (!resp.ok) return [];
        const data = (await resp.json()) as {
          results?: Array<{
            trackName?: string;
            artistName?: string;
            previewUrl?: string;
            artworkUrl100?: string;
            trackTimeMillis?: number;
            primaryGenreName?: string;
          }>;
        };
        const out: AudioSearchItem[] = [];
        for (const r of data.results || []) {
          const url = typeof r.previewUrl === 'string' ? r.previewUrl.trim() : '';
          if (!url || !isSafeExternalAudioUrl(url)) continue;
          const cover =
            typeof r.artworkUrl100 === 'string'
              ? r.artworkUrl100.replace('100x100bb', '300x300bb')
              : undefined;
          const secs =
            typeof r.trackTimeMillis === 'number' && r.trackTimeMillis > 0
              ? Math.round(r.trackTimeMillis / 1000)
              : 30;
          const dur =
            secs > 0 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} (preview)` : '0:30';
          out.push({
            title: (r.trackName || 'Lagu').slice(0, 140),
            artist: (r.artistName || 'Artis').slice(0, 100),
            audioUrl: url,
            format: detectAudioFmtServer(url),
            coverUrl: cover && /^https?:\/\//i.test(cover) ? cover : undefined,
            duration: dur,
            genre: (r.primaryGenreName || 'Musik').slice(0, 48),
            source: 'itunes',
          });
        }
        return out;
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const fetchArchiveMp3 = async (): Promise<AudioSearchItem[]> => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3800);
      try {
        const q = `(${cleaned}) AND mediatype:audio AND format:MP3`;
        const resp = await fetch(
          `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,creator&rows=4&output=json`,
          { signal: ctrl.signal }
        );
        if (!resp.ok) return [];
        const data = (await resp.json()) as {
          response?: { docs?: Array<{ identifier?: string; title?: string; creator?: string | string[] }> };
        };
        const docs = (data.response?.docs || []).filter((d) => typeof d.identifier === 'string' && d.identifier.trim());
        const resolved = await Promise.allSettled(
          docs.slice(0, 3).map(async (doc): Promise<AudioSearchItem | null> => {
            const id = String(doc.identifier).trim();
            if (!/^[A-Za-z0-9._-]+$/.test(id)) return null;
            const metaCtrl = new AbortController();
            const metaTimer = setTimeout(() => metaCtrl.abort(), 2500);
            try {
              const mr = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}/files`, {
                signal: metaCtrl.signal,
              });
              if (!mr.ok) return null;
              const md = (await mr.json()) as {
                result?: Array<{ name?: string; format?: string; length?: string }>;
              };
              const mp3File = (md.result || []).find(
                (f) => typeof f.name === 'string' && /\.mp3$/i.test(f.name)
              );
              if (!mp3File?.name) return null;
              const audioUrl = `https://archive.org/download/${encodeURIComponent(id)}/${mp3File.name
                .split('/')
                .map((seg) => encodeURIComponent(seg))
                .join('/')}`;
              if (!isSafeExternalAudioUrl(audioUrl)) return null;
              const rawCreator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
              return {
                title: String(doc.title || mp3File.name.replace(/\.mp3$/i, '')).slice(0, 140),
                artist: String(rawCreator || 'Internet Archive').slice(0, 100),
                audioUrl,
                format: 'mp3',
                duration: typeof mp3File.length === 'string' ? mp3File.length.slice(0, 20) : undefined,
                genre: 'Archive MP3',
                source: 'archive',
              };
            } catch {
              return null;
            } finally {
              clearTimeout(metaTimer);
            }
          })
        );
        return resolved
          .filter((r): r is PromiseFulfilledResult<AudioSearchItem | null> => r.status === 'fulfilled')
          .map((r) => r.value)
          .filter((v): v is AudioSearchItem => Boolean(v));
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const [itunesRes, archiveRes] = await Promise.allSettled([fetchItunes(), fetchArchiveMp3()]);
    const combined: AudioSearchItem[] = [];
    const seen = new Set<string>();
    const appendAll = (arr: AudioSearchItem[]) => {
      for (const item of arr) {
        const key = item.audioUrl.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(item);
        }
      }
    };
    if (archiveRes.status === 'fulfilled') appendAll(archiveRes.value);
    if (itunesRes.status === 'fulfilled') appendAll(itunesRes.value);
    return combined.slice(0, 12);
  }

  app.get('/api/songs/search', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan pencarian lagu. Coba sebentar lagi.' });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 140) : '';
    if (q.length < 2) {
      res.status(400).json({ error: 'Kata kunci pencarian lagu minimal 2 karakter.' });
      return;
    }
    try {
      const items = await searchExternalAudioTracks(q);
      res.json({ items });
    } catch {
      res.status(502).json({ error: 'Gagal mencari tautan lagu saat ini.', items: [] });
    }
  });

  app.post('/api/public/songs/add', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan ke playlist lagu. Coba sebentar lagi.' });
      return;
    }

    const body = (req.body || {}) as {
      title?: string;
      artist?: string;
      audioUrl?: string;
      coverUrl?: string;
      duration?: string;
      genre?: string;
      addedBy?: 'admin' | 'buna';
    };

    const rawUrl = typeof body.audioUrl === 'string' ? body.audioUrl.trim().slice(0, 1000) : '';
    if (!rawUrl || !isSafeExternalAudioUrl(rawUrl)) {
      res.status(400).json({ error: 'Tautan audio lagu harus berupa URL http/https yang valid.' });
      return;
    }

    const safeTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 140)
        : 'Lagu Audio';
    const safeArtist =
      typeof body.artist === 'string' && body.artist.trim()
        ? body.artist.trim().slice(0, 100)
        : 'Artis';
    const safeCover =
      typeof body.coverUrl === 'string' && isSafeExternalAudioUrl(body.coverUrl.trim())
        ? body.coverUrl.trim().slice(0, 500)
        : undefined;
    const safeDuration =
      typeof body.duration === 'string' && body.duration.trim()
        ? body.duration.trim().slice(0, 24)
        : undefined;
    const safeGenre =
      typeof body.genre === 'string' && body.genre.trim()
        ? body.genre.trim().slice(0, 48)
        : 'Musik';

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingSongs = Array.isArray(existingPublic.songs)
        ? (existingPublic.songs as Array<Record<string, unknown>>)
        : [];
      const duplicate = existingSongs.find(
        (s) => typeof s.audioUrl === 'string' && s.audioUrl.trim().toLowerCase() === rawUrl.toLowerCase()
      );
      if (duplicate) {
        res.json({ ok: true, duplicate: true, item: duplicate });
        return;
      }

      const newSong = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        title: safeTitle,
        artist: safeArtist,
        audioUrl: rawUrl,
        format: detectAudioFmtServer(rawUrl),
        coverUrl: safeCover,
        duration: safeDuration,
        genre: safeGenre,
        published: true,
        addedBy: body.addedBy === 'admin' ? 'admin' : 'buna',
      };

      const nextSongs = [newSong, ...existingSongs].slice(0, 150);
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        songs: nextSongs,
      });

      res.json({ ok: true, duplicate: false, item: newSong });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan lagu ke playlist saat ini.' });
    }
  });

  app.get('/api/map/geocode', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan pencarian alamat. Coba sebentar lagi.' });
      return;
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 600) : '';
    if (q.length < 2) {
      res.status(400).json({ error: 'Alamat atau koordinat GPS minimal 2 karakter.' });
      return;
    }
    try {
      const items = await searchExternalGeocode(q);
      res.json({ items });
    } catch {
      res.status(502).json({ error: 'Gagal mencari koordinat lokasi saat ini.', items: [] });
    }
  });

  app.post('/api/map/destinations', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan penyimpanan lokasi. Coba sebentar lagi.' });
      return;
    }
    const body = req.body as {
      id?: unknown;
      name?: unknown;
      subtitle?: unknown;
      lat?: unknown;
      lng?: unknown;
      categoryLabel?: unknown;
      addedBy?: unknown;
      createdAt?: unknown;
    };
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      (Math.abs(lat) <= 0.0001 && Math.abs(lng) <= 0.0001)
    ) {
      res.status(400).json({ error: 'Koordinat GPS lokasi tidak valid.' });
      return;
    }

    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    const safeName =
      typeof body?.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : `Pin Lokasi (${fixedLat.toFixed(4)}, ${fixedLng.toFixed(4)})`;
    const safeSubtitle =
      typeof body?.subtitle === 'string' && body.subtitle.trim()
        ? body.subtitle.trim().slice(0, 240)
        : `Koordinat GPS ${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}`;
    const safeCategory =
      typeof body?.categoryLabel === 'string' && body.categoryLabel.trim()
        ? body.categoryLabel.trim().slice(0, 60)
        : 'Pin Google Maps';
    const safeAddedBy = body?.addedBy === 'balqis' ? 'balqis' : 'user';
    const safeId =
      typeof body?.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(body.id.trim())
        ? body.id.trim()
        : `custom-pin-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    const newItem = {
      id: safeId,
      name: safeName,
      subtitle: safeSubtitle,
      lat: fixedLat,
      lng: fixedLng,
      categoryLabel: safeCategory,
      addedBy: safeAddedBy,
      createdAt:
        typeof body?.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
          ? body.createdAt
          : new Date().toISOString(),
    };

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingList = Array.isArray(existingPublic.customMapDestinations)
        ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
        : [];
      const duplicate = existingList.find((d) => {
        const dLat = Number(d?.lat);
        const dLng = Number(d?.lng);
        const dName = typeof d?.name === 'string' ? d.name.trim().toLowerCase() : '';
        return (
          Number.isFinite(dLat) &&
          Number.isFinite(dLng) &&
          Math.abs(dLat - fixedLat) <= 0.0002 &&
          Math.abs(dLng - fixedLng) <= 0.0002 &&
          dName === safeName.toLowerCase()
        );
      });
      if (duplicate) {
        res.json({ ok: true, duplicate: true, item: duplicate });
        return;
      }
      const nextList = [newItem, ...existingList].slice(0, 150);
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        customMapDestinations: nextList,
      });
      cachedFallbackCatalog = null;
      res.json({ ok: true, duplicate: false, item: newItem });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan lokasi ke Peta Bunawan Atelier.' });
    }
  });

  app.patch('/api/map/destinations/:id', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan perubahan nama lokasi. Coba sebentar lagi.' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'ID pin lokasi tidak valid.' });
      return;
    }
    const body = req.body as { name?: unknown };
    const safeName = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (!safeName) {
      res.status(400).json({ error: 'Nama pin lokasi tidak boleh kosong.' });
      return;
    }
    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingList = Array.isArray(existingPublic.customMapDestinations)
        ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
        : [];
      const idx = existingList.findIndex((d) => String(d?.id || '') === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Pin lokasi tidak ditemukan.' });
        return;
      }
      const updatedItem = { ...existingList[idx], name: safeName };
      const nextList = existingList.map((d, i) => (i === idx ? updatedItem : d));
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        customMapDestinations: nextList,
      });
      cachedFallbackCatalog = null;
      res.json({ ok: true, item: updatedItem });
    } catch {
      res.status(500).json({ error: 'Gagal memperbarui nama pin lokasi.' });
    }
  });

  app.delete('/api/map/destinations/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Hanya Admin yang dapat menghapus pin peta permanen.' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'ID pin lokasi tidak valid.' });
      return;
    }
    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingList = Array.isArray(existingPublic.customMapDestinations)
        ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
        : [];
      const nextList = existingList.filter((d) => String(d?.id || '') !== targetId);
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        customMapDestinations: nextList,
      });
      cachedFallbackCatalog = null;
      res.json({ ok: true, customMapDestinations: nextList });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus lokasi dari Peta Bunawan Atelier.' });
    }
  });

  // =========================================================================
  // ONLINE ACCOUNT PRESENCE & NON-PUBLIC DAILY AGENDA (EXCLUDES CASHIER)
  // =========================================================================
  interface ServerOnlineAccount {
    actorKey: string;
    accountKind: 'owner' | 'staff' | 'mitra';
    displayName: string;
    roleLabel: string;
    businessName?: string;
    isCashier: boolean;
    currentScreen?: string;
    lastSeenAt: number;
  }

  type ServerAgendaCategory =
    | 'meeting'
    | 'tugas'
    | 'fitting'
    | 'followup'
    | 'pengiriman'
    | 'konten'
    | 'pribadi'
    | 'lainnya';
  type ServerAgendaPriority = 'rendah' | 'normal' | 'tinggi';
  type ServerAgendaStatus = 'terjadwal' | 'berjalan' | 'selesai' | 'batal';

  interface ServerDailyAgendaItem {
    id: string;
    ownerKey: string;
    ownerName: string;
    ownerRole: string;
    accountKind: 'owner' | 'staff' | 'mitra';
    date: string;
    startTime: string;
    endTime?: string;
    title: string;
    notes?: string;
    location?: string;
    category: ServerAgendaCategory;
    priority: ServerAgendaPriority;
    status: ServerAgendaStatus;
    createdByBuna?: boolean;
    visibility: 'pribadi' | 'tim';
    createdAt: string;
    updatedAt: string;
  }

  const VALID_AGENDA_CATEGORIES = new Set<ServerAgendaCategory>([
    'meeting',
    'tugas',
    'fitting',
    'followup',
    'pengiriman',
    'konten',
    'pribadi',
    'lainnya',
  ]);
  const VALID_AGENDA_PRIORITIES = new Set<ServerAgendaPriority>(['rendah', 'normal', 'tinggi']);
  const VALID_AGENDA_STATUSES = new Set<ServerAgendaStatus>([
    'terjadwal',
    'berjalan',
    'selesai',
    'batal',
  ]);

  const ONLINE_WINDOW_MS = 3 * 60 * 1000;
  const onlineAccountRegistry = new Map<string, ServerOnlineAccount>();

  function pruneOnlineRegistry(): void {
    const cutoff = Date.now() - 10 * 60 * 1000;
    for (const [k, v] of onlineAccountRegistry.entries()) {
      if (v.lastSeenAt < cutoff) {
        onlineAccountRegistry.delete(k);
      }
    }
  }

  function touchOnlinePresence(entry: Omit<ServerOnlineAccount, 'lastSeenAt'>): ServerOnlineAccount {
    pruneOnlineRegistry();
    const prev = onlineAccountRegistry.get(entry.actorKey);
    const updated: ServerOnlineAccount = {
      ...prev,
      ...entry,
      currentScreen: entry.currentScreen || prev?.currentScreen,
      lastSeenAt: Date.now(),
    };
    onlineAccountRegistry.set(entry.actorKey, updated);
    return updated;
  }

  function removeOnlinePresence(actorKey: string): void {
    onlineAccountRegistry.delete(actorKey);
  }

  function listOnlineAccounts(selfKey?: string): Array<ServerOnlineAccount & { isSelf?: boolean }> {
    pruneOnlineRegistry();
    const cutoff = Date.now() - ONLINE_WINDOW_MS;
    return Array.from(onlineAccountRegistry.values())
      .filter((entry) => entry.lastSeenAt >= cutoff)
      .sort((a, b) => {
        if (selfKey && a.actorKey === selfKey) return -1;
        if (selfKey && b.actorKey === selfKey) return 1;
        return b.lastSeenAt - a.lastSeenAt;
      })
      .map((entry) => ({
        ...entry,
        ...(selfKey ? { isSelf: entry.actorKey === selfKey } : {}),
      }));
  }

  function getWibTodayKeyServer(offsetDays = 0): string {
    const dt = new Date(Date.now() + offsetDays * 86400_000);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  }

  function getWibDayNameServer(dateKey: string): string {
    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) return '';
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
    }).format(dt);
  }

  async function resolveRegisteredActor(req: Request): Promise<ServerOnlineAccount | null> {
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const mitraHeader =
      typeof req.headers['x-mitra-authorization'] === 'string'
        ? req.headers['x-mitra-authorization']
        : '';

    const adminSession = authHeader ? await verifyAdminAuthHeader(authHeader).catch(() => null) : null;
    if (adminSession) {
      // All Bunawan owner & staff accounts (including staff cashier) have access to Agenda Harian.
      // Only Mitra cashier accounts remain restricted.
      const actorKey =
        adminSession.accountType === 'owner'
          ? 'owner'
          : `staff:${adminSession.staffId || adminSession.email}`;
      return touchOnlinePresence({
        actorKey,
        accountKind: adminSession.accountType === 'owner' ? 'owner' : 'staff',
        displayName: adminSession.displayName || 'Admin Bunawan',
        roleLabel: adminSession.role || (adminSession.accountType === 'owner' ? 'Owner' : 'Staf Tim'),
        isCashier: false,
      });
    }

    for (const candidate of [mitraHeader, authHeader]) {
      if (!candidate) continue;
      const mitraAuth = await verifyMitraAuthHeader(candidate).catch(() => null);
      if (mitraAuth) {
        const isCashier = mitraAuth.session.role === 'cashier';
        const actorKey = isCashier
          ? `mitra-cashier:${mitraAuth.cashier?.id || mitraAuth.session.username}`
          : `mitra:${mitraAuth.account.id}`;
        return touchOnlinePresence({
          actorKey,
          accountKind: 'mitra',
          displayName: isCashier
            ? mitraAuth.cashier?.fullName || mitraAuth.session.fullName || 'Kasir Mitra'
            : mitraAuth.account.fullName || mitraAuth.account.businessName,
          roleLabel: isCashier
            ? `Kasir Mitra · ${mitraAuth.account.businessName}`
            : `Owner Mitra · ${mitraAuth.account.businessName}`,
          businessName: mitraAuth.account.businessName,
          isCashier,
        });
      }
    }

    return null;
  }

  async function requireEligibleAgendaActor(
    req: Request,
    res: Response
  ): Promise<ServerOnlineAccount | null> {
    const actor = await resolveRegisteredActor(req);
    if (!actor) {
      res.status(401).json({
        error: 'Silakan login dengan akun terdaftar terlebih dahulu untuk mengakses Kalender & Agenda Harian.',
      });
      return null;
    }
    if (actor.isCashier) {
      res.status(403).json({
        error: 'Akses Kalender & Agenda Harian tidak tersedia untuk akun kasir.',
      });
      return null;
    }
    return actor;
  }

  async function listAllAgendaItems(): Promise<ServerDailyAgendaItem[]> {
    const snap = await getStoreSnapshot('account_daily_agendas').catch(() => null);
    const raw = snap && Array.isArray(snap.items) ? snap.items : [];
    return raw.filter(
      (item): item is ServerDailyAgendaItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ServerDailyAgendaItem).id === 'string' &&
        typeof (item as ServerDailyAgendaItem).ownerKey === 'string' &&
        typeof (item as ServerDailyAgendaItem).date === 'string' &&
        typeof (item as ServerDailyAgendaItem).title === 'string'
    );
  }

  async function saveAllAgendaItems(items: ServerDailyAgendaItem[]): Promise<void> {
    await upsertStoreSnapshot('account_daily_agendas', {
      items: items.slice(0, 1500),
      updatedAt: new Date().toISOString(),
    });
  }

  function sanitizeAgendaCategory(raw: unknown): ServerAgendaCategory {
    const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (VALID_AGENDA_CATEGORIES.has(s as ServerAgendaCategory)) return s as ServerAgendaCategory;
    if (/rapat|meeting|diskusi|koordinasi/.test(s)) return 'meeting';
    if (/fit|coba|ukur|baju/.test(s)) return 'fitting';
    if (/follow|konfirmasi|tagih|hubungi|chat/.test(s)) return 'followup';
    if (/kirim|kurir|paket|antar|resi|pickup/.test(s)) return 'pengiriman';
    if (/konten|live|shoot|foto|video|reels|tiktok/.test(s)) return 'konten';
    if (/pribadi|personal|keluarga/.test(s)) return 'pribadi';
    if (/tugas|task|kerja|stok|cek|rekap/.test(s)) return 'tugas';
    return 'lainnya';
  }

  function sanitizeAgendaPriority(raw: unknown): ServerAgendaPriority {
    const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (VALID_AGENDA_PRIORITIES.has(s as ServerAgendaPriority)) return s as ServerAgendaPriority;
    if (/tinggi|urgent|penting|mendesak|high/.test(s)) return 'tinggi';
    if (/rendah|santai|low/.test(s)) return 'rendah';
    return 'normal';
  }

  function sanitizeAgendaStatus(raw: unknown): ServerAgendaStatus {
    const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return VALID_AGENDA_STATUSES.has(s as ServerAgendaStatus) ? (s as ServerAgendaStatus) : 'terjadwal';
  }

  function parseSmartAgendaFallback(text: string, defaultDate: string) {
    const lower = text.toLowerCase();
    let date = /^\d{4}-\d{2}-\d{2}$/.test(defaultDate) ? defaultDate : getWibTodayKeyServer();

    if (/\blusa\b/.test(lower)) {
      date = getWibTodayKeyServer(2);
    } else if (/\bbesok\b/.test(lower)) {
      date = getWibTodayKeyServer(1);
    } else if (/\bhari ini\b/.test(lower)) {
      date = getWibTodayKeyServer(0);
    } else {
      const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
      if (isoMatch) {
        date = isoMatch[1];
      } else {
        const dayNames: Array<{ rx: RegExp; dow: number }> = [
          { rx: /\bminggu\b/i, dow: 0 },
          { rx: /\bsenin\b/i, dow: 1 },
          { rx: /\bselasa\b/i, dow: 2 },
          { rx: /\brabu\b/i, dow: 3 },
          { rx: /\bkamis\b/i, dow: 4 },
          { rx: /\bjum['’]?at\b/i, dow: 5 },
          { rx: /\bsabtu\b/i, dow: 6 },
        ];
        const todayKey = getWibTodayKeyServer(0);
        const [ty, tm, td] = todayKey.split('-').map(Number);
        const todayDow = new Date(Date.UTC(ty, tm - 1, td, 12, 0, 0)).getUTCDay();
        for (const dn of dayNames) {
          if (dn.rx.test(lower)) {
            const diff = (dn.dow - todayDow + 7) % 7 || 7;
            date = getWibTodayKeyServer(diff);
            break;
          }
        }
      }
    }

    let startTime = '09:00';
    let endTime = '10:00';
    const rangeMatch = text.match(
      /\b(\d{1,2})[:.](\d{2})\s*(?:-|sampai|s\/?d|hingga)\s*(\d{1,2})[:.](\d{2})\b/i
    );
    if (rangeMatch) {
      const sh = Math.min(23, Number(rangeMatch[1]));
      const sm = Math.min(59, Number(rangeMatch[2]));
      const eh = Math.min(23, Number(rangeMatch[3]));
      const em = Math.min(59, Number(rangeMatch[4]));
      startTime = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
      endTime = `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
    } else {
      const tMatch = text.match(
        /\b(?:jam|pukul)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam)?\b/i
      );
      if (tMatch && (tMatch[2] || tMatch[3] || /\b(?:jam|pukul)\s*\d/i.test(tMatch[0]))) {
        let h = Number(tMatch[1]);
        const m = Number(tMatch[2] || '0');
        const period = (tMatch[3] || '').toLowerCase();
        if ((period === 'siang' || period === 'sore') && h >= 1 && h < 12) h += 12;
        if (period === 'malam' && h >= 1 && h < 12) h += 12;
        if (h === 12 && period === 'malam') h = 0;
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
          startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          endTime = `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        }
      }
    }

    const locMatch = text.match(/\bdi\s+([^,.;!?]{3,70})/i);
    const location = locMatch
      ? locMatch[1]
          .replace(/\s+(?:prioritas|urgent|penting|jam|pukul|besok|lusa|hari ini|untuk).*$/i, '')
          .trim()
          .slice(0, 120)
      : '';

    const category = sanitizeAgendaCategory(lower);
    const priority = sanitizeAgendaPriority(lower);

    const cleanedTitle = text
      .replace(/\b(tolong|buna|bantu|buatkan|tambahkan|catat|jadwalkan|agenda|jadwal|hari ini|besok|lusa)\b/gi, ' ')
      .replace(/\b(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?(?:\s*(?:pagi|siang|sore|malam))?(?:\s*(?:-|sampai|s\/?d|hingga)\s*\d{1,2}(?:[:.]\d{2})?)?\b/gi, ' ')
      .replace(/\bprioritas\s+(?:tinggi|normal|rendah|urgent|penting)\b/gi, ' ')
      .replace(/\b(senin|selasa|rabu|kamis|jum['’]?at|sabtu|minggu)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);

    return {
      title: cleanedTitle.length >= 3 ? cleanedTitle : text.trim().slice(0, 100),
      date,
      startTime,
      endTime,
      location,
      notes: text.trim().slice(0, 300),
      category,
      priority,
      visibility: /\b(tim|bersama|semua|shared)\b/.test(lower) ? ('tim' as const) : ('pribadi' as const),
    };
  }

  async function parseSmartAgendaWithBuna(
    rawText: string,
    defaultDate: string,
    actorName: string
  ) {
    const fallback = parseSmartAgendaFallback(rawText, defaultDate);
    const gemini = getGeminiClient();
    if (!gemini) return { draft: fallback, source: 'fallback' as const };
    try {
      const todayKey = getWibTodayKeyServer(0);
      const dayName = getWibDayNameServer(todayKey);
      const prompt = [
        `Kamu adalah Buna, asisten penjadwalan Bunawan Atelier.`,
        `Pengguna login: ${actorName}.`,
        `Tanggal hari ini (WIB): ${todayKey} (${dayName}). Tanggal pilihan di kalender: ${defaultDate}.`,
        `Ekstrak permintaan agenda berikut menjadi JSON valid SAJA tanpa markdown:`,
        `{"title":"...","date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","location":"...","notes":"...","category":"meeting|tugas|fitting|followup|pengiriman|konten|pribadi|lainnya","priority":"rendah|normal|tinggi","visibility":"pribadi|tim"}`,
        `Permintaan: "${rawText.slice(0, 400)}"`,
      ].join('\n');
      const result = await withTimeout(
        gemini.client.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
        4500,
        'buna-agenda-assist'
      );
      const rawJson = (result.text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      return {
        source: 'buna-ai' as const,
        draft: {
          title:
            typeof parsed.title === 'string' && parsed.title.trim().length >= 2
              ? parsed.title.trim().slice(0, 120)
              : fallback.title,
          date:
            typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
              ? parsed.date.trim()
              : fallback.date,
          startTime:
            typeof parsed.startTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.startTime.trim())
              ? parsed.startTime.trim()
              : fallback.startTime,
          endTime:
            typeof parsed.endTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.endTime.trim())
              ? parsed.endTime.trim()
              : fallback.endTime,
          location:
            typeof parsed.location === 'string' ? parsed.location.trim().slice(0, 140) : fallback.location,
          notes:
            typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 500) : fallback.notes,
          category: sanitizeAgendaCategory(parsed.category ?? fallback.category),
          priority: sanitizeAgendaPriority(parsed.priority ?? fallback.priority),
          visibility: parsed.visibility === 'tim' ? ('tim' as const) : fallback.visibility,
        },
      };
    } catch {
      return { draft: fallback, source: 'fallback' as const };
    }
  }

  app.post('/api/presence/heartbeat', async (req: Request, res: Response) => {
    const actor = await resolveRegisteredActor(req);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Tidak ada sesi akun terdaftar aktif.' });
      return;
    }
    const body = (req.body || {}) as { currentScreen?: unknown };
    const screen =
      typeof body.currentScreen === 'string' ? body.currentScreen.trim().slice(0, 40) : undefined;
    touchOnlinePresence({
      actorKey: actor.actorKey,
      accountKind: actor.accountKind,
      displayName: actor.displayName,
      roleLabel: actor.roleLabel,
      businessName: actor.businessName,
      isCashier: actor.isCashier,
      currentScreen: screen,
    });
    res.json({ ok: true, actorKey: actor.actorKey, onlineCount: listOnlineAccounts().length });
  });

  app.post('/api/presence/logout', async (req: Request, res: Response) => {
    const actor = await resolveRegisteredActor(req);
    if (actor) {
      removeOnlinePresence(actor.actorKey);
    }
    res.json({ ok: true });
  });

  app.get('/api/presence/online', async (req: Request, res: Response) => {
    const actor = await resolveRegisteredActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Hanya akun terdaftar yang sedang login dapat melihat status online.' });
      return;
    }
    res.json({
      self: actor,
      accounts: listOnlineAccounts(actor.actorKey),
      windowSeconds: Math.round(ONLINE_WINDOW_MS / 1000),
    });
  });

  app.get('/api/agenda/items', async (req: Request, res: Response) => {
    const actor = await requireEligibleAgendaActor(req, res);
    if (!actor) return;
    try {
      const monthFilter =
        typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month.trim())
          ? req.query.month.trim()
          : '';
      const dateFilter =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
          ? req.query.date.trim()
          : '';
      const all = await listAllAgendaItems();
      const visible = all
        .filter((item) => item.ownerKey === actor.actorKey || item.visibility === 'tim')
        .filter((item) => {
          if (dateFilter) return item.date === dateFilter;
          if (monthFilter) return item.date.startsWith(`${monthFilter}-`);
          return true;
        })
        .sort((a, b) => {
          const dCmp = a.date.localeCompare(b.date);
          if (dCmp !== 0) return dCmp;
          return (a.startTime || '').localeCompare(b.startTime || '');
        });
      res.json({ items: visible, actor, onlineAccounts: listOnlineAccounts(actor.actorKey) });
    } catch {
      res.status(500).json({ error: 'Gagal memuat agenda harian.' });
    }
  });

  app.post('/api/agenda/items', async (req: Request, res: Response) => {
    const actor = await requireEligibleAgendaActor(req, res);
    if (!actor) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    if (title.length < 2) {
      res.status(400).json({ error: 'Judul agenda minimal 2 karakter.' });
      return;
    }
    const rawDate = typeof body.date === 'string' ? body.date.trim() : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getWibTodayKeyServer(0);
    const rawStart = typeof body.startTime === 'string' ? body.startTime.trim() : '';
    const startTime = /^\d{2}:\d{2}$/.test(rawStart) ? rawStart : '09:00';
    const rawEnd = typeof body.endTime === 'string' ? body.endTime.trim() : '';
    const endTime = /^\d{2}:\d{2}$/.test(rawEnd) ? rawEnd : '';
    const nowIso = new Date().toISOString();
    const newItem: ServerDailyAgendaItem = {
      id: `agd-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      ownerKey: actor.actorKey,
      ownerName: actor.displayName,
      ownerRole: actor.roleLabel,
      accountKind: actor.accountKind,
      date,
      startTime,
      ...(endTime ? { endTime } : {}),
      title,
      ...(typeof body.notes === 'string' && body.notes.trim()
        ? { notes: body.notes.trim().slice(0, 500) }
        : {}),
      ...(typeof body.location === 'string' && body.location.trim()
        ? { location: body.location.trim().slice(0, 140) }
        : {}),
      category: sanitizeAgendaCategory(body.category),
      priority: sanitizeAgendaPriority(body.priority),
      status: sanitizeAgendaStatus(body.status),
      ...(body.createdByBuna ? { createdByBuna: true } : {}),
      visibility: body.visibility === 'tim' ? 'tim' : 'pribadi',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    try {
      const all = await listAllAgendaItems();
      const mine = all.filter((i) => i.ownerKey === actor.actorKey);
      if (mine.length >= 250) {
        res.status(400).json({ error: 'Batas maksimum 250 agenda per akun tercapai. Hapus agenda lama terlebih dahulu.' });
        return;
      }
      await saveAllAgendaItems([newItem, ...all]);
      res.status(201).json({ ok: true, item: newItem });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan agenda harian.' });
    }
  });

  app.put('/api/agenda/items/:id', async (req: Request, res: Response) => {
    const actor = await requireEligibleAgendaActor(req, res);
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'ID agenda tidak valid.' });
      return;
    }
    try {
      const all = await listAllAgendaItems();
      const idx = all.findIndex((i) => i.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Agenda tidak ditemukan.' });
        return;
      }
      const existing = all[idx];
      if (existing.ownerKey !== actor.actorKey && actor.accountKind !== 'owner') {
        res.status(403).json({ error: 'Anda hanya dapat mengubah agenda milik akun Anda sendiri.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const nextTitle =
        body.title !== undefined
          ? typeof body.title === 'string' && body.title.trim().length >= 2
            ? body.title.trim().slice(0, 120)
            : existing.title
          : existing.title;
      const nextDate =
        typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
          ? body.date.trim()
          : existing.date;
      const nextStart =
        typeof body.startTime === 'string' && /^\d{2}:\d{2}$/.test(body.startTime.trim())
          ? body.startTime.trim()
          : existing.startTime;
      const nextEnd =
        body.endTime !== undefined
          ? typeof body.endTime === 'string' && /^\d{2}:\d{2}$/.test(body.endTime.trim())
            ? body.endTime.trim()
            : undefined
          : existing.endTime;

      const updated: ServerDailyAgendaItem = {
        ...existing,
        title: nextTitle,
        date: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        notes:
          body.notes !== undefined
            ? typeof body.notes === 'string'
              ? body.notes.trim().slice(0, 500) || undefined
              : existing.notes
            : existing.notes,
        location:
          body.location !== undefined
            ? typeof body.location === 'string'
              ? body.location.trim().slice(0, 140) || undefined
              : existing.location
            : existing.location,
        category: body.category !== undefined ? sanitizeAgendaCategory(body.category) : existing.category,
        priority: body.priority !== undefined ? sanitizeAgendaPriority(body.priority) : existing.priority,
        status: body.status !== undefined ? sanitizeAgendaStatus(body.status) : existing.status,
        visibility:
          body.visibility !== undefined
            ? body.visibility === 'tim'
              ? 'tim'
              : 'pribadi'
            : existing.visibility,
        updatedAt: new Date().toISOString(),
      };
      const nextAll = all.map((i, ix) => (ix === idx ? updated : i));
      await saveAllAgendaItems(nextAll);
      res.json({ ok: true, item: updated });
    } catch {
      res.status(500).json({ error: 'Gagal memperbarui agenda harian.' });
    }
  });

  app.delete('/api/agenda/items/:id', async (req: Request, res: Response) => {
    const actor = await requireEligibleAgendaActor(req, res);
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    try {
      const all = await listAllAgendaItems();
      const existing = all.find((i) => i.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Agenda tidak ditemukan.' });
        return;
      }
      if (existing.ownerKey !== actor.actorKey && actor.accountKind !== 'owner') {
        res.status(403).json({ error: 'Anda hanya dapat menghapus agenda milik akun Anda sendiri.' });
        return;
      }
      await saveAllAgendaItems(all.filter((i) => i.id !== id));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Gagal menghapus agenda harian.' });
    }
  });

  app.post('/api/agenda/assist', async (req: Request, res: Response) => {
    const actor = await requireEligibleAgendaActor(req, res);
    if (!actor) return;
    const body = (req.body || {}) as { text?: unknown; selectedDate?: unknown };
    const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, 400) : '';
    if (rawText.length < 3) {
      res.status(400).json({ error: 'Tuliskan deskripsi agenda minimal 3 karakter agar Buna dapat membantu.' });
      return;
    }
    const defaultDate =
      typeof body.selectedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.selectedDate.trim())
        ? body.selectedDate.trim()
        : getWibTodayKeyServer(0);
    const result = await parseSmartAgendaWithBuna(rawText, defaultDate, actor.displayName);
    res.json({ ok: true, draft: result.draft, source: result.source });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'public-visitor';
    if (!checkAiChatRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak pesan berturut-turut. Mohon tunggu sebentar sebelum bertanya kembali.',
      });
      return;
    }

    const body = req.body as {
      messages?: IncomingChatMessage[];
      settings?: IncomingAiSettings;
      catalogSummary?: string;
      fastMode?: boolean;
      agentRole?: 'stylist' | 'customer-care' | 'admin';
    };
    const isFastMode = Boolean(body?.fastMode);

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .filter(
        (m): m is IncomingChatMessage =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-10);

    if (cleanedMessages.length === 0) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const verifiedAdminSession = await verifyAdminAuthHeader(req.headers.authorization);
    const isVerifiedAdmin = Boolean(verifiedAdminSession);
    const activeRegisteredActor = await resolveRegisteredActor(req).catch(() => null);

    const requestedRole = body?.agentRole;
    const effectiveAgentRole: StylistAgentRole =
      requestedRole === 'customer-care'
        ? 'customer-care'
        : requestedRole === 'admin' && isVerifiedAdmin
          ? 'admin'
          : 'stylist';

    const rawSettings = body?.settings || {};
    const effectiveAssistantName =
      effectiveAgentRole === 'customer-care'
        ? 'BALQIS'
        : (rawSettings.assistantName?.trim() && rawSettings.assistantName.trim().toLowerCase() !== 'balqis'
            ? rawSettings.assistantName.trim()
            : 'BUNA');
    const settings: IncomingAiSettings = {
      ...rawSettings,
      assistantName: effectiveAssistantName,
    };

    const offTopicReply = checkOffTopicGuard(cleanedMessages, effectiveAssistantName);
    if (offTopicReply) {
      res.json({
        reply: offTopicReply,
        modelUsed: 'stylist-corridor-guard',
        agentRole: effectiveAgentRole,
        agentName: effectiveAssistantName,
      });
      return;
    }

    let adminAssistantContext = '';
    if (isVerifiedAdmin && verifiedAdminSession) {
      try {
        const [privSnap, pubSnap, notifs, staffList, mitraList] = await Promise.all([
          getStoreSnapshot('admin_private').catch(() => null),
          getStoreSnapshot('public_catalog').catch(() => null),
          listAdminNotifications().catch(() => []),
          verifiedAdminSession.accountType === 'owner'
            ? listStaffAccounts().catch(() => [])
            : Promise.resolve([]),
          verifiedAdminSession.accountType === 'owner'
            ? listMitraAccounts().catch(() => [])
            : Promise.resolve([]),
        ]);
        const rawOrders =
          privSnap && Array.isArray((privSnap as Record<string, unknown>).orders)
            ? ((privSnap as Record<string, unknown>).orders as Array<Record<string, unknown>>)
            : [];
        const rawProducts =
          pubSnap && Array.isArray((pubSnap as Record<string, unknown>).products)
            ? ((pubSnap as Record<string, unknown>).products as Array<Record<string, unknown>>)
            : [];
        const paidOrders = rawOrders.filter((o) => String(o.status || '') === 'Lunas');
        const bookingOrders = rawOrders.filter((o) => String(o.status || '') === 'Booking');
        const paidRevenue = paidOrders.reduce(
          (sum, o) => sum + (Number(o.total) || 0),
          0
        );
        const unreadNotifCount = notifs.filter((n) => !n.read).length;
        const activeProdCount = rawProducts.filter((p) => p.active !== false).length;
        const pendingMitraCount = mitraList.filter((m) => m.status === 'pending').length;

        const isOwner = verifiedAdminSession.accountType === 'owner';
        const allowedTabsLabel = isOwner
          ? 'SEMUA TAB (Akses Penuh Owner)'
          : verifiedAdminSession.allowedTabs.join(', ');

        adminAssistantContext = [
          '',
          '[MODE ASISTEN ADMIN — KENDALI PENUH AKTIF]',
          `Akun Admin Aktif: ${verifiedAdminSession.displayName} (${verifiedAdminSession.role}) · Status Sesi: LOGIN PERMANEN HINGGA LOGOUT EKSPLISIT.`,
          `Cakupan Izin Tab: ${allowedTabsLabel}`,
          `Ringkasan Server Live: Total Pesanan ${rawOrders.length} (Lunas: ${paidOrders.length}, Booking/Menunggu: ${bookingOrders.length}) | Omzet Lunas: Rp ${Math.round(paidRevenue).toLocaleString('id-ID')} | Produk Aktif: ${activeProdCount}/${rawProducts.length} | Notifikasi Admin Belum Dibaca: ${unreadNotifCount}${isOwner ? ` | Akun Tim: ${staffList.length} | Pendaftaran Mitra Menunggu Verifikasi: ${pendingMitraCount}` : ''}.`,
          'PERAN & ATURAN ASISTEN ADMIN:',
          '- Kamu adalah Asisten Admin utama Bunawan Atelier dengan kendali penuh selama akun admin sedang login.',
          '- JANGAN pernah melakukan logout otomatis atau mengakhiri sesi login admin. Sesi admin tetap aktif selama admin belum menekan Logout secara eksplisit.',
          '- Layani seluruh perintah pengelolaan toko dengan sigap, sopan, dan akurat menggunakan tag aksi tersembunyi di akhir balasan:',
          '  * Buka tab admin apa pun (notifications, analytics, sales-report, orders, whatsapp, products, branches, shipping, mitra, kasir-qr, marketing, preloved, jastip, movies, diary, calendar, payment, integrations, apk-apps, ai, theme, team, profile): [[BALQIS_ACTION:{"type":"admin_tab","tab":"NAMA_TAB"}]]',
          '  * Validasi / ubah status pesanan menjadi Lunas: [[BALQIS_ACTION:{"type":"admin_validate_order","orderId":"ORD-XXX"}]]',
          '  * Hapus pesanan: [[BALQIS_ACTION:{"type":"admin_delete_order","orderId":"ORD-XXX"}]]',
          '  * Tandai semua notifikasi admin sudah dibaca: [[BALQIS_ACTION:{"type":"admin_read_notifications"}]]',
          '  * Segarkan analitik pengunjung & log IP/negara: [[BALQIS_ACTION:{"type":"admin_refresh_analytics"}]]',
          '  * Aktifkan / nonaktifkan produk: [[BALQIS_ACTION:{"type":"admin_toggle_product","query":"NAMA_PRODUK","active":false}]]',
          '  * Ubah harga jual produk: [[BALQIS_ACTION:{"type":"admin_update_product_price","query":"NAMA_PRODUK","price":150000}]]',
          '  * Atur PPN kasir: [[BALQIS_ACTION:{"type":"admin_set_tax","enabled":true,"ratePercent":10}]]',
          '  * Aktifkan / nonaktifkan data demo: [[BALQIS_ACTION:{"type":"admin_toggle_demo_data","enabled":false}]]',
          '  * Sinkronkan semua perubahan admin ke server sekarang: [[BALQIS_ACTION:{"type":"admin_sync"}]]',
          '  * Tambah/simpan lagu YouTube permanen ke My Channel, tambah/simpan lokasi Google Maps permanen ke Peta Bunawan, atau ganti tema webapp.',
        ].join('\n');
      } catch {
        // Keep base admin instruction safely if stats lookup fails
      }
    } else {
      adminAssistantContext =
        '\n\n[BATAS AKSES PUBLIK]\nPengguna saat ini belum login sebagai Admin. Jangan pernah menjalankan perintah perubahan admin (validasi order, hapus order, ubah harga/stok, atur pajak) atau mengarang angka omzet privat; arahkan dengan ramah ke halaman Login Admin terlebih dahulu.';
    }

    let salesKnowledgeBlock = '';
    let agentCharacterBlock = '';
    let recommendedProductIds: number[] = [];
    let recommendedPrelovedIds: number[] = [];
    try {
      const [livePubSnap, liveMitraSnap] = await Promise.all([
        getCachedPublicCatalogSnapshot(),
        getStoreSnapshot('mitra_products').catch(() => null),
      ]);
      const publicCatalogObj =
        livePubSnap && typeof livePubSnap === 'object'
          ? (livePubSnap as Record<string, unknown>)
          : null;
      const savedAiObj =
        publicCatalogObj &&
        publicCatalogObj.aiSettings &&
        typeof publicCatalogObj.aiSettings === 'object'
          ? (publicCatalogObj.aiSettings as Record<string, unknown>)
          : null;
      const serverProfiles = normalizeAiAgentProfiles(
        savedAiObj?.agentProfiles as Record<string, unknown> | undefined
      );
      if (effectiveAgentRole === 'customer-care') {
        agentCharacterBlock = `\n\n${buildAgentCharacterPromptBlock(serverProfiles.balqis)}`;
      } else if (effectiveAgentRole === 'stylist') {
        agentCharacterBlock = `\n\n${buildAgentCharacterPromptBlock(serverProfiles.buna)}`;
      }
      const rawMitraList =
        liveMitraSnap && Array.isArray((liveMitraSnap as Record<string, unknown>).products)
          ? ((liveMitraSnap as Record<string, unknown>).products as Array<Record<string, unknown>>)
          : [];
      const salesKnowledge = buildSalesKnowledgePromptBlock({
        messages: cleanedMessages,
        publicCatalog: publicCatalogObj,
        mitraProducts: rawMitraList,
      });
      salesKnowledgeBlock = `\n\n${salesKnowledge.promptBlock}`;
      recommendedProductIds = salesKnowledge.matchedProductIds;
      recommendedPrelovedIds = salesKnowledge.matchedPrelovedIds;
    } catch {
      // Keep chat running safely even if snapshot read temporarily fails
    }

    const fastVoiceHint = isFastMode
      ? '\n\n[MODE RESPON CEPAT OBROLAN SUARA]\nJawab dengan suara batin yang halus, hangat, bersahabat, alami seperti manusia, langsung ke inti dalam 1 sampai 3 kalimat singkat siap ucap dengan jeda koma lembut tanpa daftar poin panjang.'
      : '';
    let registeredIdentityContext = '';
    try {
      const todayKey = getWibTodayKeyServer(0);
      const upcomingEnd = getWibTodayKeyServer(7);
      const todayName = getWibDayNameServer(todayKey);
      if (activeRegisteredActor) {
        const onlineList = listOnlineAccounts(activeRegisteredActor.actorKey);
        const onlineSummary = onlineList
          .slice(0, 20)
          .map((u) => {
            const agoSec = Math.max(0, Math.round((Date.now() - u.lastSeenAt) / 1000));
            const agoLabel = agoSec < 45 ? 'baru saja aktif' : `${Math.max(1, Math.round(agoSec / 60))} mnt lalu`;
            return `- ${u.displayName} (${u.roleLabel}${u.isSelf ? ', AKUN INI' : ''}${u.isCashier ? ', KASIR MITRA — tanpa akses agenda' : ''}) · ${u.currentScreen ? `layar: ${u.currentScreen} · ` : ''}${agoLabel}`;
          })
          .join('\n');

        let agendaSummaryLines = '';
        if (!activeRegisteredActor.isCashier) {
          const allAgenda = await listAllAgendaItems().catch(() => []);
          const myUpcoming = allAgenda
            .filter(
              (a) =>
                (a.ownerKey === activeRegisteredActor.actorKey || a.visibility === 'tim') &&
                a.date >= todayKey &&
                a.date <= upcomingEnd &&
                a.status !== 'batal'
            )
            .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
            .slice(0, 12);
          agendaSummaryLines =
            myUpcoming.length > 0
              ? myUpcoming
                  .map(
                    (a) =>
                      `  * [${a.date} ${a.startTime}${a.endTime ? `-${a.endTime}` : ''}] ${a.title} (${a.category}, prioritas: ${a.priority}, status: ${a.status}${a.location ? `, di ${a.location}` : ''}${a.visibility === 'tim' ? ', agenda tim' : ''})`
                  )
                  .join('\n')
              : '  * Belum ada agenda terdaftar untuk 7 hari ke depan.';
        }

        registeredIdentityContext = [
          '',
          '[IDENTITAS AKUN LOGIN & DAFTAR AKUN ONLINE TERKINI]',
          `Hari ini (WIB): ${todayKey} (${todayName}).`,
          `Pengguna yang sedang chat/berbicara denganmu: ${activeRegisteredActor.displayName} | Role: ${activeRegisteredActor.roleLabel} | Status: TERDAFTAR & LOGIN${activeRegisteredActor.isCashier ? ' (Akun Kasir Mitra — TIDAK memiliki akses Kalender & Agenda Harian)' : ' (Berhak mengakses & menambahkan Kalender & Agenda Harian)'}.`,
          `Total akun terdaftar yang sedang ONLINE sekarang: ${onlineList.length}`,
          onlineSummary || '- Belum ada akun terdaftar lain yang terdeteksi online.',
          ...(activeRegisteredActor.isCashier
            ? [
                'ATURAN KASIR MITRA: Akun kasir mitra TIDAK boleh mengakses atau membuat Kalender & Agenda Harian pribadi/tim. Jika diminta, jelaskan dengan ramah bahwa fitur ini khusus Owner, seluruh Staf Bunawan, dan Pemilik Mitra yang sudah login.',
              ]
            : [
                'Agenda Harian Pengguna (7 hari ke depan):',
                agendaSummaryLines,
                'KEMAMPUAN BANTU ISI AGENDA HARIAN (BUNA):',
                '- Jika pengguna meminta menambahkan/mencatat/menjadwalkan agenda harian (contoh: "tambahkan jadwal meeting besok jam 10 di Plaza Indonesia"), konfirmasi dengan ramah dan sertakan tag tersembunyi di akhir balasan:',
                '  [[BALQIS_ACTION:{"type":"agenda_create","title":"JUDUL","date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","category":"meeting|tugas|fitting|followup|pengiriman|konten|pribadi|lainnya","priority":"rendah|normal|tinggi","location":"LOKASI_OPSIONAL","notes":"CATATAN_OPSIONAL","visibility":"pribadi|tim"}]]',
                '- Pastikan date berformat YYYY-MM-DD berdasarkan tanggal hari ini di atas (besok = +1 hari, lusa = +2 hari).',
                '- Jika pengguna menanyakan siapa saja akun yang sedang online / login, jawab akurat berdasarkan daftar akun online di atas.',
              ]),
        ].join('\n');
      } else {
        registeredIdentityContext = [
          '',
          '[STATUS AKSES PUBLIK]',
          `Pengguna saat ini adalah pengunjung publik (BELUM LOGIN ke akun terdaftar).`,
          'JANGAN pernah membocorkan daftar nama/status akun online maupun isi agenda pribadi/tim kepada pengunjung publik.',
          'Jika pengunjung meminta membuka/membuat Kalender & Agenda Harian pribadi atau bertanya siapa akun yang sedang online, jelaskan dengan ramah bahwa fitur tersebut khusus akun terdaftar yang sudah login (Owner, seluruh Staf Bunawan, dan Pemilik Mitra).',
        ].join('\n');
      }
    } catch {
      // keep chat running even if presence/agenda lookup fails
    }

    const systemInstruction = `${buildSystemInstruction(settings, body?.catalogSummary, effectiveAgentRole)}${agentCharacterBlock}${salesKnowledgeBlock}${adminAssistantContext}${registeredIdentityContext}${fastVoiceHint}`;
    const lastUserText = [...cleanedMessages].reverse().find((m) => m.role === 'user')?.text || '';
    const needsExternalSearch = shouldPerformExternalFashionSearch(lastUserText);
    const needsYouTubeLookup =
      !(/\b(?:nyanyi(?:in|kan)?|menyanyi|bernyanyi|karaoke\s+sendiri|my\s*diary|musik\s+diary)\b/i.test(
        lastUserText
      )) &&
      (/\b(youtube|yt|playlist|my\s*channel|video\s+youtube|link\s+video|link\s+lagu|youtu\.be|bunawan\s+atelier\s+playlist|playlist\s+bunawan)\b/i.test(
        lastUserText
      ) ||
        /\b(?:cari(?:kan|in)?|putar(?:kan)?|play|main(?:kan)?|setel|tambah(?:kan|in)?|masukkan|masukin|simpan|dengar(?:kan)?)\s+(?:lagu|musik|video\s+musik|klip|mv|ost|tembang)\b/i.test(
          lastUserText
        ));
    const needsSongLookup =
      !(/\b(youtube|yt|youtu\.be|my\s*channel|video)\b/i.test(lastUserText)) &&
      (/\b(mp3|m4a|wav|ogg|flac|aac|tab\s+lagu|pemutar\s+lagu|playlist\s+lagu|audio)\b/i.test(
        lastUserText
      ) ||
        /\b(?:cari(?:kan|in)?|putar(?:kan)?|play|main(?:kan)?|setel|tambah(?:kan|in)?|masukkan|masukin|simpan|dengar(?:kan)?)\s+(?:lagu|musik|track|tembang)\b/i.test(
          lastUserText
        ));
    const needsMapGeocode =
      Boolean(parseDirectGpsCoordinates(lastUserText)) ||
      /(?:maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(
        lastUserText
      ) ||
      (/\b(tambah(?:kan)?|masukkan|masukin|simpan|pin|tandai|daftarkan|cari(?:kan|in)?|temukan|telusuri|buka(?:kan)?|arahkan)\b/i.test(
        lastUserText
      ) &&
        /\b(alamat|lokasi|tempat|koordinat|kordinat|gps|peta|map|google\s*maps?|gmaps?|googlemap|destinasi|tujuan|kafe|cafe|restoran|resto|hotel|mall|mal|stasiun|bandara|rumah\s+sakit|kampus|sekolah|kantor|apotek|spbu|wisata|taman)\b/i.test(
          lastUserText
        ));

    const gemini = getGeminiClient();
    const xaiGrokKey =
      cleanSecretKey(process.env.XAI_API_KEY) || cleanSecretKey(process.env.GROK_API_KEY);
    const openrouterKey = cleanSecretKey(process.env.OPENROUTER_API_KEY);
    const groqKey = cleanSecretKey(process.env.GROQ_API_KEY);

    interface EnrichedExternalBundle {
      contextText: string;
      sources: Array<{ title: string; url: string }>;
    }

    let externalBundlePromise: Promise<EnrichedExternalBundle> | null = null;
    const getExternalBundle = () => {
      if (!externalBundlePromise) {
        externalBundlePromise = (async () => {
          const [extRes, ytResults, songResults, geoResults] = await Promise.all([
            needsExternalSearch
              ? withTimeout(
                  fetchExternalFashionResearch(lastUserText),
                  4_800,
                  'external-research'
                ).catch(() => ({ triggered: false, query: '', sources: [], contextText: '' }))
              : Promise.resolve({ triggered: false, query: '', sources: [], contextText: '' }),
            needsYouTubeLookup
              ? withTimeout(searchExternalYouTube(lastUserText), 4_800, 'youtube-search').catch(
                  () => []
                )
              : Promise.resolve([]),
            needsSongLookup
              ? withTimeout(searchExternalAudioTracks(lastUserText), 4_800, 'song-search').catch(
                  () => []
                )
              : Promise.resolve([]),
            needsMapGeocode
              ? withTimeout(searchExternalGeocode(lastUserText), 4_800, 'map-geocode').catch(
                  () => []
                )
              : Promise.resolve([]),
          ]);

          const sections: string[] = [];
          const sources: Array<{ title: string; url: string }> = [];
          const seenUrls = new Set<string>();
          const pushSource = (title: string, url: string) => {
            if (url && /^https?:\/\//i.test(url) && !seenUrls.has(url)) {
              seenUrls.add(url);
              sources.push({ title, url });
            }
          };

          if (extRes.contextText) {
            sections.push(extRes.contextText);
          }
          extRes.sources.forEach((s) => pushSource(s.title, s.url));

          if (songResults.length > 0) {
            sections.push(
              [
                '[HASIL PENCARIAN LAGU MP3/AUDIO TERVERIFIKASI UNTUK TAB LAGU HIBURAN]',
                ...songResults.slice(0, 4).map(
                  (s, i) =>
                    `${i + 1}. Judul: "${s.title}" | Artis: ${s.artist} | Format: ${s.format.toUpperCase()} | Durasi: ${s.duration || '-'}\n   Audio URL: ${s.audioUrl}${s.coverUrl ? ` | Cover: ${s.coverUrl}` : ''}`
                ),
                'INSTRUKSI TAB LAGU (KENDALI PENUH BUNA): Kamu dapat menambahkan dan memutar lagu MP3/M4A/WAV/OGG langsung di pemutar lagu global (terus berjalan saat berpindah halaman!). Pilih hasil paling cocok lalu sertakan persis di akhir balasan:\n[[BALQIS_ACTION:{"type":"add_song_playlist","title":"JUDUL","artist":"ARTIS","audioUrl":"AUDIO_URL","coverUrl":"COVER_URL","duration":"DURASI","genre":"Musik","openHiburan":false,"autoPlay":true}]]',
              ].join('\n')
            );
          }

          if (ytResults.length > 0) {
            const canAddPlaylist =
              isVerifiedAdmin &&
              (verifiedAdminSession?.accountType === 'owner' ||
                verifiedAdminSession?.allowedTabs.includes('movies'));
            sections.push(
              [
                `[HASIL PENCARIAN LINK YOUTUBE TERVERIFIKASI — Mode Simpan: ${canAddPlaylist ? 'ADMIN (Simpan Permanen ke My Channel)' : 'PENGUNJUNG (Simpan ke Playlist Sesi & Putar Langsung)'}]`,
                ...ytResults.slice(0, 4).map(
                  (yt, i) =>
                    `${i + 1}. Judul: "${yt.title}" | Channel: ${yt.channel} | Durasi: ${yt.duration}\n   Watch URL: ${yt.watchUrl} | Thumbnail: ${yt.thumbnail}`
                ),
                'INSTRUKSI PLAYLIST YOUTUBE (KENDALI PENUH BUNA): Kamu memiliki kendali penuh mencari lagu/video YouTube dan menambahkannya langsung ke Playlist Bunawan Atelier (My Channel). Semua lagu/playlist YouTube yang ditambahkan otomatis aktif Auto-Play dan Auto-Next Play dari playlist. Pilih hasil paling sesuai di atas lalu sertakan persis di akhir balasan:\n[[BALQIS_ACTION:{"type":"add_youtube_playlist","title":"JUDUL","streamUrl":"WATCH_URL","duration":"DURASI","poster":"THUMBNAIL","genre":"Musik / Hiburan","openHiburan":true,"autoPlay":true}]]',
              ].join('\n')
            );
            ytResults.slice(0, 3).forEach((yt) => pushSource(`${yt.title} — YouTube`, yt.watchUrl));
          }

          if (geoResults.length > 0) {
            sections.push(
              [
                '[HASIL ALAMAT & KOORDINAT GPS TERVERIFIKASI UNTUK MAP LUNEA (MAP & NAVIGASI BUNAWAN ATELIER)]',
                ...geoResults.slice(0, 3).map(
                  (g, i) =>
                    `${i + 1}. Nama: "${g.name}" | Alamat: ${g.subtitle} | Koordinat GPS: ${g.lat}, ${g.lng} | Link Google Maps: https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lng} (Sumber: ${g.source})`
                ),
                'INSTRUKSI MAP LUNEA & GOOGLE MAPS (KENDALI PENUH BUNA): Kamu dapat memproses tautan link Google Maps, mencari tempat, alamat, atau koordinat lokasi di luar peta bawaan lalu menambahkan serta menyimpannya secara otomatis dan permanen ke **Map Lunea (Map & Navigasi Bunawan Atelier)**. Sebutkan nama tempat, alamat, dan koordinat Lat/Lng dengan ramah dan jelas bahwa lokasi disimpan ke Map Lunea, serta sertakan persis di akhir balasan (isi "startNav":true jika pengguna meminta langsung navigasi):\n[[BALQIS_ACTION:{"type":"add_map_destination","name":"NAMA","subtitle":"ALAMAT","lat":LAT,"lng":LNG,"openMap":true,"startNav":false}]]',
              ].join('\n')
            );
            const topGeo = geoResults[0];
            pushSource(
              `Google Maps: ${topGeo.name} (${topGeo.lat.toFixed(5)}, ${topGeo.lng.toFixed(5)})`,
              `https://www.google.com/maps/search/?api=1&query=${topGeo.lat},${topGeo.lng}`
            );
            pushSource(
              `Peta Lokasi: ${topGeo.name}`,
              `https://www.openstreetmap.org/?mlat=${topGeo.lat}&mlon=${topGeo.lng}#map=16/${topGeo.lat}/${topGeo.lng}`
            );
          }

          return {
            contextText: sections.join('\n\n'),
            sources: sources.slice(0, 6),
          };
        })();
      }
      return externalBundlePromise;
    };

    let geminiQuotaError: string | null = null;
    const geminiInCooldown = Boolean(gemini && Date.now() < geminiChatQuotaCooldownUntil);

    const tryXaiGrok = async (isFallback = false) => {
      if (!xaiGrokKey) return null;
      const ext = await getExternalBundle();
      const enrichedPrompt = ext.contextText
        ? `${systemInstruction}\n\n${ext.contextText}`
        : systemInstruction;
      const xaiResult = await callOpenAiCompatibleChatProvider({
        providerLabel: 'xAI Grok',
        engineTier: 'xai-grok',
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey: xaiGrokKey,
        models: [
          process.env.XAI_MODEL || '',
          'grok-3-mini-fast',
          'grok-3-fast',
        ],
        maxModels: 2,
        timeoutMs: 7_500,
        systemInstruction: enrichedPrompt,
        messages: cleanedMessages,
      });
      if (!xaiResult) return null;
      return {
        reply: xaiResult.reply,
        modelUsed: xaiResult.modelUsed,
        engineTier: xaiResult.engineTier,
        engineProvider: xaiResult.engineProvider,
        routedFromGeminiQuota: isFallback && Boolean(geminiQuotaError),
        sources: ext.sources,
      };
    };

    const tryOpenRouter = async (isFallback = false) => {
      if (!openrouterKey) return null;
      const ext = await getExternalBundle();
      const enrichedPrompt = ext.contextText
        ? `${systemInstruction}\n\n${ext.contextText}`
        : systemInstruction;
      const orResult = await callOpenAiCompatibleChatProvider({
        providerLabel: 'OpenRouter',
        engineTier: 'openrouter',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        apiKey: openrouterKey,
        models: [
          process.env.OPENROUTER_MODEL || '',
          'openrouter/free',
          'google/gemini-2.0-flash-exp:free',
          'meta-llama/llama-3.3-70b-instruct:free',
        ],
        maxModels: 2,
        timeoutMs: 7_500,
        systemInstruction: enrichedPrompt,
        messages: cleanedMessages,
        extraHeaders: {
          'HTTP-Referer': cleanSecretKey(process.env.APP_URL) || 'https://bunawanatelier.local',
          'X-Title': 'Bunawan AI BALQIS Sales Agent',
        },
      });
      if (!orResult) return null;
      return {
        reply: orResult.reply,
        modelUsed: orResult.modelUsed,
        engineTier: orResult.engineTier,
        engineProvider: orResult.engineProvider,
        routedFromGeminiQuota: isFallback && Boolean(geminiQuotaError),
        sources: ext.sources,
      };
    };

    const tryGemini = async () => {
      if (!gemini) return null;
      if (geminiInCooldown) {
        geminiQuotaError = '429 RESOURCE_EXHAUSTED (Gemini chat quota cooldown active)';
        return null;
      }
      const ai = gemini.client;
      const primaryModel = isFastMode
        ? 'gemini-3.5-flash-lite'
        : resolveFreeGeminiModel(settings.model);
      const fallbackModel =
        primaryModel === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

      const ext = needsYouTubeLookup || needsMapGeocode ? await getExternalBundle() : { contextText: '', sources: [] };
      const geminiInstruction = ext.contextText
        ? `${systemInstruction}\n\n${ext.contextText}`
        : systemInstruction;

      const contents = cleanedMessages.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text.trim().slice(0, 2000) }],
      }));

      const buildModelConfig = (
        targetModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
        enableSearchTool: boolean
      ) => {
        const cfg: {
          systemInstruction: string;
          thinkingConfig?: { thinkingLevel: ThinkingLevel };
          tools?: Array<{ googleSearch: Record<string, never> }>;
        } = {
          systemInstruction: geminiInstruction,
        };

        if (enableSearchTool) {
          cfg.tools = [{ googleSearch: {} }];
        }

        if (targetModel === 'gemini-4-hydrogen') {
          const level = settings.thinkingLevel;
          if (level === 'XHIGH') {
            cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.XHIGH };
          } else if (level === 'HIGH') {
            cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
          } else {
            cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
        }
        return cfg;
      };

      const callGeminiChat = async (
        targetModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
        retries = 0,
        enableSearchTool = needsExternalSearch
      ) => {
        const timeoutMs = isFastMode
          ? enableSearchTool
            ? 8_500
            : 6_000
          : enableSearchTool
            ? 12_500
            : 9_000;
        const response = await withGeminiRetry(
          () =>
            withTimeout(
              ai.models.generateContent({
                model: targetModel,
                contents,
                config: buildModelConfig(targetModel, enableSearchTool),
              }),
              timeoutMs,
              `gemini-chat:${targetModel}`
            ),
          retries
        );
        return { response, usedModel: targetModel };
      };

      try {
        let result: Awaited<ReturnType<typeof callGeminiChat>>;
        try {
          result = await callGeminiChat(primaryModel, 0, needsExternalSearch);
        } catch (primaryErr: unknown) {
          const primaryMsg = primaryErr instanceof Error ? primaryErr.message : '';
          if (isTransientGeminiError(primaryMsg) || primaryMsg.toLowerCase().includes('404')) {
            try {
              result = await callGeminiChat(fallbackModel, 0, needsExternalSearch);
            } catch (secondaryErr: unknown) {
              if (needsExternalSearch) {
                result = await callGeminiChat(fallbackModel, 0, false);
              } else {
                throw secondaryErr;
              }
            }
          } else if (needsExternalSearch) {
            result = await callGeminiChat(primaryModel, 0, false);
          } else {
            throw primaryErr;
          }
        }

        const { response, usedModel } = result;
        const reply = (response.text || '').trim();
        if (!reply) {
          throw new Error('UNAVAILABLE: empty Gemini response');
        }

        geminiChatQuotaCooldownUntil = 0;

        const groundingChunks = (
          response as {
            candidates?: Array<{
              groundingMetadata?: {
                groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
              };
            }>;
          }
        )?.candidates?.[0]?.groundingMetadata?.groundingChunks;

        const sources: Array<{ title: string; url: string }> = [...ext.sources];
        const seenUrls = new Set<string>(sources.map((s) => s.url));
        if (Array.isArray(groundingChunks)) {
          for (const chunk of groundingChunks) {
            const url = chunk?.web?.uri?.trim();
            if (url && /^https?:\/\//i.test(url) && !seenUrls.has(url)) {
              seenUrls.add(url);
              sources.push({
                title: chunk?.web?.title?.trim() || 'Referensi Info Terkini',
                url,
              });
              if (sources.length >= 6) break;
            }
          }
        }

        return {
          reply,
          modelUsed: usedModel,
          engineTier: 'gemini-free' as const,
          engineProvider: 'Google Gemini Free API',
          sources,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Terjadi gangguan pada layanan AI.';
        if (isGeminiStrictQuotaError(message)) {
          geminiChatQuotaCooldownUntil = Date.now() + GEMINI_CHAT_QUOTA_COOLDOWN_MS;
        }
        geminiQuotaError = message;
        console.warn(
          `[AI Stylist][Balqis Router] Gemini unavailable/congested (${message.slice(0, 120)}). Routing to next configured engine.`
        );
        return null;
      }
    };

    const tryGroq = async (isFallback = false) => {
      if (!groqKey) return null;
      const ext = await getExternalBundle();
      const enrichedPrompt = ext.contextText
        ? `${systemInstruction}\n\n${ext.contextText}`
        : systemInstruction;
      const groqResult = await callOpenAiCompatibleChatProvider({
        providerLabel: 'Groq',
        engineTier: 'groq',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: groqKey,
        models: ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile'],
        maxModels: 2,
        timeoutMs: 6_500,
        systemInstruction: enrichedPrompt,
        messages: cleanedMessages,
      });
      if (!groqResult) return null;
      return {
        reply: groqResult.reply,
        modelUsed: groqResult.modelUsed,
        engineTier: groqResult.engineTier,
        engineProvider: groqResult.engineProvider,
        routedFromGeminiQuota: isFallback && Boolean(geminiQuotaError),
        sources: ext.sources,
      };
    };

    type AiEngineSlot = 'xai-grok' | 'gemini' | 'openrouter' | 'groq';
    // Strict 3-engine role separation:
    // - stylist (Buna)        -> Google Gemini primary
    // - customer-care (Balqis)-> OpenRouter.ai primary
    // - admin                 -> respects Admin selected engine
    const engineOrder: AiEngineSlot[] =
      effectiveAgentRole === 'customer-care'
        ? ['openrouter', 'gemini', 'xai-grok', 'groq']
        : effectiveAgentRole === 'stylist'
          ? ['gemini', 'openrouter', 'xai-grok', 'groq']
          : settings.model === 'openrouter'
            ? ['openrouter', 'gemini', 'xai-grok', 'groq']
            : settings.model === 'gemini-4-hydrogen' || settings.model === 'gemini-3.5-flash-lite'
              ? ['gemini', 'openrouter', 'xai-grok', 'groq']
              : ['xai-grok', 'gemini', 'openrouter', 'groq'];

    for (let idx = 0; idx < engineOrder.length; idx++) {
      const slot = engineOrder[idx];
      const isFallback = idx > 0;
      const result =
        slot === 'xai-grok'
          ? await tryXaiGrok(isFallback)
          : slot === 'openrouter'
            ? await tryOpenRouter(isFallback)
            : slot === 'gemini'
              ? await tryGemini()
              : await tryGroq(isFallback);
      if (result) {
        res.json({
          ...result,
          agentRole: effectiveAgentRole,
          agentName: effectiveAssistantName,
          recommendedProductIds,
          recommendedPrelovedIds,
        });
        return;
      }
    }

    const extraBundle = await getExternalBundle();
    const responseSources = extraBundle.sources;
    const routedFromGemini = Boolean(geminiQuotaError);

    try {
      const publicCatalog = await getCachedPublicCatalogSnapshot();
      const fallbackCatalogSummary =
        [
          typeof body?.catalogSummary === 'string' ? body.catalogSummary.trim() : '',
          salesKnowledgeBlock.trim(),
        ]
          .filter(Boolean)
          .join('\n\n') || undefined;
      const reply = generateBuiltinFreeStylistReply({
        messages: cleanedMessages,
        catalogSnapshot: publicCatalog,
        catalogSummary: fallbackCatalogSummary,
        settings,
        externalSources: responseSources.map((s) => ({ ...s, snippet: s.title })),
      });
      res.json({
        reply,
        modelUsed: 'stylist-free-public',
        engineTier: 'free-public',
        engineProvider:
          effectiveAgentRole === 'customer-care'
            ? 'BALQIS AI Sales Agent (Mode Cadangan Lokal)'
            : 'BUNA Free Public AI',
        agentRole: effectiveAgentRole,
        agentName: effectiveAssistantName,
        routedFromGeminiQuota: routedFromGemini,
        sources: responseSources,
        recommendedProductIds,
        recommendedPrelovedIds,
      });
    } catch {
      res.status(500).json({
        error: 'Layanan AI sedang sibuk. Silakan coba lagi sebentar lagi.',
      });
    }
  });

  // Public read-only unified product search across Etalase, Preloved, active Mitra (public fields only) & Jastip
  app.get('/api/products/search', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
      const cat = typeof req.query.cat === 'string' ? req.query.cat.trim().slice(0, 40) : '';
      const maxPriceRaw = Number(req.query.maxPrice);
      const limitRaw = Number(req.query.limit);
      const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(40, Math.floor(limitRaw))) : 12;

      const [livePubSnap, liveMitraSnap] = await Promise.all([
        getStoreSnapshot('public_catalog').catch(() => null),
        getStoreSnapshot('mitra_products').catch(() => null),
      ]);
      const publicCatalogObj =
        livePubSnap && typeof livePubSnap === 'object'
          ? (livePubSnap as Record<string, unknown>)
          : null;
      const rawMitraList =
        liveMitraSnap && Array.isArray((liveMitraSnap as Record<string, unknown>).products)
          ? ((liveMitraSnap as Record<string, unknown>).products as Array<Record<string, unknown>>)
          : [];

      const items = buildUnifiedCatalogFromSnapshots(publicCatalogObj, rawMitraList);
      const syntheticPrompt = [q, cat].filter(Boolean).join(' ') || 'semua produk';
      const criteria = parseSalesCriteriaFromConversation([{ role: 'user', text: syntheticPrompt }]);
      if (Number.isFinite(maxPriceRaw) && maxPriceRaw > 0) {
        criteria.maxBudget = Math.round(maxPriceRaw);
      }
      if (cat) {
        criteria.categories = Array.from(new Set([cat, ...criteria.categories]));
      }
      criteria.isSalesOrProductConversation = true;

      const matches = searchAndMatchBunawanProducts(items, criteria, limit).map((m) => ({
        source: m.item.source,
        id: m.item.id,
        numericId: m.item.numericId,
        sku: m.item.sku,
        name: m.item.name,
        brandOrVendor: m.item.brandOrVendor,
        catId: m.item.catId,
        catLabel: m.item.catLabel,
        sub: m.item.sub,
        price: m.item.price,
        availability: m.item.availability,
        stock: m.item.stock,
        unit: m.item.unit,
        variants: m.item.variants,
        material: m.item.material,
        dimensions: m.item.dimensions,
        careNote: m.item.careNote,
        editionLabel: m.item.editionLabel,
        condition: m.item.condition,
        rating: m.item.rating,
        reviews: m.item.reviews,
        desc: m.item.desc,
        branchAvailability: m.item.branchAvailability,
        matchReasons: m.matchReasons,
        score: m.score,
      }));

      res.json({
        totalCatalogItems: items.length,
        results: matches,
      });
    } catch {
      res.status(500).json({ error: 'Gagal mencari produk Bunawan Atelier.' });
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
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/webm';
    const baseMime = (rawMime.split(';')[0] || 'audio/webm').trim();
    const mimeType =
      baseMime === 'audio/x-m4a' || baseMime === 'audio/m4a' || baseMime === 'video/mp4'
        ? 'audio/mp4'
        : baseMime === 'audio/oga'
          ? 'audio/ogg'
          : baseMime === 'audio/x-wav'
            ? 'audio/wav'
            : baseMime.startsWith('audio/')
              ? baseMime
              : 'audio/webm';

    if (!audioBase64 || audioBase64.length > 18_000_000) {
      res.status(400).json({ error: 'Data audio tidak valid atau melebihi batas ukuran.' });
      return;
    }

    try {
      const response = await withTimeout(
        ai.models.generateContent({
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
        }),
        8_000,
        'gemini-transcribe'
      );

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
    if (Date.now() < geminiTtsQuotaCooldownUntil) {
      res.status(429).json({
        code: 'GEMINI_QUOTA_COOLDOWN',
        error: 'Kuota suara Gemini sedang padat, beralih cepat ke suara perangkat gratis.',
      });
      return;
    }
    const ai = gemini.ttsClient;

    const body = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
      singing?: boolean;
      mood?: BalqisSpeechMood;
      fast?: boolean;
      persona?: 'buna' | 'balqis';
    };
    const isFastTts = Boolean(body?.fast);

    const rawClean = typeof body?.text === 'string' ? body.text.trim() : '';
    const rawMood: BalqisSpeechMood =
      body?.mood && ['singing', 'flirting', 'joking', 'casual'].includes(body.mood)
        ? body.mood
        : detectBalqisSpeechMood(rawClean, { singing: body?.singing });
    // Keep Balqis elegant and witty (no manja/flirty voice mode)
    const mood: BalqisSpeechMood = rawMood === 'flirting' ? 'joking' : rawMood;
    const isSinging = mood === 'singing' || Boolean(body?.singing);
    const isFlirting = false;
    const isJoking = mood === 'joking';

    const cleanText = cleanSpeechText(rawClean, { singing: isSinging }).slice(0, 1400);
    if (!cleanText) {
      res.status(400).json({ error: 'Teks untuk dibacakan tidak boleh kosong.' });
      return;
    }

    let laughCount = 0;
    let breathCount = 0;
    const maxBreaths = isSinging ? 4 : isFlirting ? 3 : 2;
    const expressiveText = cleanText
      .replace(/\b(?:ha(?:\s*ha)+|he(?:\s*he)+|hi(?:\s*hi)+|wk(?:\s*wk)+)[!,]*/gi, (match) => {
        if (laughCount >= 4) return match;
        laughCount += 1;
        return '<laugh> <breath>';
      })
      .replace(/([.!?])\s+(?=[A-Za-zÀ-ÿ])/g, (full, punct) => {
        if ((isSinging || isFlirting || isJoking || cleanText.length > 95) && breathCount < maxBreaths) {
          breathCount += 1;
          return `${punct} <breath> `;
        }
        return full;
      })
      .replace(/\s+/g, ' ')
      .trim();

    const livePubSnap = await getCachedPublicCatalogSnapshot().catch(() => null);
    const savedAiObj =
      livePubSnap &&
      typeof livePubSnap === 'object' &&
      (livePubSnap as Record<string, unknown>).aiSettings &&
      typeof (livePubSnap as Record<string, unknown>).aiSettings === 'object'
        ? ((livePubSnap as Record<string, unknown>).aiSettings as Record<string, unknown>)
        : null;
    const normalizedProfiles = normalizeAiAgentProfiles(
      savedAiObj?.agentProfiles as Record<string, unknown> | undefined
    );
    const requestedPersona: 'buna' | 'balqis' = body?.persona === 'balqis' ? 'balqis' : 'buna';
    const activeVoiceProfile =
      requestedPersona === 'balqis' ? normalizedProfiles.balqis : normalizedProfiles.buna;
    const defaultVoiceForPersona = requestedPersona === 'balqis' ? 'Kore' : 'Zephyr';

    const voiceName =
      typeof body?.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
        ? body.voiceName
        : activeVoiceProfile.voiceName && ALLOWED_VOICES.has(activeVoiceProfile.voiceName)
          ? activeVoiceProfile.voiceName
          : defaultVoiceForPersona;

    const baseStyle =
      typeof body?.style === 'string' && body.style.trim()
        ? body.style.trim().slice(0, 520)
        : getTtsStyleForMood(mood);
    const style = isSinging
      ? baseStyle
      : buildAgentVoiceStyleHint(activeVoiceProfile, baseStyle).slice(0, 780);

    const ttsCacheKey = `${requestedPersona}:${voiceName}:${activeVoiceProfile.archetype}:${activeVoiceProfile.voicePace || 'halus-pelan'}:${mood}:${cleanText}`;
    const cachedTts = SERVER_TTS_CACHE.get(ttsCacheKey);
    if (cachedTts && Date.now() - cachedTts.ts < SERVER_TTS_CACHE_TTL_MS) {
      res.json({
        audioBase64: cachedTts.audioBase64,
        mimeType: cachedTts.mimeType,
        modelUsed: cachedTts.modelUsed,
        voiceName: cachedTts.voiceName,
        cached: true,
      });
      return;
    }

    const synthesizeWithModel = async (ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts') => {
      const targetText = ttsModel === 'gemini-3.8-flash-tts' ? expressiveText : cleanText;
      const timeoutMs = isFastTts && !isSinging
        ? ttsModel === 'gemini-3.8-flash-lite-tts'
          ? 4_000
          : 4_500
        : ttsModel === 'gemini-3.8-flash-tts'
          ? 8_500
          : 6_800;
      return withTimeout(
        ai.interactions.create({
          model: ttsModel,
          input: [
            {
              type: 'text',
              text: targetText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'id-ID',
                voice: voiceName,
              },
            ],
          },
          store: false,
        }),
        timeoutMs,
        `gemini-tts:${ttsModel}`
      );
    };

    try {
      let inflight = SERVER_INFLIGHT_TTS.get(ttsCacheKey);
      if (!inflight) {
        inflight = (async (): Promise<ServerTtsCacheEntry> => {
          const flashInCooldown = Date.now() < geminiFlashTtsCooldownUntil;
          const preferLiteForSpeed = isFastTts && !isSinging;
          const preferFlashFirst = !preferLiteForSpeed && !flashInCooldown;

          const primaryTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' =
            preferFlashFirst ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
          const secondaryTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' =
            preferFlashFirst ? 'gemini-3.8-flash-lite-tts' : 'gemini-3.8-flash-tts';

          let usedTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' = primaryTtsModel;
          let interaction;
          try {
            interaction = await synthesizeWithModel(primaryTtsModel);
          } catch (errPrimary: unknown) {
            const msg = errPrimary instanceof Error ? errPrimary.message : '';
            if (primaryTtsModel === 'gemini-3.8-flash-tts' && isGeminiQuotaOrTransientError(msg)) {
              geminiFlashTtsCooldownUntil = Date.now() + GEMINI_FLASH_TTS_COOLDOWN_MS;
            }
            const canTrySecondary =
              secondaryTtsModel === 'gemini-3.8-flash-lite-tts' ||
              Date.now() >= geminiFlashTtsCooldownUntil;
            if (canTrySecondary) {
              usedTtsModel = secondaryTtsModel;
              interaction = await synthesizeWithModel(secondaryTtsModel);
            } else {
              throw errPrimary;
            }
          }

          const base64Audio = interaction?.output_audio?.data;
          if (!base64Audio) {
            throw new Error('EMPTY_TTS_AUDIO');
          }

          geminiTtsQuotaCooldownUntil = 0;
          if (usedTtsModel === 'gemini-3.8-flash-tts') {
            geminiFlashTtsCooldownUntil = 0;
          }
          const entry: ServerTtsCacheEntry = {
            audioBase64: base64Audio,
            mimeType: interaction?.output_audio?.mime_type || 'audio/wav',
            modelUsed: usedTtsModel,
            voiceName,
            ts: Date.now(),
          };
          if (SERVER_TTS_CACHE.size >= SERVER_TTS_CACHE_MAX) {
            const oldestKey = SERVER_TTS_CACHE.keys().next().value;
            if (oldestKey) SERVER_TTS_CACHE.delete(oldestKey);
          }
          SERVER_TTS_CACHE.set(ttsCacheKey, entry);
          return entry;
        })().finally(() => {
          SERVER_INFLIGHT_TTS.delete(ttsCacheKey);
        });
        SERVER_INFLIGHT_TTS.set(ttsCacheKey, inflight);
      }

      const result = await inflight;
      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        modelUsed: result.modelUsed,
        voiceName: result.voiceName,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menghasilkan audio TTS.';
      if (isGeminiQuotaOrTransientError(message)) {
        geminiTtsQuotaCooldownUntil = Date.now() + GEMINI_TTS_QUOTA_COOLDOWN_MS;
        res.status(429).json({
          code: 'GEMINI_QUOTA_COOLDOWN',
          error: 'Kuota suara Gemini sedang padat, beralih ke suara perangkat gratis.',
        });
        return;
      }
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
      const [rows, publicCat] = await Promise.all([
        listPublicComments(),
        getStoreSnapshot('public_catalog'),
      ]);
      const deletedSet = new Set(
        Array.isArray(publicCat?.deletedCommentIds)
          ? publicCat.deletedCommentIds.map((id) => String(id))
          : []
      );
      res.json({
        comments: rows
          .filter((r) => !deletedSet.has(r.commentKey))
          .map((r) => ({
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

    const cleanAuthorPreview = String(body.user || u.name || 'Tamu Atelier').replace(/^@/, '').slice(0, 80);
    const modCheck = moderateCommentByBalqis({ user: cleanAuthorPreview, text });
    if (!modCheck.allowed) {
      res.status(422).json({
        error: modCheck.reason || 'Komentar ditahan oleh filter moderasi Balqis.',
        moderatedBy: 'Balqis',
        category: modCheck.category,
        field: modCheck.field,
      });
      return;
    }

    try {
      await getOrCreateUser({
        uid: u.uid,
        email: u.email || `${u.uid}@user.local`,
        displayName: u.name || body.user || '',
        photoUrl: u.picture || '',
      });
      const cleanAuthor = cleanAuthorPreview;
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
      const commentGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'visitor',
          actor: `@${cleanAuthor}`,
          actorRole: 'Pengunjung',
          action: 'Menulis Komentar Showcase',
          detail: `Pada ${showcaseKey}: "${text.slice(0, 120)}"`,
          target: showcaseKey,
          ipAddress: commentGeo.ipAddress,
          country: commentGeo.country,
          countryCode: commentGeo.countryCode,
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

    const modCheck = moderateCommentByBalqis({ user: cleanUser, text });
    if (!modCheck.allowed) {
      res.status(422).json({
        error: modCheck.reason || 'Komentar ditahan oleh filter moderasi Balqis.',
        moderatedBy: 'Balqis',
        category: modCheck.category,
        field: modCheck.field,
      });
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
      const publicCommentGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'visitor',
          actor: `@${cleanUser}`,
          actorRole: 'Pengunjung',
          action: 'Menulis Komentar Publik',
          detail: `Pada ${showcaseKey}: "${text.slice(0, 120)}"`,
          target: showcaseKey,
          ipAddress: publicCommentGeo.ipAddress,
          country: publicCommentGeo.country,
          countryCode: publicCommentGeo.countryCode,
        },
      ]);

      res.json({ ok: true, id: commentId });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan komentar.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/comments/:commentId', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (
      adminSession.accountType !== 'owner' &&
      !adminSession.allowedTabs.includes('notifications') &&
      !adminSession.allowedTabs.includes('products')
    ) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses untuk menghapus komentar publik.' });
      return;
    }

    const commentId = String(req.params.commentId || '').trim().slice(0, 80);
    const showcaseKey =
      typeof req.query.showcaseKey === 'string' ? req.query.showcaseKey.trim().slice(0, 80) : '';

    if (!commentId) {
      res.status(400).json({ error: 'ID komentar tidak valid.' });
      return;
    }

    try {
      await deleteCommentByKey(commentId);

      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingPublicComments =
        existingPublic.publicComments && typeof existingPublic.publicComments === 'object'
          ? (existingPublic.publicComments as Record<
              string,
              Array<{ id: string; user: string; time: string; text: string }>
            >)
          : {};

      const nextPublicComments: Record<
        string,
        Array<{ id: string; user: string; time: string; text: string }>
      > = {};
      let removedPreview = '';

      for (const [k, list] of Object.entries(existingPublicComments)) {
        if (!Array.isArray(list)) continue;
        const shouldCheck = !showcaseKey || k === showcaseKey;
        const filtered = shouldCheck
          ? list.filter((c) => {
              if (c?.id === commentId) {
                removedPreview = c.text ? `${c.user}: ${c.text.slice(0, 80)}` : commentId;
                return false;
              }
              return true;
            })
          : list;
        if (filtered.length > 0) {
          nextPublicComments[k] = filtered;
        }
      }

      const prevDeleted = Array.isArray(existingPublic.deletedCommentIds)
        ? existingPublic.deletedCommentIds.map((id) => String(id))
        : [];
      const nextDeleted = [commentId, ...prevDeleted.filter((id) => id !== commentId)].slice(0, 500);

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        publicComments: nextPublicComments,
        deletedCommentIds: nextDeleted,
      });

      await appendActivityLogs([
        {
          category: 'catalog',
          actor: adminSession.displayName,
          actorRole: adminSession.role,
          action: 'Menghapus Komentar Publik',
          detail: removedPreview
            ? `Menghapus komentar (${removedPreview})`
            : `Menghapus komentar publik ${commentId}${showcaseKey ? ` pada ${showcaseKey}` : ''}`,
          target: showcaseKey || commentId,
        },
      ]);

      res.json({ ok: true, deletedCommentId: commentId, deletedCommentIds: nextDeleted });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus komentar publik.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/trip-posts', async (_req: Request, res: Response) => {
    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const list = Array.isArray(existingPublic.tripPosts) ? existingPublic.tripPosts : [];
      res.json({ tripPosts: list });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat foto trip publik.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/trip-posts/submit', async (req: Request, res: Response) => {
    const ipKey = req.ip || 'anon';
    if (!checkTripUploadRateLimit(ipKey)) {
      res.status(429).json({ error: 'Terlalu banyak kiriman dalam waktu singkat. Coba sebentar lagi.' });
      return;
    }

    const body = req.body as {
      id?: string;
      authorName?: string;
      locationName?: string;
      caption?: string;
      photoUrl?: string;
      lat?: number;
      lng?: number;
      accuracy?: number;
      coordSource?: string;
      createdAt?: string;
      timestamp?: number;
    };

    const authorName =
      typeof body?.authorName === 'string' && body.authorName.trim()
        ? body.authorName.trim().replace(/^@/, '').slice(0, 60)
        : '';
    const locationName =
      typeof body?.locationName === 'string' ? body.locationName.trim().slice(0, 100) : '';
    const caption = typeof body?.caption === 'string' ? body.caption.trim().slice(0, 500) : '';
    const safePhotoUrl = sanitizeSafeMediaUrl(body?.photoUrl);
    const lat = typeof body?.lat === 'number' ? Number(body.lat.toFixed(6)) : NaN;
    const lng = typeof body?.lng === 'number' ? Number(body.lng.toFixed(6)) : NaN;
    const accuracy =
      typeof body?.accuracy === 'number' && Number.isFinite(body.accuracy) && body.accuracy >= 0
        ? Math.round(body.accuracy)
        : undefined;
    const coordSource: 'gps' | 'map' = body?.coordSource === 'map' ? 'map' : 'gps';

    if (!authorName || !locationName) {
      res.status(400).json({ error: 'Nama pengirim dan nama lokasi wajib diisi.' });
      return;
    }
    if (
      !safePhotoUrl ||
      (!safePhotoUrl.startsWith('/uploads/trip-photos/') &&
        !safePhotoUrl.startsWith('https://') &&
        !safePhotoUrl.startsWith('http://') &&
        !safePhotoUrl.startsWith('data:image/'))
    ) {
      res.status(400).json({ error: 'Foto trip tidak valid atau belum diunggah.' });
      return;
    }
    if (safePhotoUrl.startsWith('/uploads/trip-photos/')) {
      const fname = safePhotoUrl.replace('/uploads/trip-photos/', '');
      if (!SAFE_TRIP_PHOTO_FILENAME_RE.test(fname)) {
        res.status(400).json({ error: 'Nama file foto trip tidak valid.' });
        return;
      }
      const resolved = path.resolve(TRIP_PHOTO_UPLOAD_DIR, fname);
      const existsOnDisk =
        resolved.startsWith(TRIP_PHOTO_UPLOAD_DIR + path.sep) && fs.existsSync(resolved);
      if (!existsOnDisk) {
        const dbPhoto = await getStoreSnapshot(`${TRIP_PHOTO_DB_SCOPE_PREFIX}${fname}`);
        if (!dbPhoto || typeof dbPhoto.dataBase64 !== 'string' || !dbPhoto.dataBase64) {
          res.status(400).json({ error: 'File foto yang diunggah belum tersimpan. Silakan unggah ulang foto.' });
          return;
        }
      }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Koordinat lokasi (lat/lng) tidak valid.' });
      return;
    }

    const modCheck = moderateCommentByBalqis({
      user: authorName,
      text: `${locationName}. ${caption}`.trim(),
    });
    if (!modCheck.allowed) {
      res.status(422).json({
        error: modCheck.reason || 'Konten postingan trip ditahan oleh filter moderasi Balqis.',
        moderatedBy: 'Balqis',
        category: modCheck.category,
        field: modCheck.field,
      });
      return;
    }

    const postId = String(body.id || `trip-post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`).slice(
      0,
      80
    );
    const nowTs = Date.now();
    const createdAt =
      typeof body?.createdAt === 'string' && body.createdAt.trim()
        ? body.createdAt.trim().slice(0, 60)
        : `${new Date().toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })} · ${formatTimeLabelServer()}`;

    const newPost = {
      id: postId,
      authorName,
      locationName,
      caption,
      photoUrl: safePhotoUrl,
      lat,
      lng,
      accuracy,
      coordSource,
      createdAt,
      timestamp: nowTs,
    };

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const currentPosts = Array.isArray(existingPublic.tripPosts) ? existingPublic.tripPosts : [];
      const nextPosts = [
        newPost,
        ...currentPosts.filter((item) => (item as { id?: string })?.id !== postId),
      ].slice(0, 200);

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        tripPosts: nextPosts,
      });

      await appendAdminNotifications([
        {
          id: `notif-trippost-${postId}`,
          type: 'comment',
          title: 'Postingan Peta Trip Baru',
          message: `@${authorName} di ${locationName} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          actor: `@${authorName}`,
          refId: postId,
          targetTab: 'komentar',
        },
      ]);
      const tripGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'visitor',
          actor: `@${authorName}`,
          actorRole: 'Pengunjung',
          action: 'Memposting Foto & Koordinat Trip',
          detail: `${locationName} (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          target: postId,
          ipAddress: tripGeo.ipAddress,
          country: tripGeo.country,
          countryCode: tripGeo.countryCode,
        },
      ]);

      res.status(201).json({ ok: true, post: newPost });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan postingan trip.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/trip-posts/:postId', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (
      adminSession.accountType !== 'owner' &&
      !adminSession.allowedTabs.includes('jastip') &&
      !adminSession.allowedTabs.includes('products') &&
      !adminSession.allowedTabs.includes('notifications')
    ) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses untuk menghapus postingan trip.' });
      return;
    }

    const postId = String(req.params.postId || '').trim().slice(0, 80);
    if (!postId) {
      res.status(400).json({ error: 'ID postingan trip tidak valid.' });
      return;
    }

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const currentPosts = Array.isArray(existingPublic.tripPosts)
        ? (existingPublic.tripPosts as Array<{ id?: string; locationName?: string; photoUrl?: string }>)
        : [];
      const target = currentPosts.find((p) => p?.id === postId);
      const nextPosts = currentPosts.filter((p) => p?.id !== postId);

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        tripPosts: nextPosts,
      });

      if (target?.photoUrl && target.photoUrl.startsWith('/uploads/trip-photos/')) {
        const fname = target.photoUrl.replace('/uploads/trip-photos/', '');
        if (SAFE_TRIP_PHOTO_FILENAME_RE.test(fname)) {
          const filePath = path.resolve(TRIP_PHOTO_UPLOAD_DIR, fname);
          if (filePath.startsWith(TRIP_PHOTO_UPLOAD_DIR + path.sep) && fs.existsSync(filePath)) {
            await fs.promises.unlink(filePath).catch(() => {});
          }
          await deleteStoreSnapshot(`${TRIP_PHOTO_DB_SCOPE_PREFIX}${fname}`).catch(() => {});
        }
      }

      await appendActivityLogs([
        {
          category: 'catalog',
          actor: adminSession.displayName,
          actorRole: adminSession.role,
          action: 'Menghapus Postingan Trip Publik',
          detail: target?.locationName ? `Menghapus pin trip ${target.locationName}` : `Menghapus pin trip ${postId}`,
          target: postId,
        },
      ]);

      res.json({ ok: true, deletedPostId: postId });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus postingan trip.';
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
  app.get('/api/store/public', async (req: Request, res: Response) => {
    try {
      void backfillApprovedMitraMapPins();
      const [rawPublicCatalog, authRec] = await Promise.all([
        getStoreSnapshot('public_catalog'),
        getOrSeedAdminAuthRecord(),
      ]);

      let publicCatalog = rawPublicCatalog;
      if (publicCatalog && publicCatalog.publicCleanupV1 !== true) {
        const legacyDemoNotifIds = new Set(['pub-prod-17', 'pub-trip-tokyo', 'pub-trip-seoul']);
        const existingNotifs = Array.isArray(publicCatalog.publicNotifications)
          ? (publicCatalog.publicNotifications as Array<{ id?: string }>)
          : [];
        const cleanedNotifs = existingNotifs.filter(
          (n) => n && typeof n.id === 'string' && !legacyDemoNotifIds.has(n.id)
        );
        publicCatalog = {
          ...publicCatalog,
          publicNotifications: cleanedNotifs,
          publicCleanupV1: true,
        };
        await upsertStoreSnapshot('public_catalog', publicCatalog);
        cachedFallbackCatalog = null;
      }

      const safeAdminMeta = authRec
        ? {
            displayName: authRec.displayName || 'Bunawan',
            email: authRec.email || 'admin@bunawanatelier.id',
            role: authRec.role || 'Owner & Kurator Utama',
            avatarUrl: authRec.avatarUrl || '',
            isDefaultPassword: Boolean(authRec.isDefaultPassword),
          }
        : null;

      const payloadJson = JSON.stringify({
        catalog: publicCatalog,
        adminMeta: safeAdminMeta,
      });
      const etag = `W/"${crypto.createHash('sha1').update(payloadJson).digest('base64url')}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'no-cache');
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.send(payloadJson);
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
      locationLat?: number;
      locationLng?: number;
      locationAccuracy?: number;
      locationCapturedAt?: string;
      locationSource?: string;
      payment?: string;
      proof?: string;
      total?: number;
      items?: string[];
      createdAt?: string;
      shippingCourierId?: string;
      shippingCourierName?: string;
      shippingService?: string;
      shippingFee?: number;
      shippingStatus?: string;
      trackingNumber?: string;
      shippedAt?: string;
    };

    if (!body?.id || !body?.name || !Array.isArray(body.items) || typeof body.total !== 'number') {
      res.status(400).json({ error: 'Data pesanan tidak lengkap.' });
      return;
    }

    const orderType: 'cart' | 'booking' | 'jastip' =
      body.orderType === 'booking' ? 'booking' : body.orderType === 'jastip' ? 'jastip' : 'cart';

    const validCoords =
      typeof body.locationLat === 'number' &&
      Number.isFinite(body.locationLat) &&
      body.locationLat >= -90 &&
      body.locationLat <= 90 &&
      typeof body.locationLng === 'number' &&
      Number.isFinite(body.locationLng) &&
      body.locationLng >= -180 &&
      body.locationLng <= 180;

    const cleanAccuracy =
      typeof body.locationAccuracy === 'number' &&
      Number.isFinite(body.locationAccuracy) &&
      body.locationAccuracy >= 0 &&
      body.locationAccuracy <= 100000
        ? Math.round(body.locationAccuracy)
        : undefined;

    const cleanShippingStatus =
      body.shippingStatus === 'dikemas' ||
      body.shippingStatus === 'dikirim' ||
      body.shippingStatus === 'selesai'
        ? body.shippingStatus
        : 'menunggu';
    const cleanShippingFee =
      typeof body.shippingFee === 'number' &&
      Number.isFinite(body.shippingFee) &&
      body.shippingFee >= 0 &&
      body.shippingFee <= 100_000_000
        ? Math.round(body.shippingFee)
        : undefined;

    try {
      const sanitizedOrder = {
        id: String(body.id).slice(0, 64),
        status: body.status === 'Lunas' ? 'Lunas' : 'Booking',
        orderType,
        name: String(body.name).slice(0, 120),
        wa: String(body.wa || '').slice(0, 40),
        email: String(body.email || '').slice(0, 120),
        address: String(body.address || '').slice(0, 400),
        ...(validCoords
          ? {
              locationLat: Number(Number(body.locationLat).toFixed(6)),
              locationLng: Number(Number(body.locationLng).toFixed(6)),
              ...(cleanAccuracy !== undefined ? { locationAccuracy: cleanAccuracy } : {}),
              ...(typeof body.locationCapturedAt === 'string' && body.locationCapturedAt.trim()
                ? { locationCapturedAt: body.locationCapturedAt.trim().slice(0, 40) }
                : {}),
              locationSource: body.locationSource === 'map' ? ('map' as const) : ('gps' as const),
            }
          : {}),
        payment: String(body.payment || 'Transfer Bank').slice(0, 60),
        proof: String(body.proof || 'bukti_bayar.jpg').slice(0, 200),
        total: Math.max(0, Math.round(body.total)),
        items: body.items.slice(0, 40).map((it) => String(it).slice(0, 200)),
        createdAt: String(body.createdAt || 'Baru saja').slice(0, 60),
        ...(typeof body.shippingCourierId === 'string' && body.shippingCourierId.trim()
          ? { shippingCourierId: body.shippingCourierId.trim().slice(0, 64) }
          : {}),
        ...(typeof body.shippingCourierName === 'string' && body.shippingCourierName.trim()
          ? { shippingCourierName: sanitizeLogText(body.shippingCourierName, 80) }
          : {}),
        ...(typeof body.shippingService === 'string' && body.shippingService.trim()
          ? { shippingService: sanitizeLogText(body.shippingService, 80) }
          : {}),
        ...(cleanShippingFee !== undefined ? { shippingFee: cleanShippingFee } : {}),
        shippingStatus: cleanShippingStatus,
        ...(typeof body.trackingNumber === 'string' && body.trackingNumber.trim()
          ? { trackingNumber: sanitizeLogText(body.trackingNumber, 80) }
          : {}),
        ...(typeof body.shippedAt === 'string' && body.shippedAt.trim()
          ? { shippedAt: sanitizeLogText(body.shippedAt, 60) }
          : {}),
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
      const orderGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'order',
          actor: sanitizedOrder.name,
          actorRole: 'Pelanggan',
          action:
            orderType === 'booking'
              ? 'Membuat Booking Private Fitting'
              : orderType === 'jastip'
                ? 'Mengirim Pesanan Jastip'
                : 'Mengirim Pesanan Baru',
          detail: `${firstItem} · ${totalLabel} via ${sanitizedOrder.payment}`,
          target: sanitizedOrder.id,
          ipAddress: orderGeo.ipAddress,
          country: orderGeo.country,
          countryCode: orderGeo.countryCode,
        },
      ]);

      try {
        const analyticsStore = await getOrInitVisitorAnalyticsStore();
        const todayKey = getWibDateKey();
        const bucket = analyticsStore.dailyStats[todayKey] || {
          pageviews: 0,
          uniqueHashes: [],
          orders: 0,
          revenue: 0,
        };
        bucket.orders += 1;
        bucket.revenue += sanitizedOrder.total;
        analyticsStore.dailyStats[todayKey] = bucket;
        await upsertStoreSnapshot('visitor_analytics', analyticsStore as unknown as Record<string, unknown>);
      } catch {
        // non-blocking analytics counter update
      }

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
      const appReqGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'visitor',
          actor: entry.clientName,
          actorRole: 'Calon Klien APK',
          action: 'Mengirim Request Pembuatan Aplikasi',
          detail: `${entry.brandName} · ${entry.packageChoice}`,
          target: entry.id,
          ipAddress: appReqGeo.ipAddress,
          country: appReqGeo.country,
          countryCode: appReqGeo.countryCode,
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
      res.status(400).json({ error: 'Email / username dan kata sandi wajib diisi.' });
      return;
    }

    try {
      const record = await getOrSeedAdminAuthRecord();
      const isOwnerEmail = cleanId === record.email.trim().toLowerCase();

      if (isOwnerEmail) {
        const ownerPassMatches = verifyOwnerPasswordMatches(password, record);
        const loginGeo = await resolveClientGeo(req);

        if (!ownerPassMatches) {
          await appendActivityLogs([
            {
              category: 'admin',
              actor: cleanId,
              actorRole: 'Percobaan Login',
              action: 'Login Owner Gagal',
              detail: 'Kata sandi yang dimasukkan tidak sesuai.',
              ipAddress: loginGeo.ipAddress,
              country: loginGeo.country,
              countryCode: loginGeo.countryCode,
            },
          ]);
          res.status(401).json({ error: 'Email atau kata sandi admin tidak sesuai.' });
          return;
        }

        const ownerSession: AdminSessionContext = {
          accountType: 'owner',
          email: record.email,
          displayName: record.displayName,
          role: record.role,
          jobDeskKey: 'owner',
          jobDeskSummary: 'Akses penuh seluruh modul manajemen butik & tim.',
          allowedTabs: ALL_OWNER_TABS,
          tokenVersion: record.tokenVersion ?? 0,
        };
        const token = signAdminSessionToken(ownerSession);
        setAdminSessionCookie(res, token);
        touchOnlinePresence({
          actorKey: 'owner',
          accountKind: 'owner',
          displayName: record.displayName,
          roleLabel: record.role || 'Owner & Kurator Utama',
          isCashier: false,
          currentScreen: 'admin',
        });
        await appendActivityLogs([
          {
            category: 'admin',
            actor: record.displayName,
            actorRole: record.role || 'Owner',
            action: 'Login Dasbor Admin',
            detail: `Masuk sebagai Owner (${record.email}).`,
            ipAddress: loginGeo.ipAddress,
            country: loginGeo.country,
            countryCode: loginGeo.countryCode,
          },
        ]);
        res.json({
          token,
          session: ownerSession,
          adminMeta: {
            displayName: record.displayName,
            email: record.email,
            role: record.role,
            avatarUrl: record.avatarUrl,
            isDefaultPassword: record.isDefaultPassword,
          },
        });
        return;
      }

      const staffList = await listStaffAccounts();
      const matchedStaff = staffList.find((acc) => acc.email.trim().toLowerCase() === cleanId);
      if (!matchedStaff) {
        res.status(401).json({ error: 'Email / username atau kata sandi tidak sesuai.' });
        return;
      }
      if (!matchedStaff.active) {
        res.status(403).json({
          error: 'Akun tugas ini sedang dinonaktifkan oleh Owner. Hubungi pengelola utama.',
        });
        return;
      }

      const staffPassMatches = verifyScryptPassword(
        password,
        matchedStaff.scryptSalt,
        matchedStaff.scryptHash
      );
      const staffLoginGeo = await resolveClientGeo(req);
      if (!staffPassMatches) {
        await appendActivityLogs([
          {
            category: 'admin',
            actor: matchedStaff.displayName,
            actorRole: matchedStaff.jobDeskTitle,
            action: 'Login Tim Gagal',
            detail: `Percobaan login dengan kata sandi salah (${matchedStaff.email}).`,
            ipAddress: staffLoginGeo.ipAddress,
            country: staffLoginGeo.country,
            countryCode: staffLoginGeo.countryCode,
          },
        ]);
        res.status(401).json({ error: 'Email / username atau kata sandi tidak sesuai.' });
        return;
      }

      const staffSession: AdminSessionContext = {
        accountType: 'staff',
        staffId: matchedStaff.id,
        email: matchedStaff.email,
        displayName: matchedStaff.displayName,
        role: matchedStaff.jobDeskTitle,
        jobDeskKey: matchedStaff.jobDeskKey,
        jobDeskSummary: matchedStaff.jobDeskSummary,
        allowedTabs: sanitizeAllowedStaffTabs(matchedStaff.allowedTabs),
        assignedBranchId: matchedStaff.assignedBranchId || undefined,
        tokenVersion: matchedStaff.tokenVersion ?? 0,
      };
      const token = signAdminSessionToken(staffSession);
      setAdminSessionCookie(res, token);
      touchOnlinePresence({
        actorKey: `staff:${matchedStaff.id}`,
        accountKind: 'staff',
        displayName: matchedStaff.displayName,
        roleLabel: matchedStaff.jobDeskTitle,
        isCashier: false,
        currentScreen: 'admin',
      });
      await appendActivityLogs([
        {
          category: 'team',
          actor: matchedStaff.displayName,
          actorRole: matchedStaff.jobDeskTitle,
          action: 'Login Akun Tim',
          detail: `Masuk ke dasbor tim (${matchedStaff.email}).`,
          ipAddress: staffLoginGeo.ipAddress,
          country: staffLoginGeo.country,
          countryCode: staffLoginGeo.countryCode,
        },
      ]);
      res.json({
        token,
        session: staffSession,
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

  app.get('/api/admin/session', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ authenticated: false });
      return;
    }
    try {
      const authRec = await getOrSeedAdminAuthRecord();
      res.json({
        authenticated: true,
        session: adminSession,
        adminMeta: {
          displayName: authRec.displayName,
          email: authRec.email,
          role: authRec.role,
          avatarUrl: authRec.avatarUrl,
          isDefaultPassword: authRec.isDefaultPassword,
        },
      });
    } catch {
      res.status(500).json({ error: 'Gagal memeriksa sesi admin.' });
    }
  });

  app.post('/api/admin/logout', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      if (adminSession) {
        removeOnlinePresence(
          adminSession.accountType === 'owner'
            ? 'owner'
            : `staff:${adminSession.staffId || adminSession.email}`
        );
        const geo = await resolveClientGeo(req).catch(() => ({
          ipAddress: '',
          country: '',
          countryCode: '',
        }));
        await appendActivityLogs([
          {
            category: adminSession.accountType === 'staff' ? 'team' : 'admin',
            actor: adminSession.displayName,
            actorRole: adminSession.role || 'Admin',
            action: 'Logout Dasbor Admin',
            detail: `Keluar dari sesi (${adminSession.email}).`,
            ipAddress: geo.ipAddress,
            country: geo.country,
            countryCode: geo.countryCode,
          },
        ]).catch(() => {});
      }
    } finally {
      clearAdminSessionCookie(res);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/bootstrap', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    try {
      const isOwner = adminSession.accountType === 'owner';
      const [publicCatalog, adminPrivate, authRec, adminNotifications, appRequests, staffList] =
        await Promise.all([
          getStoreSnapshot('public_catalog'),
          getStoreSnapshot('admin_private'),
          getOrSeedAdminAuthRecord(),
          adminSession.allowedTabs.includes('notifications') || isOwner
            ? listAdminNotifications()
            : Promise.resolve([]),
          adminSession.allowedTabs.includes('apk-apps') || isOwner
            ? listAppRequests()
            : Promise.resolve([]),
          isOwner ? listStaffAccounts() : Promise.resolve([]),
        ]);

      const scopedPrivate =
        adminPrivate && typeof adminPrivate === 'object'
          ? {
              ...(isOwner || adminSession.allowedTabs.includes('orders')
                ? { orders: (adminPrivate as Record<string, unknown>).orders }
                : {}),
              ...(isOwner || adminSession.allowedTabs.includes('integrations')
                ? {
                    wsSettings: (adminPrivate as Record<string, unknown>).wsSettings,
                    mapApiKey: (adminPrivate as Record<string, unknown>).mapApiKey,
                    movieApiKey: (adminPrivate as Record<string, unknown>).movieApiKey,
                  }
                : {}),
            }
          : null;

      res.json({
        session: adminSession,
        publicCatalog,
        adminPrivate: scopedPrivate,
        adminNotifications,
        appRequests,
        staffAccounts: isOwner ? staffList.map(toPublicStaffView) : [],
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

  app.get('/api/admin/staff', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession || adminSession.accountType !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner utama yang dapat mengelola akun tim & job desk.' });
      return;
    }
    try {
      const accounts = await listStaffAccounts();
      res.json({ staffAccounts: accounts.map(toPublicStaffView) });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat daftar akun tim.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/staff', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession || adminSession.accountType !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner utama yang dapat menambah akun tim.' });
      return;
    }
    const body = req.body as {
      displayName?: string;
      email?: string;
      password?: string;
      jobDeskKey?: string;
      jobDeskTitle?: string;
      jobDeskSummary?: string;
      allowedTabs?: string[];
      assignedBranchId?: string;
      active?: boolean;
    };

    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const rawKey = typeof body?.jobDeskKey === 'string' ? body.jobDeskKey : 'marketing';
    const jobDeskKey: Exclude<ServerJobDeskKey, 'owner'> = VALID_JOB_DESK_KEYS.has(
      rawKey as Exclude<ServerJobDeskKey, 'owner'>
    )
      ? (rawKey as Exclude<ServerJobDeskKey, 'owner'>)
      : 'custom';
    const jobDeskTitle =
      typeof body?.jobDeskTitle === 'string' && body.jobDeskTitle.trim()
        ? body.jobDeskTitle.trim().slice(0, 80)
        : jobDeskKey === 'cashier'
          ? 'Staff Kasir & POS'
          : 'Tim Marketing & Promosi';
    const jobDeskSummary =
      typeof body?.jobDeskSummary === 'string' ? body.jobDeskSummary.trim().slice(0, 280) : '';
    const allowedTabs = sanitizeAllowedStaffTabs(body?.allowedTabs);
    const assignedBranchId =
      typeof body?.assignedBranchId === 'string' && body.assignedBranchId.trim()
        ? body.assignedBranchId.trim().slice(0, 48)
        : undefined;
    const active = body?.active !== false;

    if (!displayName || !email || email.length < 3 || password.length < 6) {
      res.status(400).json({
        error: 'Nama lengkap, email/username login (min. 3 karakter), dan kata sandi (min. 6 karakter) wajib diisi.',
      });
      return;
    }

    try {
      const [ownerRec, existingStaff] = await Promise.all([
        getOrSeedAdminAuthRecord(),
        listStaffAccounts(),
      ]);
      if (email === ownerRec.email.trim().toLowerCase()) {
        res.status(409).json({ error: 'Email/username tersebut sudah dipakai akun Owner utama.' });
        return;
      }
      if (existingStaff.some((s) => s.email.trim().toLowerCase() === email)) {
        res.status(409).json({ error: 'Email/username sudah terdaftar pada akun tugas lain.' });
        return;
      }

      const { salt, hash } = hashScryptPassword(password);
      const nowIso = new Date().toISOString();
      const newStaff: ServerStaffAccount = {
        id: `staff-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        displayName,
        email,
        jobDeskKey,
        jobDeskTitle,
        jobDeskSummary,
        allowedTabs,
        assignedBranchId,
        active,
        scryptSalt: salt,
        scryptHash: hash,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const updatedList = [newStaff, ...existingStaff].slice(0, 50);
      await upsertStoreSnapshot('admin_staff_accounts', { accounts: updatedList });
      await appendActivityLogs([
        {
          category: 'team',
          actor: adminSession.displayName,
          actorRole: adminSession.role,
          action: 'Menambah Akun Tim Baru',
          detail: `${newStaff.displayName} (${newStaff.jobDeskTitle}) · ${newStaff.email}`,
          target: newStaff.id,
        },
      ]);
      res.status(201).json({ staffAccounts: updatedList.map(toPublicStaffView) });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membuat akun tim baru.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/admin/staff/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession || adminSession.accountType !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner utama yang dapat memperbarui akun tim.' });
      return;
    }
    const targetId = String(req.params.id || '').trim().slice(0, 80);
    if (!targetId) {
      res.status(400).json({ error: 'ID akun tim tidak valid.' });
      return;
    }

    const body = req.body as {
      displayName?: string;
      email?: string;
      password?: string;
      jobDeskKey?: string;
      jobDeskTitle?: string;
      jobDeskSummary?: string;
      allowedTabs?: string[];
      assignedBranchId?: string | null;
      active?: boolean;
    };

    try {
      const [ownerRec, existingStaff] = await Promise.all([
        getOrSeedAdminAuthRecord(),
        listStaffAccounts(),
      ]);
      const target = existingStaff.find((s) => s.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Akun tim tidak ditemukan.' });
        return;
      }

      const nextEmail =
        typeof body?.email === 'string' && body.email.trim()
          ? body.email.trim().toLowerCase().slice(0, 120)
          : target.email;

      if (nextEmail === ownerRec.email.trim().toLowerCase()) {
        res.status(409).json({ error: 'Email/username sudah digunakan Owner utama.' });
        return;
      }
      if (existingStaff.some((s) => s.id !== targetId && s.email.trim().toLowerCase() === nextEmail)) {
        res.status(409).json({ error: 'Email/username sudah dipakai akun tim lainnya.' });
        return;
      }

      if (typeof body?.password === 'string' && body.password.length > 0 && body.password.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }

      const rawKey = typeof body?.jobDeskKey === 'string' ? body.jobDeskKey : target.jobDeskKey;
      const nextJobDeskKey: Exclude<ServerJobDeskKey, 'owner'> = VALID_JOB_DESK_KEYS.has(
        rawKey as Exclude<ServerJobDeskKey, 'owner'>
      )
        ? (rawKey as Exclude<ServerJobDeskKey, 'owner'>)
        : target.jobDeskKey;

      let nextSalt = target.scryptSalt;
      let nextHash = target.scryptHash;
      if (typeof body?.password === 'string' && body.password.length >= 6) {
        const hashed = hashScryptPassword(body.password);
        nextSalt = hashed.salt;
        nextHash = hashed.hash;
      }

      const nextAssignedBranchId =
        'assignedBranchId' in body
          ? typeof body.assignedBranchId === 'string' && body.assignedBranchId.trim()
            ? body.assignedBranchId.trim().slice(0, 48)
            : undefined
          : target.assignedBranchId;

      const updatedStaff: ServerStaffAccount = {
        ...target,
        displayName:
          typeof body?.displayName === 'string' && body.displayName.trim()
            ? body.displayName.trim().slice(0, 80)
            : target.displayName,
        email: nextEmail,
        jobDeskKey: nextJobDeskKey,
        jobDeskTitle:
          typeof body?.jobDeskTitle === 'string' && body.jobDeskTitle.trim()
            ? body.jobDeskTitle.trim().slice(0, 80)
            : target.jobDeskTitle,
        jobDeskSummary:
          typeof body?.jobDeskSummary === 'string'
            ? body.jobDeskSummary.trim().slice(0, 280)
            : target.jobDeskSummary,
        allowedTabs: Array.isArray(body?.allowedTabs)
          ? sanitizeAllowedStaffTabs(body.allowedTabs)
          : target.allowedTabs,
        assignedBranchId: nextAssignedBranchId,
        active: typeof body?.active === 'boolean' ? body.active : target.active,
        scryptSalt: nextSalt,
        scryptHash: nextHash,
        updatedAt: new Date().toISOString(),
      };

      const nextList = existingStaff.map((s) => (s.id === targetId ? updatedStaff : s));
      await upsertStoreSnapshot('admin_staff_accounts', { accounts: nextList });
      await appendActivityLogs([
        {
          category: 'team',
          actor: adminSession.displayName,
          actorRole: adminSession.role,
          action: 'Memperbarui Akun Tim',
          detail: `${updatedStaff.displayName} (${updatedStaff.jobDeskTitle}) · Status: ${updatedStaff.active ? 'Aktif' : 'Nonaktif'}`,
          target: updatedStaff.id,
        },
      ]);
      res.json({ staffAccounts: nextList.map(toPublicStaffView) });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui akun tim.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/staff/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession || adminSession.accountType !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner utama yang dapat menghapus akun tim.' });
      return;
    }
    const targetId = String(req.params.id || '').trim().slice(0, 80);
    if (!targetId) {
      res.status(400).json({ error: 'ID akun tim tidak valid.' });
      return;
    }
    try {
      const existing = await listStaffAccounts();
      const removed = existing.find((s) => s.id === targetId);
      const updated = existing.filter((s) => s.id !== targetId);
      await upsertStoreSnapshot('admin_staff_accounts', { accounts: updated });
      await appendActivityLogs([
        {
          category: 'team',
          actor: adminSession.displayName,
          actorRole: adminSession.role,
          action: 'Menghapus Akun Tim',
          detail: removed ? `${removed.displayName} (${removed.email})` : `ID ${targetId}`,
          target: targetId,
        },
      ]);
      res.json({ staffAccounts: updated.map(toPublicStaffView) });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus akun tim.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/admin/app-requests', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('apk-apps')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul APK & Klien.' });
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
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('apk-apps')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul APK & Klien.' });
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

  app.post(
    '/api/admin/apk/upload',
    express.raw({
      type: [
        'application/vnd.android.package-archive',
        'application/octet-stream',
        'application/zip',
        'application/x-zip-compressed',
        'application/x-ios-app',
      ],
      limit: '150mb',
    }),
    async (req: Request, res: Response) => {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      if (!adminSession) {
        res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
        return;
      }
      if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('apk-apps')) {
        res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul APK & Klien.' });
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length < 4) {
        res.status(400).json({ error: 'File installer kosong atau format tidak didukung.' });
        return;
      }
      // Verify standard ZIP magic header (PK\x03\x04) used by valid .apk and .ipa packages
      const isZipArchive =
        req.body[0] === 0x50 &&
        req.body[1] === 0x4b &&
        (req.body[2] === 0x03 || req.body[2] === 0x05) &&
        (req.body[3] === 0x04 || req.body[3] === 0x06);
      if (!isZipArchive) {
        res.status(400).json({
          error: 'File tidak dikenali sebagai paket .apk atau .ipa yang valid.',
        });
        return;
      }

      const rawHeaderName =
        typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : '';
      let decodedHeader = rawHeaderName;
      try {
        decodedHeader = decodeURIComponent(rawHeaderName);
      } catch {
        // ignore malformed URI component
      }
      const ext = path.extname(decodedHeader).toLowerCase();
      if (ext !== '.apk' && ext !== '.ipa') {
        res.status(400).json({ error: 'Ekstensi file wajib .apk (Android) atau .ipa (iOS).' });
        return;
      }

      const baseRaw = path
        .basename(decodedHeader, ext)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64);
      const safeFileName = `${baseRaw || 'bunawan-atelier'}${ext}`;
      if (!SAFE_MOBILE_PKG_FILENAME_RE.test(safeFileName)) {
        res.status(400).json({ error: 'Nama file installer tidak valid.' });
        return;
      }

      const targetPath = path.resolve(APK_DIST_DIR, safeFileName);
      if (!targetPath.startsWith(APK_DIST_DIR + path.sep)) {
        res.status(400).json({ error: 'Lokasi penyimpanan file tidak valid.' });
        return;
      }

      try {
        await fs.promises.mkdir(APK_DIST_DIR, { recursive: true });
        await fs.promises.writeFile(targetPath, req.body);
        const stat = await fs.promises.stat(targetPath);
        res.json({
          ok: true,
          fileName: safeFileName,
          url: `/apk/${safeFileName}`,
          sizeBytes: stat.size,
          kind: ext === '.ipa' ? 'ios' : 'android',
          updatedAt: stat.mtime.toISOString(),
        });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Gagal menyimpan file installer.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.delete('/api/admin/apk/:filename', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('apk-apps')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul APK & Klien.' });
      return;
    }
    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_MOBILE_PKG_FILENAME_RE.test(rawName)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    const resolved = path.resolve(APK_DIST_DIR, rawName);
    if (!resolved.startsWith(APK_DIST_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File tidak ditemukan di server.' });
      return;
    }
    try {
      await fs.promises.unlink(resolved);
      res.json({ ok: true, deleted: rawName });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menghapus file installer.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/admin/app-requests/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('apk-apps')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke modul APK & Klien.' });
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
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('notifications')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke notifikasi.' });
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
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('notifications')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke notifikasi.' });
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
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('notifications')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke notifikasi.' });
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
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }

    const isOwner = adminSession.accountType === 'owner';
    const canTab = (tab: ServerAdminTab) => isOwner || adminSession.allowedTabs.includes(tab);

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
        const incoming = body.publicCatalog;
        const nextPublic: Record<string, unknown> = { ...existingPublic };

        if (canTab('products') || canTab('kasir-qr')) {
          if ('products' in incoming) nextPublic.products = incoming.products;
        }
        if (canTab('products')) {
          if ('hotCategories' in incoming) nextPublic.hotCategories = incoming.hotCategories;
          if ('publicNotifications' in incoming) {
            nextPublic.publicNotifications = incoming.publicNotifications;
          }
        }
        if ((canTab('products') || canTab('branches')) && Array.isArray(incoming.branches)) {
          const seenBranchIds = new Set<string>();
          const sanitizedBranches = incoming.branches
            .slice(0, 50)
            .map((rawBranch) => {
              if (!rawBranch || typeof rawBranch !== 'object') return null;
              const b = rawBranch as Record<string, unknown>;
              const id = typeof b.id === 'string' ? b.id.trim().slice(0, 48) : '';
              const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : '';
              if (!id || !name || seenBranchIds.has(id)) return null;
              seenBranchIds.add(id);
              const code =
                typeof b.code === 'string' && b.code.trim()
                  ? b.code.trim().toUpperCase().slice(0, 12)
                  : id.slice(0, 6).toUpperCase();
              return {
                id,
                code,
                name,
                address: typeof b.address === 'string' ? b.address.trim().slice(0, 240) : '',
                city: typeof b.city === 'string' ? b.city.trim().slice(0, 80) : '',
                phone: typeof b.phone === 'string' ? b.phone.trim().slice(0, 40) : '',
                managerName:
                  typeof b.managerName === 'string' ? b.managerName.trim().slice(0, 80) : '',
                openingHours:
                  typeof b.openingHours === 'string' && b.openingHours.trim()
                    ? b.openingHours.trim().slice(0, 80)
                    : '09.00 - 21.00 WIB',
                isMain: Boolean(b.isMain),
                active: b.active !== false,
                notes:
                  typeof b.notes === 'string' && b.notes.trim()
                    ? b.notes.trim().slice(0, 240)
                    : undefined,
                lat: typeof b.lat === 'number' && Number.isFinite(b.lat) ? b.lat : undefined,
                lng: typeof b.lng === 'number' && Number.isFinite(b.lng) ? b.lng : undefined,
              };
            })
            .filter(Boolean);
          if (sanitizedBranches.length > 0) {
            nextPublic.branches = sanitizedBranches;
          }
        }
        if (
          (canTab('products') || canTab('marketing')) &&
          Array.isArray(incoming.discountVouchers)
        ) {
          nextPublic.discountVouchers = incoming.discountVouchers
            .slice(0, 100)
            .map((rawVoucher) => {
              if (!rawVoucher || typeof rawVoucher !== 'object') return null;
              const v = rawVoucher as Record<string, unknown>;
              const code =
                typeof v.code === 'string'
                  ? v.code.trim().toUpperCase().replace(/\s+/g, '').slice(0, 32)
                  : '';
              if (!code) return null;
              const discountType = v.discountType === 'fixed' ? 'fixed' : 'percent';
              const rawVal = Number(v.discountValue) || 0;
              const discountValue =
                discountType === 'percent'
                  ? Math.max(1, Math.min(100, Math.round(rawVal)))
                  : Math.max(1000, Math.round(rawVal));
              const kind =
                v.kind === 'promo' || v.kind === 'voucher' || v.kind === 'diskon'
                  ? v.kind
                  : 'voucher';
              const branchIds = Array.isArray(v.branchIds)
                ? v.branchIds
                    .map((id) => (typeof id === 'string' ? id.trim().slice(0, 48) : ''))
                    .filter(Boolean)
                    .slice(0, 50)
                : undefined;
              return {
                id:
                  typeof v.id === 'string' && v.id.trim()
                    ? v.id.trim().slice(0, 64)
                    : `vch-${code.toLowerCase()}`,
                code,
                title:
                  typeof v.title === 'string' && v.title.trim()
                    ? v.title.trim().slice(0, 100)
                    : `Voucher ${code}`,
                kind,
                discountType,
                discountValue,
                minSubtotal: Math.max(0, Math.round(Number(v.minSubtotal) || 0)),
                maxDiscount: Math.max(0, Math.round(Number(v.maxDiscount) || 0)),
                branchIds: branchIds && branchIds.length > 0 ? branchIds : undefined,
                active: Boolean(v.active),
                expiresAt:
                  typeof v.expiresAt === 'string' ? v.expiresAt.trim().slice(0, 60) : undefined,
                description:
                  typeof v.description === 'string'
                    ? v.description.trim().slice(0, 280)
                    : undefined,
                createdAt:
                  typeof v.createdAt === 'string' && v.createdAt.trim()
                    ? v.createdAt.trim().slice(0, 40)
                    : 'Terdaftar',
              };
            })
            .filter(Boolean);
        }
        if (canTab('preloved') && 'preloved' in incoming) {
          nextPublic.preloved = incoming.preloved;
        }
        if (canTab('jastip')) {
          if ('trips' in incoming) nextPublic.trips = incoming.trips;
          if (incoming.myTripSettings && typeof incoming.myTripSettings === 'object') {
            const rawMt = incoming.myTripSettings as Record<string, unknown>;
            const rawCountries = Array.isArray(rawMt.selectedCountries)
              ? rawMt.selectedCountries
                  .map((c) => (typeof c === 'string' ? c.trim().slice(0, 60) : ''))
                  .filter(Boolean)
                  .slice(0, 50)
              : [];
            const rawDomesticCities = Array.isArray(rawMt.selectedDomesticCities)
              ? rawMt.selectedDomesticCities
                  .map((c) => (typeof c === 'string' ? c.trim().slice(0, 60) : ''))
                  .filter(Boolean)
                  .slice(0, 50)
              : [];
            const rawMode = rawMt.displayMode;
            const displayMode =
              rawMode === 'mancanegara' || rawMode === 'domestik' || rawMode === 'all'
                ? rawMode
                : 'all';
            nextPublic.myTripSettings = {
              displayMode,
              selectedCountries: Array.from(new Set(rawCountries)),
              selectedDomesticCities: Array.from(new Set(rawDomesticCities)),
              showCountryFilterOnPublicPage: Boolean(rawMt.showCountryFilterOnPublicPage),
            };
          }
          if ('publicNotifications' in incoming) {
            nextPublic.publicNotifications = incoming.publicNotifications;
          }
        }
        if (canTab('movies')) {
          if ('movies' in incoming) nextPublic.movies = incoming.movies;
          if ('tvChannels' in incoming) nextPublic.tvChannels = incoming.tvChannels;
          if ('movieApiSettings' in incoming) nextPublic.movieApiSettings = incoming.movieApiSettings;
        }
        if (
          (canTab('movies') || canTab('calendar')) &&
          incoming.tiktokLiveSettings &&
          typeof incoming.tiktokLiveSettings === 'object'
        ) {
          const rawTt = incoming.tiktokLiveSettings as Record<string, unknown>;
          const rawHandle =
            typeof rawTt.channelHandle === 'string' ? rawTt.channelHandle.trim().slice(0, 64) : '';
          const cleanHandle = rawHandle
            ? rawHandle.startsWith('@')
              ? rawHandle
              : `@${rawHandle}`
            : '@bunawanatelier';
          const schedules = Array.isArray(rawTt.schedules)
            ? rawTt.schedules
                .slice(0, 60)
                .map((rawSch) => {
                  if (!rawSch || typeof rawSch !== 'object') return null;
                  const s = rawSch as Record<string, unknown>;
                  return {
                    id:
                      typeof s.id === 'string' && s.id.trim()
                        ? s.id.trim().slice(0, 64)
                        : `tt-${Date.now()}`,
                    title:
                      typeof s.title === 'string' && s.title.trim()
                        ? s.title.trim().slice(0, 140)
                        : 'Sesi Live TikTok',
                    dayDateLabel:
                      typeof s.dayDateLabel === 'string'
                        ? s.dayDateLabel.trim().slice(0, 80)
                        : 'Terjadwal',
                    timeLabel:
                      typeof s.timeLabel === 'string'
                        ? s.timeLabel.trim().slice(0, 60)
                        : '19:30 WIB',
                    hostName:
                      typeof s.hostName === 'string'
                        ? s.hostName.trim().slice(0, 80)
                        : 'Bunawan Atelier',
                    topic:
                      typeof s.topic === 'string' ? s.topic.trim().slice(0, 320) : '',
                    featuredTag:
                      typeof s.featuredTag === 'string' && s.featuredTag.trim()
                        ? s.featuredTag.trim().slice(0, 60)
                        : undefined,
                    published: s.published !== false,
                  };
                })
                .filter(Boolean)
            : [];
          nextPublic.tiktokLiveSettings = {
            channelHandle: cleanHandle,
            channelDisplayName:
              typeof rawTt.channelDisplayName === 'string' && rawTt.channelDisplayName.trim()
                ? rawTt.channelDisplayName.trim().slice(0, 100)
                : 'Bunawan Atelier Official',
            liveUrl:
              sanitizeSafeHttpUrl(rawTt.liveUrl) ||
              `https://www.tiktok.com/${cleanHandle}/live`,
            embedUrl: sanitizeSafeHttpUrl(rawTt.embedUrl) || '',
            streamUrl: sanitizeSafeHttpUrl(rawTt.streamUrl) || '',
            autoDetectLive: rawTt.autoDetectLive !== false,
            lastSyncedAt:
              typeof rawTt.lastSyncedAt === 'string' ? rawTt.lastSyncedAt.trim().slice(0, 60) : '',
            streamTitle:
              typeof rawTt.streamTitle === 'string' && rawTt.streamTitle.trim()
                ? rawTt.streamTitle.trim().slice(0, 160)
                : 'Live Streaming Bunawan Atelier',
            streamDescription:
              typeof rawTt.streamDescription === 'string'
                ? rawTt.streamDescription.trim().slice(0, 500)
                : '',
            isLiveNow: Boolean(rawTt.isLiveNow),
            viewerCountLabel:
              typeof rawTt.viewerCountLabel === 'string'
                ? rawTt.viewerCountLabel.trim().slice(0, 60)
                : 'TikTok Live Studio',
            announcement:
              typeof rawTt.announcement === 'string'
                ? rawTt.announcement.trim().slice(0, 280)
                : '',
            schedules,
          };
        }
        if (canTab('payment') && 'paymentSettings' in incoming) {
          nextPublic.paymentSettings = incoming.paymentSettings;
        }
        if (
          canTab('kasir-qr') &&
          incoming.kasirTaxSettings &&
          typeof incoming.kasirTaxSettings === 'object'
        ) {
          const rawTax = incoming.kasirTaxSettings as Record<string, unknown>;
          const parsedRate = Number(rawTax.ratePercent);
          const safeRate = Number.isFinite(parsedRate)
            ? Math.min(100, Math.max(0, Number(parsedRate.toFixed(2))))
            : 10;
          const safeLabel =
            typeof rawTax.label === 'string' && rawTax.label.trim()
              ? rawTax.label.trim().slice(0, 24)
              : 'PPN';
          nextPublic.kasirTaxSettings = {
            enabled: rawTax.enabled !== false,
            ratePercent: safeRate,
            label: safeLabel,
          };
        }
        if (canTab('shipping')) {
          if (Array.isArray(incoming.shippingCouriers)) {
            const validCats = new Set(['ekspedisi', 'instan', 'cargo', 'pickup']);
            nextPublic.shippingCouriers = incoming.shippingCouriers
              .slice(0, 60)
              .map((raw) => {
                if (!raw || typeof raw !== 'object') return null;
                const row = raw as Record<string, unknown>;
                const id =
                  typeof row.id === 'string' && row.id.trim()
                    ? row.id.trim().slice(0, 64)
                    : '';
                const name = typeof row.name === 'string' ? sanitizeLogText(row.name, 80) : '';
                if (!id || !name) return null;
                const rawTrack =
                  typeof row.trackingUrlTemplate === 'string' ? row.trackingUrlTemplate.trim() : '';
                let safeTrack = '';
                if (rawTrack && rawTrack.length <= 320 && /^https?:\/\//i.test(rawTrack)) {
                  safeTrack = rawTrack;
                }
                const rateNum = Number(row.rate);
                const safeRate = Number.isFinite(rateNum)
                  ? Math.min(100_000_000, Math.max(0, Math.round(rateNum)))
                  : 0;
                const cat = typeof row.category === 'string' && validCats.has(row.category)
                  ? row.category
                  : 'ekspedisi';
                return {
                  id,
                  code:
                    typeof row.code === 'string' && row.code.trim()
                      ? row.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'EXP'
                      : 'EXP',
                  name,
                  serviceName:
                    typeof row.serviceName === 'string' && row.serviceName.trim()
                      ? sanitizeLogText(row.serviceName, 60)
                      : 'Reguler',
                  category: cat,
                  rate: safeRate,
                  estimatedDays:
                    typeof row.estimatedDays === 'string' && row.estimatedDays.trim()
                      ? sanitizeLogText(row.estimatedDays, 48)
                      : '2–3 hari kerja',
                  codSupported: row.codSupported === true,
                  insuranceAvailable: row.insuranceAvailable === true,
                  ...(safeTrack ? { trackingUrlTemplate: safeTrack } : {}),
                  ...(typeof row.notes === 'string' && row.notes.trim()
                    ? { notes: sanitizeLogText(row.notes, 200) }
                    : {}),
                  active: row.active !== false,
                  isDefault: row.isDefault === true,
                };
              })
              .filter(Boolean);
          }
          if (incoming.shippingSettings && typeof incoming.shippingSettings === 'object') {
            const rawSs = incoming.shippingSettings as Record<string, unknown>;
            const minNum = Number(rawSs.freeShippingMinSubtotal);
            nextPublic.shippingSettings = {
              freeShippingEnabled: rawSs.freeShippingEnabled === true,
              freeShippingMinSubtotal: Number.isFinite(minNum)
                ? Math.min(1_000_000_000, Math.max(0, Math.round(minNum)))
                : 1500000,
              defaultOriginBranchId:
                typeof rawSs.defaultOriginBranchId === 'string'
                  ? rawSs.defaultOriginBranchId.trim().slice(0, 64)
                  : '',
              senderName:
                typeof rawSs.senderName === 'string' && rawSs.senderName.trim()
                  ? sanitizeLogText(rawSs.senderName, 80)
                  : 'Bunawan Atelier',
              senderPhone:
                typeof rawSs.senderPhone === 'string' && rawSs.senderPhone.trim()
                  ? sanitizeLogText(rawSs.senderPhone, 40)
                  : '',
              pickupEnabled: rawSs.pickupEnabled !== false,
              defaultCourierId:
                typeof rawSs.defaultCourierId === 'string'
                  ? rawSs.defaultCourierId.trim().slice(0, 64)
                  : '',
              handlingNote:
                typeof rawSs.handlingNote === 'string'
                  ? sanitizeLogText(rawSs.handlingNote, 280)
                  : '',
            };
          }
        }
        if (canTab('integrations') && 'mapSettings' in incoming) {
          nextPublic.mapSettings = incoming.mapSettings;
        }
        if (canTab('ai') && 'aiSettings' in incoming) {
          nextPublic.aiSettings = incoming.aiSettings;
        }
        if (canTab('orders')) {
          if ('publicOrders' in incoming) {
            nextPublic.publicOrders = incoming.publicOrders;
          }
          if (incoming.bookingSettings && typeof incoming.bookingSettings === 'object') {
            const rawBk = incoming.bookingSettings as Record<string, unknown>;
            const rawDates = Array.isArray(rawBk.availableDates)
              ? rawBk.availableDates
                  .slice(0, 30)
                  .map((d) => {
                    if (!d || typeof d !== 'object') return null;
                    const row = d as Record<string, unknown>;
                    const dateStr =
                      typeof row.date === 'string' ? row.date.trim().slice(0, 40) : '';
                    if (!dateStr) return null;
                    return {
                      id:
                        typeof row.id === 'string' && row.id.trim()
                          ? row.id.trim().slice(0, 48)
                          : `slot-${dateStr.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
                      day:
                        typeof row.day === 'string' && row.day.trim()
                          ? row.day.trim().slice(0, 20)
                          : 'Hari',
                      date: dateStr,
                      enabled: row.enabled !== false,
                    };
                  })
                  .filter(Boolean)
              : [];
            const rawTimes = Array.isArray(rawBk.availableTimes)
              ? rawBk.availableTimes
                  .map((t) => (typeof t === 'string' ? t.trim().slice(0, 32) : ''))
                  .filter(Boolean)
                  .slice(0, 24)
              : [];
            nextPublic.bookingSettings = {
              privateFittingEnabled: rawBk.privateFittingEnabled !== false,
              customCakeEnabled: rawBk.customCakeEnabled !== false,
              jastipPonyEnabled: rawBk.jastipPonyEnabled !== false,
              dpAmount: Math.max(0, Math.round(Number(rawBk.dpAmount) || 0)),
              availableDates: rawDates,
              availableTimes: Array.from(new Set(rawTimes)),
              locationNote:
                typeof rawBk.locationNote === 'string'
                  ? rawBk.locationNote.trim().slice(0, 160)
                  : '',
              closedMessage:
                typeof rawBk.closedMessage === 'string'
                  ? rawBk.closedMessage.trim().slice(0, 300)
                  : '',
            };
          }
        }
        if (canTab('apk-apps') && incoming.apkSettings && typeof incoming.apkSettings === 'object') {
          const rawApk = incoming.apkSettings as Record<string, unknown>;
          const rawUrl = typeof rawApk.apkUrl === 'string' ? rawApk.apkUrl.trim() : '';
          const rawIosUrl = typeof rawApk.iosUrl === 'string' ? rawApk.iosUrl.trim() : '';
          const safeLocalApk =
            rawUrl.startsWith('/apk/') && SAFE_APK_FILENAME_RE.test(rawUrl.slice(5)) ? rawUrl : '';
          const safeLocalIos =
            rawIosUrl.startsWith('/apk/') && SAFE_IOS_FILENAME_RE.test(rawIosUrl.slice(5))
              ? rawIosUrl
              : '';
          nextPublic.apkSettings = {
            ...rawApk,
            apkUrl: safeLocalApk || sanitizeSafeHttpUrl(rawApk.apkUrl),
            iosUrl: safeLocalIos || sanitizeSafeHttpUrl(rawApk.iosUrl),
          };
        }
        if (canTab('diary') && Array.isArray(incoming.diaryPosts)) {
          nextPublic.diaryPosts = incoming.diaryPosts
            .slice(0, 100)
            .map((rawPost) => {
              if (!rawPost || typeof rawPost !== 'object') return null;
              const p = rawPost as Record<string, unknown>;
              const safeMedia = sanitizeSafeMediaUrl(p.mediaUrl);
              const safeCustomAudio = sanitizeSafeMediaUrl(p.customMusicUrl);
              return {
                ...p,
                title: typeof p.title === 'string' ? p.title.slice(0, 160) : 'Catatan Atelier',
                caption: typeof p.caption === 'string' ? p.caption.slice(0, 2000) : '',
                mood: typeof p.mood === 'string' ? p.mood.slice(0, 60) : undefined,
                location: typeof p.location === 'string' ? p.location.slice(0, 100) : undefined,
                mediaUrl: safeMedia || undefined,
                customMusicUrl: safeCustomAudio || undefined,
              };
            })
            .filter(Boolean);
        }
        if (
          canTab('diary') &&
          incoming.diarySettings &&
          typeof incoming.diarySettings === 'object'
        ) {
          const rawSettings = incoming.diarySettings as Record<string, unknown>;
          const safeDefaultCustomAudio = sanitizeSafeMediaUrl(rawSettings.defaultCustomMusicUrl);
          const normalizeDiaryScale = (v: unknown) =>
            v === 'full-frame' || v === 'scale-fit' || v === 'shrink-fit' ? v : 'full-frame';
          nextPublic.diarySettings = {
            headerTitle:
              typeof rawSettings.headerTitle === 'string'
                ? rawSettings.headerTitle.slice(0, 120)
                : 'My Diary · Jurnal Harian.',
            headerSubtitle:
              typeof rawSettings.headerSubtitle === 'string'
                ? rawSettings.headerSubtitle.slice(0, 400)
                : '',
            defaultMusicTrackId:
              typeof rawSettings.defaultMusicTrackId === 'string'
                ? rawSettings.defaultMusicTrackId
                : 'morning-atelier',
            defaultCustomMusicUrl: safeDefaultCustomAudio || undefined,
            defaultCustomMusicLabel:
              typeof rawSettings.defaultCustomMusicLabel === 'string'
                ? rawSettings.defaultCustomMusicLabel.slice(0, 120)
                : undefined,
            photoScaleMobile: normalizeDiaryScale(rawSettings.photoScaleMobile),
            photoScaleTablet: normalizeDiaryScale(rawSettings.photoScaleTablet),
            photoScaleDesktop: normalizeDiaryScale(rawSettings.photoScaleDesktop),
            fullFrameDefaultApplied: true,
          };
        }
        if (canTab('calendar') && Array.isArray(incoming.calendarEvents)) {
          nextPublic.calendarEvents = incoming.calendarEvents
            .slice(0, 200)
            .map((rawEvt) => {
              if (!rawEvt || typeof rawEvt !== 'object') return null;
              const ev = rawEvt as Record<string, unknown>;
              return {
                ...ev,
                title: typeof ev.title === 'string' ? ev.title.slice(0, 160) : 'Agenda Butik',
                description: typeof ev.description === 'string' ? ev.description.slice(0, 1500) : '',
                location: typeof ev.location === 'string' ? ev.location.slice(0, 120) : undefined,
                timeLabel: typeof ev.timeLabel === 'string' ? ev.timeLabel.slice(0, 80) : undefined,
                highlightBadge:
                  typeof ev.highlightBadge === 'string' ? ev.highlightBadge.slice(0, 80) : undefined,
              };
            })
            .filter(Boolean);
        }
        if (
          canTab('calendar') &&
          incoming.calendarSettings &&
          typeof incoming.calendarSettings === 'object'
        ) {
          const rawCalSet = incoming.calendarSettings as Record<string, unknown>;
          nextPublic.calendarSettings = {
            headerTitle:
              typeof rawCalSet.headerTitle === 'string'
                ? rawCalSet.headerTitle.slice(0, 120)
                : 'Kalender Butik & Hari Istimewa',
            headerSubtitle:
              typeof rawCalSet.headerSubtitle === 'string'
                ? rawCalSet.headerSubtitle.slice(0, 400)
                : '',
            showNationalHolidays:
              typeof rawCalSet.showNationalHolidays === 'boolean'
                ? rawCalSet.showNationalHolidays
                : true,
            showObservances:
              typeof rawCalSet.showObservances === 'boolean' ? rawCalSet.showObservances : true,
          };
        }
        if (isOwner && typeof incoming.demoDataEnabled === 'boolean') {
          nextPublic.demoDataEnabled = incoming.demoDataEnabled;
        }
        if (
          canTab('theme') &&
          typeof incoming.themeId === 'string' &&
          [
            'royal-atelier',
            'kebaya-joglo-pink',
            'sakura-blush-pink',
            'kebaya-joglo-champagne',
            'hijab-modern-luxury',
            'hijab-karir-office',
            'non-hijab-karir-office',
            'paris-haute-couture',
            'korean-street-chic',
            'resort-old-money',
          ].includes(incoming.themeId)
        ) {
          nextPublic.themeId = incoming.themeId;
        }
        if (
          (canTab('theme') || canTab('calendar')) &&
          incoming.holidayAnimationSettings &&
          typeof incoming.holidayAnimationSettings === 'object'
        ) {
          const rawHol = incoming.holidayAnimationSettings as Record<string, unknown>;
          const allowedHolidayThemeIds = new Set([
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
          ]);
          const mode =
            rawHol.mode === 'auto' || rawHol.mode === 'manual' || rawHol.mode === 'off'
              ? rawHol.mode
              : 'auto';
          const manualThemeId =
            typeof rawHol.manualThemeId === 'string' &&
            allowedHolidayThemeIds.has(rawHol.manualThemeId)
              ? rawHol.manualThemeId
              : 'natal';
          const intensity =
            rawHol.intensity === 'halus' || rawHol.intensity === 'meriah'
              ? rawHol.intensity
              : 'halus';
          nextPublic.holidayAnimationSettings = {
            enabled: typeof rawHol.enabled === 'boolean' ? rawHol.enabled : true,
            mode,
            manualThemeId,
            includeObservances:
              typeof rawHol.includeObservances === 'boolean' ? rawHol.includeObservances : true,
            showGreetingBanner:
              typeof rawHol.showGreetingBanner === 'boolean' ? rawHol.showGreetingBanner : true,
            syncBackground:
              typeof rawHol.syncBackground === 'boolean' ? rawHol.syncBackground : true,
            syncWebappTheme:
              typeof rawHol.syncWebappTheme === 'boolean' ? rawHol.syncWebappTheme : true,
            intensity,
          };
        }
        if ((isOwner || canTab('products') || canTab('jastip')) && 'publicNotifications' in incoming) {
          nextPublic.publicNotifications = incoming.publicNotifications;
        }
        if (existingPublic.publicComments) {
          nextPublic.publicComments = existingPublic.publicComments;
        }
        if (Array.isArray(existingPublic.deletedCommentIds)) {
          nextPublic.deletedCommentIds = existingPublic.deletedCommentIds;
        }
        if (Array.isArray(existingPublic.tripPosts)) {
          nextPublic.tripPosts = existingPublic.tripPosts;
        }
        if (Array.isArray(existingPublic.customMapDestinations)) {
          nextPublic.customMapDestinations = existingPublic.customMapDestinations;
        }
        nextPublic.publicCleanupV1 = true;
        await upsertStoreSnapshot('public_catalog', nextPublic);
        cachedFallbackCatalog = null;
      }

      if (body.adminPrivate && typeof body.adminPrivate === 'object') {
        const existingPrivate = (await getStoreSnapshot('admin_private')) || {};
        const incomingPriv = body.adminPrivate;
        const nextPrivate: Record<string, unknown> = { ...existingPrivate };

        if (canTab('orders') && 'orders' in incomingPriv) {
          nextPrivate.orders = incomingPriv.orders;
        } else if (canTab('kasir-qr') && Array.isArray(incomingPriv.orders)) {
          const existingOrders = Array.isArray(existingPrivate.orders)
            ? (existingPrivate.orders as Array<Record<string, unknown>>)
            : [];
          const existingIds = new Set(
            existingOrders
              .map((o) => (o && typeof o.id === 'string' ? o.id : ''))
              .filter(Boolean)
          );
          const newPosOrders = (incomingPriv.orders as Array<unknown>).filter((raw) => {
            if (!raw || typeof raw !== 'object') return false;
            const o = raw as Record<string, unknown>;
            return (
              typeof o.id === 'string' &&
              o.id.startsWith('POS-') &&
              !existingIds.has(o.id)
            );
          });
          if (newPosOrders.length > 0) {
            nextPrivate.orders = [...newPosOrders, ...existingOrders];
          }
        }
        if (canTab('integrations')) {
          if ('wsSettings' in incomingPriv) nextPrivate.wsSettings = incomingPriv.wsSettings;
          if ('mapApiKey' in incomingPriv) nextPrivate.mapApiKey = incomingPriv.mapApiKey;
          if ('movieApiKey' in incomingPriv) nextPrivate.movieApiKey = incomingPriv.movieApiKey;
        }
        await upsertStoreSnapshot('admin_private', nextPrivate);
      }

      if (body.adminMeta && typeof body.adminMeta === 'object' && isOwner) {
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

      const syncedParts: string[] = [];
      if (body.publicCatalog) {
        if ('themeId' in body.publicCatalog) syncedParts.push(`Tema (${String(body.publicCatalog.themeId)})`);
        if ('holidayAnimationSettings' in body.publicCatalog) {
          syncedParts.push('Animasi Hari Libur');
        }
        if ('demoDataEnabled' in body.publicCatalog) {
          syncedParts.push(`Data Demo (${body.publicCatalog.demoDataEnabled ? 'Aktif' : 'Nonaktif'})`);
        }
        if ('products' in body.publicCatalog) syncedParts.push('Produk');
        if ('preloved' in body.publicCatalog) syncedParts.push('Preloved');
        if ('trips' in body.publicCatalog || 'myTripSettings' in body.publicCatalog) {
          syncedParts.push('Jastip & My Trip Mancanegara');
        }
        if ('movies' in body.publicCatalog || 'tvChannels' in body.publicCatalog) syncedParts.push('Channel & TV');
        if ('diaryPosts' in body.publicCatalog) syncedParts.push('My Diary');
        if ('calendarEvents' in body.publicCatalog || 'calendarSettings' in body.publicCatalog) {
          syncedParts.push('Kalender & Agenda');
        }
        if ('paymentSettings' in body.publicCatalog) syncedParts.push('Pembayaran');
        if ('aiSettings' in body.publicCatalog) syncedParts.push('My AI');
      }
      if (body.adminPrivate && 'orders' in body.adminPrivate) syncedParts.push('Pesanan');
      if (syncedParts.length > 0) {
        await appendActivityLogs([
          {
            category: 'catalog',
            actor: adminSession.displayName,
            actorRole: adminSession.role,
            action: 'Sinkronisasi Pengaturan & Katalog',
            detail: `Memperbarui ${syncedParts.slice(0, 5).join(', ')}`,
          },
        ]);
      }

      res.json({ ok: true, savedAt: new Date().toISOString() });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menyimpan pengaturan admin.';
      res.status(500).json({ error: msg });
    }
  });

  // ---------------- Public Visitor Telemetry & Admin Analytics / Activity Log ----------------
  app.post('/api/analytics/track', async (req: Request, res: Response) => {
    const body = req.body as {
      visitorId?: string;
      eventType?: string;
      screen?: string;
      label?: string;
      productId?: number;
      productName?: string;
      deviceType?: string;
    };

    const rawVisitorId =
      typeof body?.visitorId === 'string' && body.visitorId.trim()
        ? body.visitorId.trim().slice(0, 80)
        : `anon-${req.ip || 'web'}`;
    const visitorHash = crypto.createHash('sha256').update(rawVisitorId).digest('hex').slice(0, 12);
    const visitorCode = `Vis-${visitorHash.slice(0, 4).toUpperCase()}`;

    const allowedEvents = new Set([
      'pageview',
      'heartbeat',
      'product_view',
      'cart_add',
      'checkout_start',
      'ai_chat',
      'search',
    ]);
    const eventType = allowedEvents.has(String(body?.eventType || ''))
      ? String(body.eventType)
      : 'pageview';

    const cleanScreen =
      typeof body?.screen === 'string' && body.screen.trim()
        ? body.screen.trim().slice(0, 40)
        : 'home';
    if (cleanScreen === 'admin' || cleanScreen === 'login-admin') {
      res.json({ ok: true });
      return;
    }

    const screenLabel = SCREEN_LABEL_MAP[cleanScreen] || cleanScreen;
    const deviceType: 'mobile' | 'tablet' | 'desktop' =
      body?.deviceType === 'mobile'
        ? 'mobile'
        : body?.deviceType === 'tablet'
          ? 'tablet'
          : 'desktop';
    const browserLabel = detectBrowserLabel(req.headers['user-agent']);
    const now = Date.now();
    const clientGeo = await resolveClientGeo(req, eventType !== 'heartbeat');

    pruneActiveVisitors(now);
    const existingActive = activeVisitorsMap.get(visitorHash);
    if (existingActive) {
      existingActive.screen = cleanScreen;
      existingActive.screenLabel = screenLabel;
      existingActive.deviceType = deviceType;
      existingActive.browserLabel = browserLabel;
      existingActive.ipAddress = clientGeo.ipAddress;
      if (clientGeo.country && clientGeo.country !== 'Mendeteksi...') {
        existingActive.country = clientGeo.country;
        existingActive.countryCode = clientGeo.countryCode;
      }
      existingActive.lastSeenAt = now;
      if (eventType === 'pageview') {
        existingActive.pagesViewed += 1;
      }
    } else {
      activeVisitorsMap.set(visitorHash, {
        visitorHash,
        visitorCode,
        screen: cleanScreen,
        screenLabel,
        deviceType,
        browserLabel,
        ipAddress: clientGeo.ipAddress,
        country: clientGeo.country,
        countryCode: clientGeo.countryCode,
        pagesViewed: 1,
        connectedAt: now,
        connectedAtLabel: formatTimeLabelServer(),
        lastSeenAt: now,
      });
    }

    if (eventType === 'heartbeat') {
      res.json({ ok: true });
      return;
    }

    try {
      const store = await getOrInitVisitorAnalyticsStore();
      const todayKey = getWibDateKey(now);
      const bucket = store.dailyStats[todayKey] || {
        pageviews: 0,
        uniqueHashes: [],
        orders: 0,
        revenue: 0,
      };

      const isNewGlobalVisitor = !store.uniqueVisitorHashes.includes(visitorHash);
      if (isNewGlobalVisitor) {
        store.uniqueVisitorHashes = [...store.uniqueVisitorHashes, visitorHash].slice(-5000);
        store.deviceBreakdown[deviceType] = (store.deviceBreakdown[deviceType] || 0) + 1;
      }
      if (!bucket.uniqueHashes.includes(visitorHash)) {
        bucket.uniqueHashes = [...bucket.uniqueHashes, visitorHash].slice(-2000);
      }

      if (eventType === 'pageview') {
        store.totalPageviews += 1;
        bucket.pageviews += 1;
        store.screenCounts[cleanScreen] = (store.screenCounts[cleanScreen] || 0) + 1;
      } else if (eventType === 'product_view') {
        store.productViewsTotal += 1;
      } else if (eventType === 'cart_add') {
        store.cartAddsTotal += 1;
      }

      if (typeof body?.productId === 'number' && Number.isFinite(body.productId)) {
        const pidKey = String(body.productId);
        const prodName =
          sanitizeLogText(body.productName || body.label, 120) || `Produk #${body.productId}`;
        const prevProd = store.productStats[pidKey] || {
          productId: body.productId,
          name: prodName,
          views: 0,
          cartAdds: 0,
        };
        prevProd.name = prodName;
        if (eventType === 'product_view') prevProd.views += 1;
        if (eventType === 'cart_add') prevProd.cartAdds += 1;
        store.productStats[pidKey] = prevProd;
      }

      store.dailyStats[todayKey] = bucket;
      const dailyKeys = Object.keys(store.dailyStats).sort();
      if (dailyKeys.length > 45) {
        for (const oldKey of dailyKeys.slice(0, dailyKeys.length - 45)) {
          delete store.dailyStats[oldKey];
        }
      }

      const visitDetail =
        sanitizeLogText(body?.label || body?.productName, 140) ||
        (eventType === 'pageview'
          ? `Membuka ${screenLabel}`
          : eventType === 'cart_add'
            ? 'Menambahkan item ke keranjang'
            : eventType === 'checkout_start'
              ? 'Masuk ke halaman Checkout'
              : eventType === 'ai_chat'
                ? 'Bertanya ke My AI Stylist'
                : eventType === 'search'
                  ? 'Mencari produk di Etalase'
                  : `Melihat ${screenLabel}`);

      store.recentVisits = [
        {
          id: `vis-${now}-${crypto.randomBytes(2).toString('hex')}`,
          visitorCode,
          eventType,
          screen: cleanScreen,
          screenLabel,
          detail: visitDetail,
          deviceType,
          browserLabel,
          ipAddress: clientGeo.ipAddress,
          country: clientGeo.country,
          countryCode: clientGeo.countryCode,
          createdAt: formatWibLogTimestamp(now),
          timestamp: now,
        },
        ...store.recentVisits,
      ].slice(0, 80);

      await upsertStoreSnapshot('visitor_analytics', store as unknown as Record<string, unknown>);

      if (eventType === 'cart_add' || eventType === 'checkout_start' || eventType === 'ai_chat') {
        await appendActivityLogs([
          {
            category: 'visitor',
            actor: visitorCode,
            actorRole: `Pengunjung · ${deviceType}`,
            action:
              eventType === 'cart_add'
                ? 'Tambah ke Keranjang'
                : eventType === 'checkout_start'
                  ? 'Mulai Checkout'
                  : 'Interaksi My AI Stylist',
            detail: visitDetail,
            target: cleanScreen,
            ipAddress: clientGeo.ipAddress,
            country: clientGeo.country,
            countryCode: clientGeo.countryCode,
          },
        ]);
      }

      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.get('/api/admin/analytics', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid. Silakan login ulang.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('analytics')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke Analitik & Log.' });
      return;
    }

    try {
      const now = Date.now();
      pruneActiveVisitors(now);
      const [store, activityLogs, adminPrivate] = await Promise.all([
        getOrInitVisitorAnalyticsStore(),
        listActivityLogs(),
        getStoreSnapshot('admin_private'),
      ]);

      const rawOrders =
        adminPrivate && Array.isArray((adminPrivate as Record<string, unknown>).orders)
          ? ((adminPrivate as Record<string, unknown>).orders as Array<{
              status?: string;
              total?: number;
            }>)
          : [];
      const totalOrders = rawOrders.length;
      const lunasCount = rawOrders.filter((o) => o.status === 'Lunas').length;
      const bookingCount = rawOrders.filter((o) => o.status !== 'Lunas').length;
      const totalRevenue = rawOrders.reduce(
        (sum, o) => sum + (typeof o.total === 'number' && Number.isFinite(o.total) ? o.total : 0),
        0
      );

      const todayKey = getWibDateKey(now);
      const todayBucket = store.dailyStats[todayKey];
      const dailySeries = Array.from({ length: 14 }, (_, idx) => {
        const dTs = now - (13 - idx) * 86_400_000;
        const dKey = getWibDateKey(dTs);
        const b = store.dailyStats[dKey];
        return {
          date: dKey,
          label: formatWibDateShort(dKey),
          pageviews: b?.pageviews || 0,
          uniqueVisitors: b?.uniqueHashes?.length || 0,
          orders: b?.orders || 0,
          revenue: b?.revenue || 0,
        };
      });

      const totalScreenHits = Object.values(store.screenCounts).reduce((s, n) => s + n, 0);
      const topScreens = Object.entries(store.screenCounts)
        .map(([screen, count]) => ({
          screen,
          label: SCREEN_LABEL_MAP[screen] || screen,
          count,
          sharePct: totalScreenHits > 0 ? Math.round((count / totalScreenHits) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      const topProducts = Object.values(store.productStats)
        .sort((a, b) => b.views + b.cartAdds * 2 - (a.views + a.cartAdds * 2))
        .slice(0, 8);

      const activeVisitors = Array.from(activeVisitorsMap.values())
        .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
        .map((v) => ({
          visitorCode: v.visitorCode,
          screen: v.screen,
          screenLabel: v.screenLabel,
          deviceType: v.deviceType,
          browserLabel: v.browserLabel,
          ipAddress: v.ipAddress,
          country: v.country,
          countryCode: v.countryCode,
          pagesViewed: v.pagesViewed,
          connectedAtLabel: v.connectedAtLabel,
          lastSeenAgoSec: Math.max(0, Math.round((now - v.lastSeenAt) / 1000)),
        }));

      const totalUniqueVisitors = store.uniqueVisitorHashes.length;
      const conversionRatePct =
        totalUniqueVisitors > 0
          ? Number(Math.min(100, (totalOrders / totalUniqueVisitors) * 100).toFixed(1))
          : 0;

      res.json({
        summary: {
          activeVisitorsNow: activeVisitors.length,
          todayPageviews: todayBucket?.pageviews || 0,
          todayUniqueVisitors: todayBucket?.uniqueHashes?.length || 0,
          totalPageviews: store.totalPageviews,
          totalUniqueVisitors,
          productViewsTotal: store.productViewsTotal,
          cartAddsTotal: store.cartAddsTotal,
          totalOrders,
          totalRevenue,
          conversionRatePct,
          lunasCount,
          bookingCount,
        },
        activeVisitors,
        dailySeries,
        topScreens,
        topProducts,
        deviceBreakdown: store.deviceBreakdown,
        recentVisits: store.recentVisits,
        activityLogs: activityLogs.slice(0, 200),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memuat data analitik.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/activity-log', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    const body = req.body as {
      category?: ServerActivityLogCategory;
      action?: string;
      detail?: string;
      target?: string;
    };
    const allowedCats = new Set<ServerActivityLogCategory>(['admin', 'order', 'catalog', 'visitor', 'team']);
    const category: ServerActivityLogCategory = allowedCats.has(body?.category as ServerActivityLogCategory)
      ? (body.category as ServerActivityLogCategory)
      : 'admin';
    const action = sanitizeLogText(body?.action, 100);
    const detail = sanitizeLogText(body?.detail, 260);
    if (!action) {
      res.status(400).json({ error: 'Aksi log wajib diisi.' });
      return;
    }
    const adminLogGeo = await resolveClientGeo(req);
    await appendActivityLogs([
      {
        category,
        actor: adminSession.displayName,
        actorRole: adminSession.role,
        action,
        detail: detail || action,
        target: body?.target ? sanitizeLogText(body.target, 80) : undefined,
        ipAddress: adminLogGeo.ipAddress,
        country: adminLogGeo.country,
        countryCode: adminLogGeo.countryCode,
      },
    ]);
    res.json({ ok: true });
  });

  app.delete('/api/admin/analytics/logs', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (adminSession.accountType !== 'owner' && !adminSession.allowedTabs.includes('analytics')) {
      res.status(403).json({ error: 'Job desk Anda tidak memiliki akses ke Analitik & Log.' });
      return;
    }
    const target = req.query.target === 'visitors' ? 'visitors' : 'logs';
    try {
      if (target === 'visitors') {
        const emptyStore: ServerVisitorAnalyticsStore = {
          totalPageviews: 0,
          uniqueVisitorHashes: [],
          productViewsTotal: 0,
          cartAddsTotal: 0,
          dailyStats: {},
          screenCounts: {},
          productStats: {},
          deviceBreakdown: { mobile: 0, tablet: 0, desktop: 0 },
          recentVisits: [],
        };
        await upsertStoreSnapshot('visitor_analytics', emptyStore as unknown as Record<string, unknown>);
        await appendActivityLogs([
          {
            category: 'admin',
            actor: adminSession.displayName,
            actorRole: adminSession.role,
            action: 'Reset Statistik Pengunjung',
            detail: 'Seluruh counter trafik & riwayat kunjungan publik dibersihkan.',
          },
        ]);
      } else {
        await upsertStoreSnapshot('admin_activity_logs', { items: [] });
        await appendActivityLogs([
          {
            category: 'admin',
            actor: adminSession.displayName,
            actorRole: adminSession.role,
            action: 'Membersihkan Log Aktivitas',
            detail: 'Riwayat log aktivitas sebelumnya dikosongkan oleh admin.',
          },
        ]);
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membersihkan data analitik.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/change-password', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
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
      if (adminSession.accountType === 'staff') {
        const staffList = await listStaffAccounts();
        const target = staffList.find(
          (acc) =>
            acc.id === adminSession.staffId ||
            acc.email.trim().toLowerCase() === adminSession.email.trim().toLowerCase()
        );
        if (!target) {
          res.status(404).json({ error: 'Akun tugas tidak ditemukan.' });
          return;
        }
        const matchesStaffCurrent = verifyScryptPassword(
          currentPassword,
          target.scryptSalt,
          target.scryptHash
        );
        if (!matchesStaffCurrent) {
          res.status(403).json({ error: 'Kata sandi saat ini tidak sesuai.' });
          return;
        }
        const { salt, hash } = hashScryptPassword(newPassword);
        const nextList = staffList.map((s) =>
          s.id === target.id
            ? {
                ...s,
                scryptSalt: salt,
                scryptHash: hash,
                tokenVersion: (s.tokenVersion ?? 0) + 1,
                updatedAt: new Date().toISOString(),
              }
            : s
        );
        await upsertStoreSnapshot('admin_staff_accounts', { accounts: nextList });
        const staffPwdGeo = await resolveClientGeo(req);
        await appendActivityLogs([
          {
            category: 'team',
            actor: target.displayName,
            actorRole: target.jobDeskTitle,
            action: 'Perubahan Password Akun',
            detail: `Kata sandi akun tim (${target.email}) diperbarui; sesi lama diakhiri.`,
            ipAddress: staffPwdGeo.ipAddress,
            country: staffPwdGeo.country,
            countryCode: staffPwdGeo.countryCode,
          },
        ]);
        const refreshedStaffVersion = (target.tokenVersion ?? 0) + 1;
        const refreshedStaffSession: AdminSessionContext = {
          accountType: 'staff',
          staffId: target.id,
          email: target.email,
          displayName: target.displayName,
          role: target.jobDeskTitle,
          jobDeskKey: target.jobDeskKey,
          jobDeskSummary: target.jobDeskSummary,
          allowedTabs: sanitizeAllowedStaffTabs(target.allowedTabs),
          assignedBranchId: target.assignedBranchId || undefined,
          tokenVersion: refreshedStaffVersion,
        };
        const refreshedStaffToken = signAdminSessionToken(refreshedStaffSession);
        setAdminSessionCookie(res, refreshedStaffToken);
        res.json({
          ok: true,
          requireRelogin: false,
          token: refreshedStaffToken,
          session: refreshedStaffSession,
        });
        return;
      }

      const record = await getOrSeedAdminAuthRecord();
      const matchesCurrent = verifyOwnerPasswordMatches(currentPassword, record);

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
        passwordOverridden: true,
        tokenVersion: (record.tokenVersion ?? 0) + 1,
      };
      await upsertStoreSnapshot('admin_auth', updated as unknown as Record<string, unknown>);
      cachedOwnerAuthRecord = { record: updated, expiresAt: Date.now() + OWNER_AUTH_CACHE_TTL_MS };
      const ownerPwdGeo = await resolveClientGeo(req);
      await appendActivityLogs([
        {
          category: 'admin',
          actor: record.displayName,
          actorRole: record.role || 'Owner',
          action: 'Perubahan Password Admin',
          detail: 'Kata sandi admin berhasil diperbarui; sesi lama di perangkat lain diakhiri otomatis.',
          ipAddress: ownerPwdGeo.ipAddress,
          country: ownerPwdGeo.country,
          countryCode: ownerPwdGeo.countryCode,
        },
      ]);
      const refreshedOwnerSession: AdminSessionContext = {
        accountType: 'owner',
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        jobDeskKey: 'owner',
        jobDeskSummary: 'Akses penuh seluruh modul manajemen butik & tim.',
        allowedTabs: ALL_OWNER_TABS,
        tokenVersion: updated.tokenVersion ?? 0,
      };
      const refreshedOwnerToken = signAdminSessionToken(refreshedOwnerSession);
      setAdminSessionCookie(res, refreshedOwnerToken);
      res.json({
        ok: true,
        requireRelogin: false,
        token: refreshedOwnerToken,
        session: refreshedOwnerSession,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memperbarui kata sandi admin.';
      res.status(500).json({ error: msg });
    }
  });

  // SSRF-safe Stream Relay / CORS Proxy for Free TV Live (.m3u / .m3u8 / media streams)
  const isPrivateOrReservedIpv4 = (ip: string): boolean => {
    const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  };

  const isDisallowedIp = (rawIp: string): boolean => {
    const ip = rawIp.trim().toLowerCase();
    if (!ip) return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
      const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hexMatch) {
        const hi = Number.parseInt(hexMatch[1], 16);
        const lo = Number.parseInt(hexMatch[2], 16);
        const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIpv4(v4);
      }
      return true;
    }
    if (net.isIPv4(ip)) return isPrivateOrReservedIpv4(ip);
    if (net.isIPv6(ip)) {
      if (ip === '::' || ip === '::1' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
        return true;
      }
      if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
      if (/^fe[89ab]/.test(ip)) return true;
      if (ip.startsWith('ff')) return true;
      return false;
    }
    return true;
  };

  const resolveSafePublicStreamUrl = async (rawUrl: string): Promise<URL> => {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 2048) {
      throw new Error('URL stream tidak valid.');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Format URL stream tidak valid.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Hanya URL http:// atau https:// yang diizinkan.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Kredensial di dalam URL tidak diizinkan.');
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localdomain')
    ) {
      throw new Error('Host jaringan lokal tidak diizinkan.');
    }
    if (net.isIP(host)) {
      if (isDisallowedIp(host)) {
        throw new Error('Alamat IP privat atau lokal tidak diizinkan.');
      }
      return parsed;
    }
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('Domain stream tidak dapat ditemukan.');
    }
    for (const rec of records) {
      if (isDisallowedIp(rec.address)) {
        throw new Error('Tujuan stream mengarah ke alamat privat yang diblokir.');
      }
    }
    return parsed;
  };

  const toProxiedStreamPath = (absUrl: string): string =>
    `/api/stream-proxy?url=${encodeURIComponent(absUrl)}`;

  const rewriteHlsManifest = (manifestText: string, baseUrl: string): string => {
    const resolveToProxy = (ref: string): string => {
      const cleaned = ref.trim();
      if (!cleaned) return ref;
      try {
        const abs = new URL(cleaned, baseUrl);
        if (abs.protocol === 'http:' || abs.protocol === 'https:') {
          return toProxiedStreamPath(abs.toString());
        }
      } catch {
        // leave unparseable URI untouched
      }
      return ref;
    };

    return manifestText
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/gi, (_full, uriVal: string) => {
            return `URI="${resolveToProxy(uriVal)}"`;
          });
        }
        return resolveToProxy(trimmed);
      })
      .join('\n');
  };

  app.get('/api/stream-proxy', async (req: Request, res: Response) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';
    const wantRawPlaylist = req.query.raw === '1';

    try {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      const catalog = (await getStoreSnapshot('public_catalog')) || {};
      const movieApiSettings =
        catalog.movieApiSettings && typeof catalog.movieApiSettings === 'object'
          ? (catalog.movieApiSettings as { enableStreamRelay?: boolean })
          : undefined;
      const relayEnabled = Boolean(movieApiSettings?.enableStreamRelay);

      if (!relayEnabled && !adminSession) {
        res.status(403).json({
          error: 'Server Stream Relay sedang dinonaktifkan oleh Admin.',
        });
        return;
      }

      if (wantRawPlaylist && !adminSession) {
        res.status(403).json({ error: 'Akses raw playlist khusus Admin.' });
        return;
      }

      let currentUrl = await resolveSafePublicStreamUrl(rawTarget);
      let upstream: globalThis.Response | null = null;
      const rangeHeader =
        typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/i.test(req.headers.range.trim())
          ? req.headers.range.trim()
          : undefined;

      for (let hop = 0; hop < 4; hop += 1) {
        const reqHeaders: Record<string, string> = {
          'User-Agent': 'BunawanAtelierMediaRelay/1.0',
          Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, video/*, audio/*, */*',
        };
        if (rangeHeader) {
          reqHeaders.Range = rangeHeader;
        }

        const resp = await fetch(currentUrl.toString(), {
          method: 'GET',
          headers: reqHeaders,
          redirect: 'manual',
          signal: AbortSignal.timeout(12000),
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          await resp.body?.cancel().catch(() => {});
          if (!location) {
            throw new Error('Redirect stream tidak memiliki tujuan.');
          }
          const nextResolved = new URL(location, currentUrl);
          currentUrl = await resolveSafePublicStreamUrl(nextResolved.toString());
          continue;
        }

        upstream = resp;
        break;
      }

      if (!upstream) {
        res.status(502).json({ error: 'Terlalu banyak pengalihan pada sumber stream.' });
        return;
      }

      if (!upstream.ok && upstream.status !== 206) {
        await upstream.body?.cancel().catch(() => {});
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Sumber stream mengembalikan status ${upstream.status}.`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const pathnameLower = currentUrl.pathname.toLowerCase();
      const looksLikePlaylist =
        pathnameLower.endsWith('.m3u8') ||
        pathnameLower.endsWith('.m3u') ||
        contentType.includes('mpegurl') ||
        contentType.includes('m3u');

      const looksLikeHtmlPage = contentType.includes('text/html') || contentType.includes('xhtml');
      if (looksLikeHtmlPage && !looksLikePlaylist) {
        await upstream.body?.cancel().catch(() => {});
        res.status(415).json({ error: 'Tipe konten HTML tidak didukung oleh Stream Relay.' });
        return;
      }

      const isAllowedMediaType =
        looksLikePlaylist ||
        !contentType ||
        contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        contentType.includes('application/octet-stream') ||
        contentType.includes('application/mp4') ||
        contentType.includes('application/vnd.') ||
        contentType.startsWith('text/plain');

      if (!isAllowedMediaType) {
        await upstream.body?.cancel().catch(() => {});
        res.status(415).json({ error: 'Format media sumber tidak diizinkan oleh Stream Relay.' });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (looksLikePlaylist) {
        const text = await upstream.text();
        if (text.length > 3 * 1024 * 1024) {
          res.status(413).json({ error: 'Ukuran playlist melebihi batas 3 MB.' });
          return;
        }
        const outText =
          wantRawPlaylist && adminSession
            ? text
            : rewriteHlsManifest(text, currentUrl.toString());
        res.status(200);
        res.setHeader(
          'Content-Type',
          pathnameLower.endsWith('.m3u')
            ? 'audio/x-mpegurl; charset=utf-8'
            : 'application/vnd.apple.mpegurl; charset=utf-8'
        );
        res.send(outText);
        return;
      }

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      const passthroughHeaders = ['content-range', 'accept-ranges', 'content-length'] as const;
      for (const h of passthroughHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      let streamedBytes = 0;
      const maxStreamBytes = 25 * 1024 * 1024;
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        if (res.destroyed || res.writableEnded) {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          streamedBytes += value.byteLength;
          if (streamedBytes > maxStreamBytes) {
            await reader.cancel().catch(() => {});
            break;
          }
          res.write(Buffer.from(value));
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal meneruskan stream.';
      if (!res.headersSent) {
        res.status(400).json({ error: msg });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // TikTok Live account auto-resolver & dedicated HLS/video relay
  interface TikTokLiveProbeResult {
    handle: string;
    uniqueId: string;
    liveUrl: string;
    status: 'live' | 'offline' | 'blocked' | 'not_found' | 'error';
    isLive: boolean;
    roomId: string | null;
    title: string | null;
    nickname: string | null;
    avatarUrl: string | null;
    coverUrl: string | null;
    viewerCount: number | null;
    hlsPullUrl: string | null;
    flvPullUrl: string | null;
    message: string;
    checkedAt: string;
  }

  const tiktokLiveProbeCache = new Map<
    string,
    { expiresAt: number; payload: TikTokLiveProbeResult }
  >();

  const normalizeTikTokUniqueId = (rawInput: string): string => {
    const trimmed = rawInput.trim();
    if (!trimmed) return 'bunawanatelier';
    const urlMatch = trimmed.match(/tiktok\.com\/@([a-zA-Z0-9._-]+)/i);
    if (urlMatch?.[1]) return urlMatch[1];
    const clean = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-].*$/, '').trim();
    return clean || 'bunawanatelier';
  };

  const extractPullStreamsFromData = (
    container: Record<string, unknown> | null | undefined
  ): { hlsPullUrl: string | null; flvPullUrl: string | null } => {
    if (!container || typeof container !== 'object') {
      return { hlsPullUrl: null, flvPullUrl: null };
    }
    let hlsPullUrl: string | null = null;
    let flvPullUrl: string | null = null;

    const tryPickSafe = (candidate: unknown): string | null => {
      if (typeof candidate !== 'string') return null;
      const trimmed = candidate.trim();
      return /^https?:\/\//i.test(trimmed) ? trimmed : null;
    };

    const streamUrlObj =
      (container.stream_url as Record<string, unknown> | undefined) ||
      (container.streamUrl as Record<string, unknown> | undefined);
    if (streamUrlObj && typeof streamUrlObj === 'object') {
      hlsPullUrl = tryPickSafe(streamUrlObj.hls_pull_url) || tryPickSafe(streamUrlObj.hlsPullUrl);
      flvPullUrl = tryPickSafe(streamUrlObj.flv_pull_url) || tryPickSafe(streamUrlObj.flvPullUrl);

      const flvMap = streamUrlObj.flv_pull_url_map as Record<string, unknown> | undefined;
      if (!flvPullUrl && flvMap && typeof flvMap === 'object') {
        for (const q of ['FULL_HD1', 'HD1', 'SD2', 'SD1', 'ORIGION']) {
          const hit = tryPickSafe(flvMap[q]);
          if (hit) {
            flvPullUrl = hit;
            break;
          }
        }
      }
    }

    const streamDataObj =
      (container.streamData as Record<string, unknown> | undefined) ||
      (container.live_core_sdk_data as Record<string, unknown> | undefined) ||
      ((streamUrlObj?.live_core_sdk_data as Record<string, unknown> | undefined) ?? undefined);
    const pullDataObj = streamDataObj?.pull_data as Record<string, unknown> | undefined;
    const rawPullJson = pullDataObj?.stream_data;

    if (typeof rawPullJson === 'string' && rawPullJson.trim().startsWith('{')) {
      try {
        const parsedPull = JSON.parse(rawPullJson) as {
          data?: Record<string, { main?: { hls?: string; flv?: string } }>;
        };
        const qualities = ['origin', 'uhd', 'hd', 'sd', 'ld'];
        const keys = parsedPull?.data ? Object.keys(parsedPull.data) : [];
        for (const q of [...qualities, ...keys]) {
          const entry = parsedPull?.data?.[q]?.main;
          if (!entry) continue;
          if (!hlsPullUrl) hlsPullUrl = tryPickSafe(entry.hls);
          if (!flvPullUrl) flvPullUrl = tryPickSafe(entry.flv);
        }
      } catch {
        // ignore malformed stream_data json
      }
    }

    return { hlsPullUrl, flvPullUrl };
  };

  const resolveTikTokLiveRoom = async (
    rawHandleOrUrl: string,
    bypassCache = false
  ): Promise<TikTokLiveProbeResult> => {
    const uniqueId = normalizeTikTokUniqueId(rawHandleOrUrl);
    const handle = `@${uniqueId}`;
    const liveUrl = `https://www.tiktok.com/${handle}/live`;

    if (!bypassCache) {
      const cached = tiktokLiveProbeCache.get(uniqueId.toLowerCase());
      if (cached && cached.expiresAt > Date.now()) {
        return cached.payload;
      }
    }

    const baseHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json, text/html, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      Referer: 'https://www.tiktok.com/',
    };

    let roomId: string | null = null;
    let isLive = false;
    let title: string | null = null;
    let nickname: string | null = null;
    let avatarUrl: string | null = null;
    let coverUrl: string | null = null;
    let viewerCount: number | null = null;
    let hlsPullUrl: string | null = null;
    let flvPullUrl: string | null = null;
    let blockedByAntiBot = false;
    let userNotFound = false;

    // 1. Try TikTok Web Live Room JSON endpoint
    try {
      const apiResp = await fetch(
        `https://www.tiktok.com/api-live/user/room/?uniqueId=${encodeURIComponent(
          uniqueId
        )}&sourceType=54&aid=1988`,
        {
          headers: baseHeaders,
          signal: AbortSignal.timeout(8000),
        }
      );
      if (apiResp.ok) {
        const rawText = await apiResp.text();
        if (rawText.trim().startsWith('{')) {
          const json = JSON.parse(rawText) as {
            statusCode?: number;
            data?: {
              user?: Record<string, unknown>;
              liveRoom?: Record<string, unknown>;
            };
          };
          const userObj = json?.data?.user;
          const lr = json?.data?.liveRoom;
          if (userObj && typeof userObj === 'object') {
            nickname =
              typeof userObj.nickname === 'string' ? userObj.nickname : nickname;
            avatarUrl =
              (typeof userObj.avatarLarger === 'string' && userObj.avatarLarger) ||
              (typeof userObj.avatarMedium === 'string' && userObj.avatarMedium) ||
              avatarUrl;
            const userRoomId =
              typeof userObj.roomId === 'string'
                ? userObj.roomId
                : typeof userObj.roomId === 'number'
                  ? String(userObj.roomId)
                  : null;
            if (userRoomId && userRoomId !== '0') {
              roomId = userRoomId;
            }
          }
          if (lr && typeof lr === 'object') {
            const lrStatus = Number(lr.status);
            if (lrStatus === 2) isLive = true;
            if (typeof lr.title === 'string' && lr.title.trim()) {
              title = lr.title.trim();
            }
            if (typeof lr.coverUrl === 'string' && lr.coverUrl.trim()) {
              coverUrl = lr.coverUrl.trim();
            }
            const statsObj = lr.liveRoomStats as Record<string, unknown> | undefined;
            if (statsObj && typeof statsObj.userCount === 'number') {
              viewerCount = statsObj.userCount;
            }
            const extracted = extractPullStreamsFromData(lr);
            hlsPullUrl = extracted.hlsPullUrl || hlsPullUrl;
            flvPullUrl = extracted.flvPullUrl || flvPullUrl;
          }
          if (json?.statusCode === 10221 || (!userObj && !lr)) {
            userNotFound = true;
          }
        } else {
          blockedByAntiBot = true;
        }
      } else if (apiResp.status === 403 || apiResp.status === 429) {
        blockedByAntiBot = true;
      }
    } catch {
      // continue to HTML fallback
    }

    // 2. Fallback: Fetch @uniqueId/live HTML page and inspect embedded JSON state
    if (!hlsPullUrl || (!nickname && !userNotFound)) {
      try {
        const htmlResp = await fetch(liveUrl, {
          headers: {
            ...baseHeaders,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          signal: AbortSignal.timeout(9000),
        });
        if (htmlResp.ok) {
          const html = await htmlResp.text();
          if (
            /captcha-verify|verifycenter|waf/i.test(html) &&
            !html.includes('liveRoomUserInfo')
          ) {
            blockedByAntiBot = true;
          }
          const scriptMatches = [
            html.match(/<script[^>]*id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/i),
            html.match(
              /<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
            ),
          ];
          for (const m of scriptMatches) {
            if (!m?.[1]) continue;
            try {
              const parsed = JSON.parse(m[1]) as Record<string, unknown>;
              const defaultScope = parsed.__DEFAULT_SCOPE__ as
                | Record<string, unknown>
                | undefined;
              const liveRoomScope =
                (parsed.LiveRoom as Record<string, unknown> | undefined) ||
                (defaultScope?.['webapp.live-room'] as Record<string, unknown> | undefined) ||
                (defaultScope?.['webapp.user-detail'] as Record<string, unknown> | undefined);
              const lrInfo =
                (liveRoomScope?.liveRoomUserInfo as Record<string, unknown> | undefined) ||
                liveRoomScope;
              if (lrInfo && typeof lrInfo === 'object') {
                const userObj = lrInfo.user as Record<string, unknown> | undefined;
                const lr = lrInfo.liveRoom as Record<string, unknown> | undefined;
                if (userObj) {
                  nickname =
                    (typeof userObj.nickname === 'string' && userObj.nickname) || nickname;
                  avatarUrl =
                    (typeof userObj.avatarLarger === 'string' && userObj.avatarLarger) ||
                    (typeof userObj.avatarThumb === 'string' && userObj.avatarThumb) ||
                    avatarUrl;
                  if (
                    typeof userObj.roomId === 'string' &&
                    userObj.roomId &&
                    userObj.roomId !== '0'
                  ) {
                    roomId = userObj.roomId;
                  }
                }
                if (lr) {
                  if (Number(lr.status) === 2) isLive = true;
                  title = (typeof lr.title === 'string' && lr.title.trim()) || title;
                  coverUrl = (typeof lr.coverUrl === 'string' && lr.coverUrl.trim()) || coverUrl;
                  const statsObj = lr.liveRoomStats as Record<string, unknown> | undefined;
                  if (statsObj && typeof statsObj.userCount === 'number') {
                    viewerCount = statsObj.userCount;
                  }
                  const extracted = extractPullStreamsFromData(lr);
                  hlsPullUrl = extracted.hlsPullUrl || hlsPullUrl;
                  flvPullUrl = extracted.flvPullUrl || flvPullUrl;
                }
              }
            } catch {
              // ignore non-json script match
            }
          }
        } else if (htmlResp.status === 404) {
          userNotFound = true;
        }
      } catch {
        // ignore html timeout
      }
    }

    // 3. Fallback: Webcast room info endpoint if roomId exists but hlsPullUrl is missing
    if (roomId && (!hlsPullUrl || !isLive)) {
      try {
        const roomResp = await fetch(
          `https://webcast.tiktok.com/webcast/room/info/?aid=1988&room_id=${encodeURIComponent(
            roomId
          )}`,
          {
            headers: baseHeaders,
            signal: AbortSignal.timeout(7000),
          }
        );
        if (roomResp.ok) {
          const roomJson = (await roomResp.json()) as {
            data?: Record<string, unknown>;
          };
          const d = roomJson?.data;
          if (d && typeof d === 'object') {
            if (Number(d.status) === 2) isLive = true;
            if (typeof d.title === 'string' && d.title.trim()) {
              title = d.title.trim();
            }
            if (typeof d.user_count === 'number') {
              viewerCount = d.user_count;
            }
            const extracted = extractPullStreamsFromData(d);
            hlsPullUrl = extracted.hlsPullUrl || hlsPullUrl;
            flvPullUrl = extracted.flvPullUrl || flvPullUrl;
          }
        }
      } catch {
        // ignore webcast error
      }
    }

    const status: TikTokLiveProbeResult['status'] =
      isLive || hlsPullUrl
        ? 'live'
        : blockedByAntiBot
          ? 'blocked'
          : userNotFound && !nickname
            ? 'not_found'
            : 'offline';

    const message =
      status === 'live'
        ? hlsPullUrl
          ? `Akun ${handle} sedang LIVE di TikTok dan stream siap diputar di Bunawan Atelier.`
          : `Akun ${handle} terdeteksi sedang LIVE di TikTok, namun stream video tidak terekspos langsung dari server.`
        : status === 'blocked'
          ? `TikTok membatasi deteksi otomatis dari server untuk ${handle}. Isi kolom Link Stream / Simulcast (.m3u8, YouTube Live, atau Video TikTok) untuk menyiarkan langsung di halaman.`
          : status === 'not_found'
            ? `Akun TikTok ${handle} tidak ditemukan atau sedang dibatasi. Pastikan penulisan username TikTok sudah benar.`
            : `Akun ${handle} terhubung namun saat ini belum memulai Live di TikTok.`;

    const payload: TikTokLiveProbeResult = {
      handle,
      uniqueId,
      liveUrl,
      status,
      isLive: Boolean(isLive || hlsPullUrl),
      roomId,
      title,
      nickname,
      avatarUrl,
      coverUrl,
      viewerCount,
      hlsPullUrl,
      flvPullUrl,
      message,
      checkedAt: new Date().toISOString(),
    };

    if (tiktokLiveProbeCache.size > 50) {
      const oldestKey = tiktokLiveProbeCache.keys().next().value;
      if (oldestKey) tiktokLiveProbeCache.delete(oldestKey);
    }
    tiktokLiveProbeCache.set(uniqueId.toLowerCase(), {
      expiresAt: Date.now() + 12000,
      payload,
    });

    return payload;
  };

  app.get('/api/tiktok/live-status', async (req: Request, res: Response) => {
    const rawHandle =
      typeof req.query.handle === 'string' && req.query.handle.trim()
        ? req.query.handle
        : typeof req.query.url === 'string' && req.query.url.trim()
          ? req.query.url
          : '';
    const bypassCache = req.query.refresh === '1';

    try {
      let targetHandle = rawHandle;
      if (!targetHandle) {
        const catalog = (await getStoreSnapshot('public_catalog')) || {};
        const ttSettings = catalog.tiktokLiveSettings as { channelHandle?: string; liveUrl?: string } | undefined;
        targetHandle = ttSettings?.channelHandle || ttSettings?.liveUrl || '@bunawanatelier';
      }
      const result = await resolveTikTokLiveRoom(targetHandle, bypassCache);
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memeriksa status Live TikTok.';
      res.status(500).json({
        handle: '@bunawanatelier',
        uniqueId: 'bunawanatelier',
        liveUrl: 'https://www.tiktok.com/@bunawanatelier/live',
        status: 'error',
        isLive: false,
        roomId: null,
        title: null,
        nickname: null,
        avatarUrl: null,
        coverUrl: null,
        viewerCount: null,
        hlsPullUrl: null,
        flvPullUrl: null,
        message: msg,
        checkedAt: new Date().toISOString(),
      });
    }
  });

  const toTikTokProxiedPath = (absUrl: string): string =>
    `/api/tiktok/stream-proxy?url=${encodeURIComponent(absUrl)}`;

  const rewriteTikTokHlsManifest = (manifestText: string, baseUrl: string): string => {
    const resolveToProxy = (ref: string): string => {
      const cleaned = ref.trim();
      if (!cleaned) return ref;
      try {
        const abs = new URL(cleaned, baseUrl);
        if (abs.protocol === 'http:' || abs.protocol === 'https:') {
          return toTikTokProxiedPath(abs.toString());
        }
      } catch {
        // leave unparseable URI untouched
      }
      return ref;
    };

    return manifestText
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/gi, (_full, uriVal: string) => {
            return `URI="${resolveToProxy(uriVal)}"`;
          });
        }
        return resolveToProxy(trimmed);
      })
      .join('\n');
  };

  const isAllowedTikTokOrConfiguredHost = async (
    targetUrl: URL,
    isAdmin: boolean
  ): Promise<boolean> => {
    if (isAdmin) return true;
    const host = targetUrl.hostname.toLowerCase();
    const cdnSuffixes = [
      'tiktokcdn.com',
      'tiktokcdn-us.com',
      'tiktokcdn-eu.com',
      'tiktokv.com',
      'tiktok.com',
      'ibyteimg.com',
      'byteoversea.com',
      'musical.ly',
    ];
    if (cdnSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) {
      return true;
    }
    const catalog = (await getStoreSnapshot('public_catalog')) || {};
    const ttSettings = catalog.tiktokLiveSettings as
      | { streamUrl?: string; embedUrl?: string }
      | undefined;
    for (const configured of [ttSettings?.streamUrl, ttSettings?.embedUrl]) {
      if (!configured) continue;
      try {
        const cfgHost = new URL(configured).hostname.toLowerCase();
        if (cfgHost === host) return true;
      } catch {
        // ignore invalid configured URL
      }
    }
    return false;
  };

  app.get('/api/tiktok/stream-proxy', async (req: Request, res: Response) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';
    try {
      const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
      let currentUrl = await resolveSafePublicStreamUrl(rawTarget);
      const allowed = await isAllowedTikTokOrConfiguredHost(currentUrl, Boolean(adminSession));
      if (!allowed) {
        res.status(403).json({
          error: 'Host stream tidak terdaftar pada konfigurasi Live Streaming Bunawan Atelier.',
        });
        return;
      }

      let upstream: globalThis.Response | null = null;
      const rangeHeader =
        typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/i.test(req.headers.range.trim())
          ? req.headers.range.trim()
          : undefined;

      for (let hop = 0; hop < 4; hop += 1) {
        const reqHeaders: Record<string, string> = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
          Origin: 'https://www.tiktok.com',
          Accept: 'application/vnd.apple.mpegurl, application/x-mpegurl, video/*, audio/*, */*',
        };
        if (rangeHeader) {
          reqHeaders.Range = rangeHeader;
        }

        const resp = await fetch(currentUrl.toString(), {
          method: 'GET',
          headers: reqHeaders,
          redirect: 'manual',
          signal: AbortSignal.timeout(12000),
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          await resp.body?.cancel().catch(() => {});
          if (!location) {
            throw new Error('Redirect stream TikTok tidak memiliki tujuan.');
          }
          const nextResolved = new URL(location, currentUrl);
          currentUrl = await resolveSafePublicStreamUrl(nextResolved.toString());
          continue;
        }

        upstream = resp;
        break;
      }

      if (!upstream) {
        res.status(502).json({ error: 'Terlalu banyak pengalihan pada sumber live TikTok.' });
        return;
      }

      if (!upstream.ok && upstream.status !== 206) {
        await upstream.body?.cancel().catch(() => {});
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Sumber live mengembalikan status ${upstream.status}.`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const pathnameLower = currentUrl.pathname.toLowerCase();
      const looksLikePlaylist =
        pathnameLower.endsWith('.m3u8') ||
        pathnameLower.endsWith('.m3u') ||
        contentType.includes('mpegurl') ||
        contentType.includes('m3u');

      const looksLikeHtmlPage = contentType.includes('text/html') || contentType.includes('xhtml');
      if (looksLikeHtmlPage && !looksLikePlaylist) {
        await upstream.body?.cancel().catch(() => {});
        res.status(415).json({ error: 'Tipe konten HTML tidak dapat diputar sebagai stream video.' });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (looksLikePlaylist) {
        const text = await upstream.text();
        if (text.length > 3 * 1024 * 1024) {
          res.status(413).json({ error: 'Ukuran playlist live melebihi batas 3 MB.' });
          return;
        }
        const outText = rewriteTikTokHlsManifest(text, currentUrl.toString());
        res.status(200);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.send(outText);
        return;
      }

      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      const passthroughHeaders = ['content-range', 'accept-ranges', 'content-length'] as const;
      for (const h of passthroughHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      let streamedBytes = 0;
      const maxStreamBytes = 25 * 1024 * 1024;
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        if (res.destroyed || res.writableEnded) {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          streamedBytes += value.byteLength;
          if (streamedBytes > maxStreamBytes) {
            await reader.cancel().catch(() => {});
            break;
          }
          res.write(Buffer.from(value));
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal meneruskan live stream TikTok.';
      if (!res.headersSent) {
        res.status(400).json({ error: msg });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // =========================================================================
  // MITRA & VENDOR PENYEDIA (AUTH, PENDAFTARAN, PRODUK & KASIR MITRA)
  // =========================================================================
  type MitraAccountStatusServer = 'pending' | 'approved' | 'rejected';

  interface ServerMitraAccount {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    personalAddress: string;
    businessName: string;
    businessCategory: string;
    businessAddress: string;
    businessCity: string;
    businessDescription: string;
    logoUrl?: string;
    receiptFooterNote?: string;
    bankInfo?: string;
    username: string;
    status: MitraAccountStatusServer;
    active: boolean;
    adminNote?: string;
    scryptSalt: string;
    scryptHash: string;
    tokenVersion: number;
    createdAt: string;
    updatedAt: string;
    approvedAt?: string;
    approvedBy?: string;
  }

  interface ServerMitraProduct {
    id: string;
    mitraId: string;
    mitraName: string;
    sku: string;
    name: string;
    category: string;
    costPrice: number;
    sellPrice: number;
    marginAmount: number;
    marginPercent: number;
    stock: number;
    unit: string;
    description: string;
    imageUrl?: string;
    active: boolean;
    createdAt: string;
    updatedAt: string;
  }

  interface ServerMitraOrderItem {
    productId: string;
    name: string;
    sku: string;
    qty: number;
    costPrice: number;
    sellPrice: number;
    lineTotal: number;
  }

  type MitraRoleServer = 'owner' | 'cashier';

  interface ServerMitraCashierAccount {
    id: string;
    mitraId: string;
    mitraName: string;
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    active: boolean;
    scryptSalt: string;
    scryptHash: string;
    tokenVersion: number;
    createdAt: string;
    updatedAt: string;
  }

  interface ServerMitraOrderRecord {
    id: string;
    mitraId: string;
    mitraName: string;
    cashierId?: string;
    cashierName?: string;
    cashierUsername?: string;
    customerName: string;
    customerPhone?: string;
    items: ServerMitraOrderItem[];
    subtotal: number;
    discountAmount: number;
    ppnEnabled: boolean;
    ppnRate: number;
    ppnAmount: number;
    total: number;
    paymentMethod: 'Tunai' | 'Non Tunai';
    cashReceived: number;
    changeAmount: number;
    notes?: string;
    createdAt: string;
    timestamp: number;
  }

  interface MitraSessionContext {
    mitraId: string;
    role: MitraRoleServer;
    username: string;
    businessName: string;
    fullName: string;
    tokenVersion: number;
    cashierId?: string;
    cashierName?: string;
    cashierUsername?: string;
  }

  const mitraRateBuckets = new Map<string, { count: number; resetAt: number }>();

  function checkMitraRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    if (mitraRateBuckets.size > 500) {
      for (const [k, v] of mitraRateBuckets.entries()) {
        if (now > v.resetAt) mitraRateBuckets.delete(k);
      }
    }
    const existing = mitraRateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      mitraRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= maxRequests) return false;
    existing.count += 1;
    return true;
  }

  function isSafeMitraImageUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      return trimmed.length <= 2_500_000 ? trimmed : undefined;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed.slice(0, 1000);
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  function computeMitraMargins(costPrice: number, sellPrice: number): {
    marginAmount: number;
    marginPercent: number;
  } {
    const marginAmount = sellPrice - costPrice;
    const marginPercent =
      costPrice > 0
        ? Math.round((marginAmount / costPrice) * 1000) / 10
        : sellPrice > 0
          ? 100
          : 0;
    return { marginAmount, marginPercent };
  }

  function toPublicMitraAccount(acc: ServerMitraAccount) {
    return {
      id: acc.id,
      fullName: acc.fullName,
      email: acc.email,
      phone: acc.phone,
      personalAddress: acc.personalAddress,
      businessName: acc.businessName,
      businessCategory: acc.businessCategory,
      businessAddress: acc.businessAddress,
      businessCity: acc.businessCity,
      businessDescription: acc.businessDescription,
      logoUrl: acc.logoUrl || '',
      receiptFooterNote: acc.receiptFooterNote || '',
      bankInfo: acc.bankInfo || '',
      username: acc.username,
      status: acc.status,
      active: acc.active,
      adminNote: acc.adminNote || '',
      createdAt: acc.createdAt,
      updatedAt: acc.updatedAt,
      approvedAt: acc.approvedAt,
      approvedBy: acc.approvedBy,
    };
  }

  function toPublicMitraCashier(cashier: ServerMitraCashierAccount) {
    return {
      id: cashier.id,
      mitraId: cashier.mitraId,
      mitraName: cashier.mitraName,
      fullName: cashier.fullName,
      username: cashier.username,
      email: cashier.email || '',
      phone: cashier.phone || '',
      active: cashier.active,
      createdAt: cashier.createdAt,
      updatedAt: cashier.updatedAt,
    };
  }

  async function listMitraAccounts(): Promise<ServerMitraAccount[]> {
    const snap = await getStoreSnapshot('admin_mitra_accounts');
    const raw = snap && Array.isArray(snap.accounts) ? snap.accounts : [];
    return raw as ServerMitraAccount[];
  }

  async function saveMitraAccounts(accounts: ServerMitraAccount[]): Promise<void> {
    await upsertStoreSnapshot('admin_mitra_accounts', { accounts: accounts.slice(0, 500) });
  }

  let mitraMapBackfillPromise: Promise<void> | null = null;
  let mitraMapLastBackfillAt = 0;

  function getMitraMapPinId(mitraId: string): string {
    return `custom-pin-mitra-${String(mitraId || '').trim()}`.slice(0, 80);
  }

  function formatMitraFullAddress(acc: Pick<ServerMitraAccount, 'businessAddress' | 'businessCity'>): string {
    const addr = String(acc.businessAddress || '').trim();
    const city = String(acc.businessCity || '').trim();
    if (!addr) return city;
    if (!city) return addr;
    return addr.toLowerCase().includes(city.toLowerCase()) ? addr : `${addr}, ${city}`;
  }

  function buildMitraMapSubtitle(
    acc: Pick<ServerMitraAccount, 'businessAddress' | 'businessCity' | 'businessCategory'>
  ): string {
    const fullAddr = formatMitraFullAddress(acc);
    const cat = String(acc.businessCategory || '').trim();
    const parts = [fullAddr, cat ? `Kategori: ${cat}` : ''].filter(Boolean);
    return parts.join(' · ').slice(0, 240) || 'Mitra Resmi Bunawan Atelier';
  }

  function buildMitraGeocodeQueries(address: string, city: string): string[] {
    const queries: string[] = [];
    const pushUnique = (q: string) => {
      const clean = q.replace(/\s+/g, ' ').trim();
      if (clean.length >= 3 && !queries.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        queries.push(clean);
      }
    };
    const cleanAddr = String(address || '').trim();
    const cleanCity = String(city || '').trim();
    const full =
      cleanAddr && cleanCity && !cleanAddr.toLowerCase().includes(cleanCity.toLowerCase())
        ? `${cleanAddr}, ${cleanCity}`
        : cleanAddr || cleanCity;
    if (full) pushUnique(full);

    // Simplified Indonesian street query (strip RT/RW, No., Blok, Lt., Ruko) for better Nominatim hits
    if (cleanAddr) {
      const stripped = cleanAddr
        .replace(/\b(?:rt|rw|no|blok|lt|lantai|ruko|gedung|suite|unit|km)\.?\s*[a-z0-9/-]+/gi, ' ')
        .replace(/,\s*,+/g, ',')
        .replace(/^[\s,]+|[\s,]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (stripped) {
        pushUnique(
          cleanCity && !stripped.toLowerCase().includes(cleanCity.toLowerCase())
            ? `${stripped}, ${cleanCity}`
            : stripped
        );
      }
      const commaParts = cleanAddr
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (commaParts.length >= 2) {
        const tail = commaParts.slice(-2).join(', ');
        pushUnique(
          cleanCity && !tail.toLowerCase().includes(cleanCity.toLowerCase())
            ? `${tail}, ${cleanCity}`
            : tail
        );
      }
    }
    if (cleanCity) pushUnique(`${cleanCity}, Indonesia`);
    if (cleanCity) pushUnique(cleanCity);
    return queries.slice(0, 4);
  }

  async function resolveMitraCoordinates(
    address: string,
    city: string
  ): Promise<{ lat: number; lng: number } | null> {
    const queries = buildMitraGeocodeQueries(address, city);
    for (const q of queries) {
      try {
        const results = await withTimeout(searchExternalGeocode(q), 4000, 'mitra-geocode');
        const first = Array.isArray(results)
          ? results.find(
              (item) =>
                Number.isFinite(item?.lat) &&
                Number.isFinite(item?.lng) &&
                item.lat >= -90 &&
                item.lat <= 90 &&
                item.lng >= -180 &&
                item.lng <= 180 &&
                !(Math.abs(item.lat) <= 0.0001 && Math.abs(item.lng) <= 0.0001)
            )
          : null;
        if (first) {
          return {
            lat: Number(first.lat.toFixed(6)),
            lng: Number(first.lng.toFixed(6)),
          };
        }
      } catch {
        // try next fallback query
      }
    }
    return null;
  }

  async function removeMitraMapDestination(mitraId: string): Promise<boolean> {
    try {
      const pinId = getMitraMapPinId(mitraId);
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingList = Array.isArray(existingPublic.customMapDestinations)
        ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
        : [];
      const nextList = existingList.filter(
        (d) => String(d?.id || '') !== pinId && String(d?.mitraId || '') !== mitraId
      );
      if (nextList.length === existingList.length) return false;
      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        customMapDestinations: nextList,
      });
      cachedFallbackCatalog = null;
      return true;
    } catch {
      return false;
    }
  }

  async function syncMitraMapDestination(
    account: ServerMitraAccount
  ): Promise<{ synced: boolean; coords?: { lat: number; lng: number } }> {
    const pinId = getMitraMapPinId(account.id);
    const fullAddress = formatMitraFullAddress(account);
    const businessName = String(account.businessName || '').trim().slice(0, 120);

    if (account.status !== 'approved' || !account.active || !businessName || !fullAddress) {
      await removeMitraMapDestination(account.id);
      return { synced: false };
    }

    try {
      const existingPublic = (await getStoreSnapshot('public_catalog')) || {};
      const existingList = Array.isArray(existingPublic.customMapDestinations)
        ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
        : [];
      const existingIdx = existingList.findIndex(
        (d) => String(d?.id || '') === pinId || String(d?.mitraId || '') === account.id
      );
      const existingPin = existingIdx >= 0 ? existingList[existingIdx] : null;
      const existingAddr =
        existingPin && typeof existingPin.address === 'string'
          ? existingPin.address.trim().toLowerCase()
          : '';
      const existingLat = existingPin ? Number(existingPin.lat) : NaN;
      const existingLng = existingPin ? Number(existingPin.lng) : NaN;
      const hasValidExistingCoords =
        Number.isFinite(existingLat) &&
        Number.isFinite(existingLng) &&
        !(Math.abs(existingLat) <= 0.0001 && Math.abs(existingLng) <= 0.0001);

      let coords: { lat: number; lng: number } | null = null;
      if (hasValidExistingCoords && existingAddr === fullAddress.toLowerCase()) {
        coords = { lat: Number(existingLat.toFixed(6)), lng: Number(existingLng.toFixed(6)) };
      } else {
        coords = await resolveMitraCoordinates(account.businessAddress, account.businessCity);
        if (!coords && hasValidExistingCoords) {
          coords = { lat: Number(existingLat.toFixed(6)), lng: Number(existingLng.toFixed(6)) };
        }
      }

      if (!coords) return { synced: false };

      const subtitle = buildMitraMapSubtitle(account);
      const nextPin = {
        ...(existingPin || {}),
        id: pinId,
        name: businessName,
        subtitle,
        lat: coords.lat,
        lng: coords.lng,
        categoryLabel: 'Mitra Bunawan',
        addedBy: 'mitra',
        mitraId: account.id,
        address: fullAddress.slice(0, 240),
        createdAt:
          existingPin && typeof existingPin.createdAt === 'string'
            ? existingPin.createdAt
            : new Date().toISOString(),
      };

      const filtered = existingList.filter(
        (d) => String(d?.id || '') !== pinId && String(d?.mitraId || '') !== account.id
      );
      const nextList = [nextPin, ...filtered].slice(0, 150);

      await upsertStoreSnapshot('public_catalog', {
        ...existingPublic,
        customMapDestinations: nextList,
      });
      cachedFallbackCatalog = null;
      return { synced: true, coords };
    } catch {
      return { synced: false };
    }
  }

  async function backfillApprovedMitraMapPins(): Promise<void> {
    const now = Date.now();
    if (mitraMapBackfillPromise) return mitraMapBackfillPromise;
    if (now - mitraMapLastBackfillAt < 10 * 60 * 1000) return;
    mitraMapLastBackfillAt = now;
    mitraMapBackfillPromise = (async () => {
      try {
        const [accounts, existingPublic] = await Promise.all([
          listMitraAccounts(),
          getStoreSnapshot('public_catalog'),
        ]);
        const approved = accounts.filter(
          (a) =>
            a &&
            a.status === 'approved' &&
            a.active &&
            String(a.businessName || '').trim() &&
            formatMitraFullAddress(a)
        );
        if (approved.length === 0) return;
        const existingList =
          existingPublic && Array.isArray(existingPublic.customMapDestinations)
            ? (existingPublic.customMapDestinations as Array<Record<string, unknown>>)
            : [];
        const existingIds = new Set(existingList.map((d) => String(d?.id || '')));
        const existingMitraIds = new Set(
          existingList.map((d) => String(d?.mitraId || '')).filter(Boolean)
        );
        const missing = approved.filter(
          (a) => !existingIds.has(getMitraMapPinId(a.id)) && !existingMitraIds.has(a.id)
        );
        for (const acc of missing.slice(0, 8)) {
          await syncMitraMapDestination(acc);
        }
      } catch {
        // swallow background backfill errors
      } finally {
        mitraMapBackfillPromise = null;
      }
    })();
    return mitraMapBackfillPromise;
  }

  async function listMitraCashiers(): Promise<ServerMitraCashierAccount[]> {
    const snap = await getStoreSnapshot('mitra_cashiers');
    const raw = snap && Array.isArray(snap.cashiers) ? snap.cashiers : [];
    return raw as ServerMitraCashierAccount[];
  }

  async function saveMitraCashiers(cashiers: ServerMitraCashierAccount[]): Promise<void> {
    await upsertStoreSnapshot('mitra_cashiers', { cashiers: cashiers.slice(0, 1500) });
  }

  async function listMitraProducts(): Promise<ServerMitraProduct[]> {
    const snap = await getStoreSnapshot('mitra_products');
    const raw = snap && Array.isArray(snap.products) ? snap.products : [];
    return raw as ServerMitraProduct[];
  }

  async function saveMitraProducts(products: ServerMitraProduct[]): Promise<void> {
    await upsertStoreSnapshot('mitra_products', { products: products.slice(0, 2000) });
  }

  async function listMitraOrders(): Promise<ServerMitraOrderRecord[]> {
    const snap = await getStoreSnapshot('mitra_orders');
    const raw = snap && Array.isArray(snap.orders) ? snap.orders : [];
    return raw as ServerMitraOrderRecord[];
  }

  async function saveMitraOrders(orders: ServerMitraOrderRecord[]): Promise<void> {
    await upsertStoreSnapshot('mitra_orders', { orders: orders.slice(0, 1500) });
  }

  function signMitraSessionToken(session: MitraSessionContext): string {
    const payload = Buffer.from(
      JSON.stringify({
        role: 'mitra',
        subRole: session.role,
        mitraId: session.mitraId,
        sub: session.username,
        businessName: session.businessName,
        fullName: session.fullName,
        cashierId: session.cashierId,
        cashierName: session.cashierName,
        cashierUsername: session.cashierUsername,
        tv: session.tokenVersion,
        exp: Date.now() + 1000 * 60 * 60 * 24,
      })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyMitraSessionToken(token: string): MitraSessionContext | null {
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
        role?: string;
        subRole?: string;
        mitraId?: string;
        sub?: string;
        businessName?: string;
        fullName?: string;
        cashierId?: string;
        cashierName?: string;
        cashierUsername?: string;
        tv?: number;
        exp?: number;
      };
      if (parsed.role !== 'mitra' || !parsed.mitraId || !parsed.sub || typeof parsed.exp !== 'number') {
        return null;
      }
      if (Date.now() > parsed.exp) return null;
      const subRole: MitraRoleServer = parsed.subRole === 'cashier' ? 'cashier' : 'owner';
      if (subRole === 'cashier' && !parsed.cashierId) return null;
      return {
        mitraId: parsed.mitraId,
        role: subRole,
        username: parsed.sub,
        businessName: parsed.businessName || '',
        fullName: parsed.fullName || '',
        tokenVersion: typeof parsed.tv === 'number' ? parsed.tv : 0,
        ...(subRole === 'cashier'
          ? {
              cashierId: parsed.cashierId,
              cashierName: parsed.cashierName || '',
              cashierUsername: parsed.cashierUsername || parsed.sub,
            }
          : {}),
      };
    } catch {
      return null;
    }
  }

  async function verifyMitraAuthHeader(
    authHeader?: string
  ): Promise<{
    session: MitraSessionContext;
    account: ServerMitraAccount;
    cashier?: ServerMitraCashierAccount;
  } | null> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return null;
    const session = verifyMitraSessionToken(token);
    if (!session) return null;
    const accounts = await listMitraAccounts();
    const found = accounts.find((acc) => acc.id === session.mitraId);
    if (!found || found.status !== 'approved' || !found.active) return null;

    if (session.role === 'cashier') {
      const cashiers = await listMitraCashiers();
      const matchedCashier = cashiers.find(
        (c) => c.id === session.cashierId && c.mitraId === found.id
      );
      if (!matchedCashier || !matchedCashier.active) return null;
      if ((matchedCashier.tokenVersion ?? 0) !== session.tokenVersion) return null;
      return {
        session: {
          mitraId: found.id,
          role: 'cashier',
          username: matchedCashier.username,
          businessName: found.businessName,
          fullName: matchedCashier.fullName,
          tokenVersion: matchedCashier.tokenVersion ?? 0,
          cashierId: matchedCashier.id,
          cashierName: matchedCashier.fullName,
          cashierUsername: matchedCashier.username,
        },
        account: found,
        cashier: matchedCashier,
      };
    }

    if ((found.tokenVersion ?? 0) !== session.tokenVersion) return null;
    return {
      session: {
        mitraId: found.id,
        role: 'owner',
        username: found.username,
        businessName: found.businessName,
        fullName: found.fullName,
        tokenVersion: found.tokenVersion ?? 0,
      },
      account: found,
    };
  }

  function sanitizeMitraMoney(raw: unknown): number | null {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > 1_000_000_000) return null;
    return Math.round(num);
  }

  function sanitizeMitraStock(raw: unknown): number | null {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(num) || num < 0 || num > 1_000_000) return null;
    return Math.floor(num);
  }

  function normalizeMitraUsername(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  }

  function canAccessMitraTab(session: AdminSessionContext): boolean {
    return session.accountType === 'owner' || session.allowedTabs.includes('mitra');
  }

  // Public: Pendaftaran Mitra baru (SELALU status 'pending', active: false)
  app.post('/api/mitra/register', async (req: Request, res: Response) => {
    try {
      const geo = await resolveClientGeo(req);
      const rateKey = `reg:${geo.ipAddress || 'unknown'}`;
      if (!checkMitraRateLimit(rateKey, 8, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan pendaftaran. Silakan tunggu beberapa menit.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const fullName = sanitizeLogText(body.fullName, 80);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
      const phone = sanitizeLogText(body.phone, 32);
      const personalAddress = sanitizeLogText(body.personalAddress, 220);
      const businessName = sanitizeLogText(body.businessName, 100);
      const businessCategory = sanitizeLogText(body.businessCategory, 60) || 'Produk Umum';
      const businessAddress = sanitizeLogText(body.businessAddress, 240);
      const businessCity = sanitizeLogText(body.businessCity, 80);
      const businessDescription = sanitizeLogText(body.businessDescription, 320);
      const bankInfo = sanitizeLogText(body.bankInfo, 140);
      const username = normalizeMitraUsername(body.username);
      const password = typeof body.password === 'string' ? body.password : '';

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Nama lengkap wajib diisi (minimal 2 karakter).' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Alamat email tidak valid.' });
        return;
      }
      if (phone.replace(/\D/g, '').length < 8) {
        res.status(400).json({ error: 'Nomor WhatsApp / HP wajib diisi dengan benar.' });
        return;
      }
      if (businessName.length < 2) {
        res.status(400).json({ error: 'Nama usaha / brand wajib diisi.' });
        return;
      }
      if (businessAddress.length < 4) {
        res.status(400).json({ error: 'Alamat usaha wajib diisi.' });
        return;
      }
      if (username.length < 4) {
        res.status(400).json({
          error: 'Username minimal 4 karakter (huruf kecil, angka, titik, atau garis bawah).',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password minimal 6 karakter.' });
        return;
      }

      const [accounts, cashiers] = await Promise.all([listMitraAccounts(), listMitraCashiers()]);
      if (
        accounts.some((acc) => acc.username.toLowerCase() === username) ||
        cashiers.some((c) => c.username.toLowerCase() === username)
      ) {
        res.status(409).json({ error: 'Username sudah digunakan. Silakan pilih username lain.' });
        return;
      }
      if (
        accounts.some((acc) => acc.email.toLowerCase() === email) ||
        cashiers.some((c) => c.email && c.email.toLowerCase() === email)
      ) {
        res.status(409).json({ error: 'Email sudah terdaftar.' });
        return;
      }

      const { salt, hash } = hashScryptPassword(password);
      const nowIso = formatWibLogTimestamp(Date.now());
      const newAccount: ServerMitraAccount = {
        id: `mitra-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        fullName,
        email,
        phone,
        personalAddress,
        businessName,
        businessCategory,
        businessAddress,
        businessCity,
        businessDescription,
        bankInfo,
        username,
        status: 'pending',
        active: false,
        scryptSalt: salt,
        scryptHash: hash,
        tokenVersion: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveMitraAccounts([newAccount, ...accounts]);

      await appendAdminNotifications([
        {
          id: `notif-mitra-${newAccount.id}`,
          type: 'order',
          title: 'Pendaftaran Mitra Baru',
          message: `${businessName} (${fullName}) mendaftar sebagai Mitra. Menunggu verifikasi & aktivasi Admin.`,
          actor: fullName,
          targetTab: 'mitra',
        },
      ]);
      await appendActivityLogs([
        {
          category: 'team',
          actor: fullName,
          actorRole: 'Calon Mitra',
          action: 'Pendaftaran Mitra baru',
          detail: `${businessName} (@${username}) mendaftar — menunggu persetujuan Admin.`,
          target: 'mitra',
          ipAddress: geo.ipAddress,
          country: geo.country,
          countryCode: geo.countryCode,
        },
      ]);

      res.status(201).json({
        ok: true,
        mitra: toPublicMitraAccount(newAccount),
        message: 'Pendaftaran diterima. Akun menunggu verifikasi dan aktivasi dari Admin.',
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal memproses pendaftaran Mitra.';
      res.status(500).json({ error: msg });
    }
  });

  // Public: Login Panel Mitra (hanya akun approved & active)
  app.post('/api/mitra/login', async (req: Request, res: Response) => {
    try {
      const geo = await resolveClientGeo(req);
      const rateKey = `login:${geo.ipAddress || 'unknown'}`;
      if (!checkMitraRateLimit(rateKey, 15, 10 * 60 * 1000)) {
        res.status(429).json({
          error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.',
        });
        return;
      }

      const body = (req.body || {}) as { identifier?: string; username?: string; password?: string };
      const identifier = String(body.identifier || body.username || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Username/email dan password wajib diisi.' });
        return;
      }

      const [accounts, cashiers] = await Promise.all([listMitraAccounts(), listMitraCashiers()]);
      const matched = accounts.find(
        (acc) => acc.username.toLowerCase() === identifier || acc.email.toLowerCase() === identifier
      );

      if (matched) {
        if (!verifyScryptPassword(password, matched.scryptSalt, matched.scryptHash)) {
          res.status(401).json({ error: 'Username/email atau password tidak valid.' });
          return;
        }
        if (matched.status === 'pending') {
          res.status(403).json({
            error: 'Akun Anda masih menunggu verifikasi & aktivasi oleh Admin.',
          });
          return;
        }
        if (matched.status === 'rejected') {
          res.status(403).json({
            error: matched.adminNote
              ? `Pendaftaran ditolak oleh Admin: ${matched.adminNote}`
              : 'Pendaftaran akun Anda ditolak oleh Admin.',
          });
          return;
        }
        if (!matched.active) {
          res.status(403).json({
            error: 'Akun Mitra Anda sedang dinonaktifkan oleh Admin.',
          });
          return;
        }

        const token = signMitraSessionToken({
          mitraId: matched.id,
          role: 'owner',
          username: matched.username,
          businessName: matched.businessName,
          fullName: matched.fullName,
          tokenVersion: matched.tokenVersion ?? 0,
        });
        touchOnlinePresence({
          actorKey: `mitra:${matched.id}`,
          accountKind: 'mitra',
          displayName: matched.fullName || matched.businessName,
          roleLabel: `Owner Mitra · ${matched.businessName}`,
          businessName: matched.businessName,
          isCashier: false,
          currentScreen: 'mitra-panel',
        });

        await appendActivityLogs([
          {
            category: 'team',
            actor: matched.fullName,
            actorRole: `Mitra · ${matched.businessName}`,
            action: 'Login Panel Mitra',
            detail: `Mitra @${matched.username} berhasil masuk ke Panel Mitra.`,
            target: 'mitra-panel',
            ipAddress: geo.ipAddress,
            country: geo.country,
            countryCode: geo.countryCode,
          },
        ]);

        res.json({
          token,
          mitra: toPublicMitraAccount(matched),
          mitraRole: 'owner' as MitraRoleServer,
          cashier: null,
        });
        return;
      }

      // Check Kasir Mitra sub-accounts
      const matchedCashier = cashiers.find(
        (c) =>
          c.username.toLowerCase() === identifier ||
          (Boolean(c.email) && c.email!.toLowerCase() === identifier)
      );
      if (
        !matchedCashier ||
        !verifyScryptPassword(password, matchedCashier.scryptSalt, matchedCashier.scryptHash)
      ) {
        res.status(401).json({ error: 'Username/email atau password tidak valid.' });
        return;
      }
      if (!matchedCashier.active) {
        res.status(403).json({
          error: 'Akun Kasir Anda sedang dinonaktifkan oleh Mitra pemilik usaha.',
        });
        return;
      }
      const parentMitra = accounts.find((acc) => acc.id === matchedCashier.mitraId);
      if (!parentMitra || parentMitra.status !== 'approved' || !parentMitra.active) {
        res.status(403).json({
          error: 'Akun usaha Mitra induk sedang tidak aktif atau menunggu persetujuan Admin.',
        });
        return;
      }

      const token = signMitraSessionToken({
        mitraId: parentMitra.id,
        role: 'cashier',
        username: matchedCashier.username,
        businessName: parentMitra.businessName,
        fullName: matchedCashier.fullName,
        tokenVersion: matchedCashier.tokenVersion ?? 0,
        cashierId: matchedCashier.id,
        cashierName: matchedCashier.fullName,
        cashierUsername: matchedCashier.username,
      });
      touchOnlinePresence({
        actorKey: `mitra-cashier:${matchedCashier.id}`,
        accountKind: 'mitra',
        displayName: matchedCashier.fullName,
        roleLabel: `Kasir Mitra · ${parentMitra.businessName}`,
        businessName: parentMitra.businessName,
        isCashier: true,
        currentScreen: 'mitra-panel',
      });

      await appendActivityLogs([
        {
          category: 'team',
          actor: matchedCashier.fullName,
          actorRole: `Kasir Mitra · ${parentMitra.businessName}`,
          action: 'Login Kasir Mitra',
          detail: `Kasir @${matchedCashier.username} masuk ke kasir ${parentMitra.businessName}.`,
          target: 'mitra-panel',
          ipAddress: geo.ipAddress,
          country: geo.country,
          countryCode: geo.countryCode,
        },
      ]);

      res.json({
        token,
        mitra: toPublicMitraAccount(parentMitra),
        mitraRole: 'cashier' as MitraRoleServer,
        cashier: toPublicMitraCashier(matchedCashier),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal login Panel Mitra.';
      res.status(500).json({ error: msg });
    }
  });

  // Protected Mitra: Info akun aktif
  app.get('/api/mitra/me', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid atau sudah berakhir.' });
      return;
    }
    res.json({
      mitra: toPublicMitraAccount(auth.account),
      mitraRole: auth.session.role,
      cashier: auth.cashier ? toPublicMitraCashier(auth.cashier) : null,
    });
  });

  // Protected Mitra OWNER: Perbarui profil, logo, brand usaha, alamat usaha & footer struk
  app.put('/api/mitra/profile', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid atau sudah berakhir.' });
      return;
    }
    if (auth.session.role !== 'owner') {
      res.status(403).json({ error: 'Hanya pemilik Mitra yang dapat mengubah profil dan logo usaha.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const accounts = await listMitraAccounts();
    const idx = accounts.findIndex((a) => a.id === auth.account.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun Mitra tidak ditemukan.' });
      return;
    }
    const existing = accounts[idx];
    const nextBusinessName =
      body.businessName !== undefined
        ? sanitizeLogText(body.businessName, 100) || existing.businessName
        : existing.businessName;
    if (nextBusinessName.length < 2) {
      res.status(400).json({ error: 'Nama brand usaha minimal 2 karakter.' });
      return;
    }
    let nextLogoUrl = existing.logoUrl;
    if (body.logoUrl !== undefined) {
      const rawLogo = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : '';
      if (!rawLogo) {
        nextLogoUrl = '';
      } else {
        const safeLogo = isSafeMitraImageUrl(rawLogo);
        if (!safeLogo) {
          res.status(400).json({ error: 'Format logo tidak valid atau ukuran melebihi batas (maks 2MB).' });
          return;
        }
        nextLogoUrl = safeLogo;
      }
    }
    const updated: ServerMitraAccount = {
      ...existing,
      businessName: nextBusinessName,
      businessAddress:
        body.businessAddress !== undefined
          ? sanitizeLogText(body.businessAddress, 240)
          : existing.businessAddress,
      businessCity:
        body.businessCity !== undefined
          ? sanitizeLogText(body.businessCity, 80)
          : existing.businessCity,
      phone:
        body.phone !== undefined
          ? sanitizeLogText(body.phone, 32)
          : existing.phone,
      businessDescription:
        body.businessDescription !== undefined
          ? sanitizeLogText(body.businessDescription, 320)
          : existing.businessDescription,
      logoUrl: nextLogoUrl,
      receiptFooterNote:
        body.receiptFooterNote !== undefined
          ? sanitizeLogText(body.receiptFooterNote, 200)
          : existing.receiptFooterNote,
      updatedAt: formatWibLogTimestamp(Date.now()),
    };
    const nextAccounts = [...accounts];
    nextAccounts[idx] = updated;
    await saveMitraAccounts(nextAccounts);

    if (updated.businessName !== existing.businessName) {
      const products = await listMitraProducts();
      const synced = products.map((p) =>
        p.mitraId === updated.id ? { ...p, mitraName: updated.businessName } : p
      );
      await saveMitraProducts(synced);
    }

    const mapSync = await syncMitraMapDestination(updated);

    res.json({ mitra: toPublicMitraAccount(updated), mapPinSynced: mapSync.synced });
  });

  // Protected Mitra OWNER: Daftar akun kasir milik vendor sendiri
  app.get('/api/mitra/cashiers', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role !== 'owner') {
      res.status(403).json({ error: 'Hanya pemilik akun Mitra yang dapat mengelola akun kasir.' });
      return;
    }
    const all = await listMitraCashiers();
    res.json({
      cashiers: all
        .filter((c) => c.mitraId === auth.session.mitraId)
        .map(toPublicMitraCashier),
    });
  });

  // Protected Mitra OWNER: Tambah akun kasir baru
  app.post('/api/mitra/cashiers', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role !== 'owner') {
      res.status(403).json({ error: 'Hanya pemilik akun Mitra yang dapat menambahkan akun kasir.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const fullName = sanitizeLogText(body.fullName, 80);
    const username = normalizeMitraUsername(body.username);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
    const phone = sanitizeLogText(body.phone, 32);
    const password = typeof body.password === 'string' ? body.password : '';
    const active = body.active !== false;

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap kasir wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (username.length < 4) {
      res.status(400).json({
        error: 'Username kasir minimal 4 karakter (huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email kasir tidak valid.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password kasir minimal 6 karakter.' });
      return;
    }

    const [accounts, cashiers] = await Promise.all([listMitraAccounts(), listMitraCashiers()]);
    if (
      accounts.some((acc) => acc.username.toLowerCase() === username) ||
      cashiers.some((c) => c.username.toLowerCase() === username)
    ) {
      res.status(409).json({ error: 'Username sudah digunakan. Silakan pilih username lain.' });
      return;
    }
    if (
      email &&
      (accounts.some((acc) => acc.email.toLowerCase() === email) ||
        cashiers.some((c) => c.email && c.email.toLowerCase() === email))
    ) {
      res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
      return;
    }

    const { salt, hash } = hashScryptPassword(password);
    const nowLabel = formatWibLogTimestamp(Date.now());
    const newCashier: ServerMitraCashierAccount = {
      id: `mkasir-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      mitraId: auth.session.mitraId,
      mitraName: auth.account.businessName,
      fullName,
      username,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      active,
      scryptSalt: salt,
      scryptHash: hash,
      tokenVersion: 0,
      createdAt: nowLabel,
      updatedAt: nowLabel,
    };

    await saveMitraCashiers([newCashier, ...cashiers]);
    await appendActivityLogs([
      {
        category: 'team',
        actor: auth.account.fullName,
        actorRole: `Mitra · ${auth.account.businessName}`,
        action: 'Tambah Akun Kasir Mitra',
        detail: `Menambahkan kasir ${fullName} (@${username}) untuk ${auth.account.businessName}.`,
        target: 'mitra-panel',
      },
    ]);

    res.status(201).json({ cashier: toPublicMitraCashier(newCashier) });
  });

  // Protected Mitra OWNER: Edit / reset password / aktif-nonaktif akun kasir milik sendiri
  app.patch('/api/mitra/cashiers/:id', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role !== 'owner') {
      res.status(403).json({ error: 'Hanya pemilik akun Mitra yang dapat mengubah akun kasir.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const [accounts, cashiers] = await Promise.all([listMitraAccounts(), listMitraCashiers()]);
    const idx = cashiers.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun kasir tidak ditemukan.' });
      return;
    }
    const existing = cashiers[idx];
    if (existing.mitraId !== auth.session.mitraId) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah akun kasir Mitra lain.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const fullName = body.fullName !== undefined ? sanitizeLogText(body.fullName, 80) : existing.fullName;
    const username =
      body.username !== undefined ? normalizeMitraUsername(body.username) : existing.username;
    const email =
      body.email !== undefined
        ? typeof body.email === 'string'
          ? body.email.trim().toLowerCase().slice(0, 120)
          : ''
        : existing.email || '';
    const phone = body.phone !== undefined ? sanitizeLogText(body.phone, 32) : existing.phone || '';
    const active = body.active !== undefined ? Boolean(body.active) : existing.active;
    const newPassword =
      typeof body.password === 'string' && body.password.length > 0 ? body.password : '';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap kasir minimal 2 karakter.' });
      return;
    }
    if (username.length < 4) {
      res.status(400).json({ error: 'Username kasir minimal 4 karakter.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email kasir tidak valid.' });
      return;
    }
    if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
      res.status(400).json({ error: 'Password baru kasir minimal 6 karakter.' });
      return;
    }

    if (
      username !== existing.username &&
      (accounts.some((acc) => acc.username.toLowerCase() === username) ||
        cashiers.some((c) => c.id !== existing.id && c.username.toLowerCase() === username))
    ) {
      res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
      return;
    }
    if (
      email &&
      email !== (existing.email || '') &&
      (accounts.some((acc) => acc.email.toLowerCase() === email) ||
        cashiers.some((c) => c.id !== existing.id && c.email && c.email.toLowerCase() === email))
    ) {
      res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
      return;
    }

    let scryptSalt = existing.scryptSalt;
    let scryptHash = existing.scryptHash;
    let tokenVersion = existing.tokenVersion ?? 0;

    if (newPassword) {
      const hashed = hashScryptPassword(newPassword);
      scryptSalt = hashed.salt;
      scryptHash = hashed.hash;
      tokenVersion += 1;
    } else if (existing.active && !active) {
      tokenVersion += 1;
    }

    const updated: ServerMitraCashierAccount = {
      ...existing,
      fullName,
      username,
      email: email || undefined,
      phone: phone || undefined,
      active,
      scryptSalt,
      scryptHash,
      tokenVersion,
      updatedAt: formatWibLogTimestamp(Date.now()),
    };

    const nextList = [...cashiers];
    nextList[idx] = updated;
    await saveMitraCashiers(nextList);

    res.json({ cashier: toPublicMitraCashier(updated) });
  });

  // Protected Mitra OWNER: Hapus akun kasir milik sendiri
  app.delete('/api/mitra/cashiers/:id', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role !== 'owner') {
      res.status(403).json({ error: 'Hanya pemilik akun Mitra yang dapat menghapus akun kasir.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const cashiers = await listMitraCashiers();
    const existing = cashiers.find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Akun kasir tidak ditemukan.' });
      return;
    }
    if (existing.mitraId !== auth.session.mitraId) {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus akun kasir Mitra lain.' });
      return;
    }
    await saveMitraCashiers(cashiers.filter((c) => c.id !== id));
    res.json({ ok: true });
  });

  // Protected Mitra: List produk milik sendiri saja (kasir hanya melihat produk aktif)
  app.get('/api/mitra/products', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    const all = await listMitraProducts();
    const scoped = all.filter((p) =>
      auth.session.role === 'cashier'
        ? p.mitraId === auth.session.mitraId && p.active
        : p.mitraId === auth.session.mitraId
    );
    res.json({ products: scoped });
  });

  // Protected Mitra OWNER: Tambah produk milik sendiri
  app.post('/api/mitra/products', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role === 'cashier') {
      res.status(403).json({ error: 'Akun Kasir tidak memiliki izin mengelola produk.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const name = sanitizeLogText(body.name, 120);
    const sku =
      sanitizeLogText(body.sku, 48).toUpperCase() ||
      `MTR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const category = sanitizeLogText(body.category, 60) || auth.account.businessCategory || 'Umum';
    const costPrice = sanitizeMitraMoney(body.costPrice);
    const sellPrice = sanitizeMitraMoney(body.sellPrice);
    const stock = sanitizeMitraStock(body.stock ?? 0);
    const unit = sanitizeLogText(body.unit, 24) || 'pcs';
    const description = sanitizeLogText(body.description, 400);
    const imageUrl = isSafeMitraImageUrl(body.imageUrl);
    const active = body.active !== false;

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama produk wajib diisi.' });
      return;
    }
    if (costPrice === null || sellPrice === null) {
      res.status(400).json({ error: 'Harga modal dan harga jual harus berupa angka valid.' });
      return;
    }
    if (stock === null) {
      res.status(400).json({ error: 'Stok produk harus berupa angka valid.' });
      return;
    }

    const { marginAmount, marginPercent } = computeMitraMargins(costPrice, sellPrice);
    const nowLabel = formatWibLogTimestamp(Date.now());
    const newProduct: ServerMitraProduct = {
      id: `mprod-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      mitraId: auth.session.mitraId,
      mitraName: auth.account.businessName,
      sku,
      name,
      category,
      costPrice,
      sellPrice,
      marginAmount,
      marginPercent,
      stock,
      unit,
      description,
      ...(imageUrl ? { imageUrl } : {}),
      active,
      createdAt: nowLabel,
      updatedAt: nowLabel,
    };

    const all = await listMitraProducts();
    await saveMitraProducts([newProduct, ...all]);
    res.status(201).json({ product: newProduct });
  });

  // Protected Mitra OWNER: Edit produk milik sendiri
  app.put('/api/mitra/products/:id', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role === 'cashier') {
      res.status(403).json({ error: 'Akun Kasir tidak memiliki izin mengelola produk.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const all = await listMitraProducts();
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    if (all[idx].mitraId !== auth.session.mitraId) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah produk Mitra lain.' });
      return;
    }

    const existing = all[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const name = body.name !== undefined ? sanitizeLogText(body.name, 120) : existing.name;
    const sku = body.sku !== undefined ? sanitizeLogText(body.sku, 48).toUpperCase() || existing.sku : existing.sku;
    const category = body.category !== undefined ? sanitizeLogText(body.category, 60) || existing.category : existing.category;
    const costPrice = body.costPrice !== undefined ? sanitizeMitraMoney(body.costPrice) : existing.costPrice;
    const sellPrice = body.sellPrice !== undefined ? sanitizeMitraMoney(body.sellPrice) : existing.sellPrice;
    const stock = body.stock !== undefined ? sanitizeMitraStock(body.stock) : existing.stock;
    const unit = body.unit !== undefined ? sanitizeLogText(body.unit, 24) || 'pcs' : existing.unit;
    const description = body.description !== undefined ? sanitizeLogText(body.description, 400) : existing.description;
    const imageUrl =
      body.imageUrl !== undefined
        ? isSafeMitraImageUrl(body.imageUrl)
        : existing.imageUrl;
    const active = body.active !== undefined ? Boolean(body.active) : existing.active;

    if (name.length < 2 || costPrice === null || sellPrice === null || stock === null) {
      res.status(400).json({ error: 'Data produk tidak valid.' });
      return;
    }

    const { marginAmount, marginPercent } = computeMitraMargins(costPrice, sellPrice);
    const updated: ServerMitraProduct = {
      ...existing,
      mitraId: auth.session.mitraId,
      mitraName: auth.account.businessName,
      sku,
      name,
      category,
      costPrice,
      sellPrice,
      marginAmount,
      marginPercent,
      stock,
      unit,
      description,
      ...(imageUrl ? { imageUrl } : { imageUrl: undefined }),
      active,
      updatedAt: formatWibLogTimestamp(Date.now()),
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveMitraProducts(nextList);
    res.json({ product: updated });
  });

  // Protected Mitra OWNER: Hapus produk milik sendiri
  app.delete('/api/mitra/products/:id', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    if (auth.session.role === 'cashier') {
      res.status(403).json({ error: 'Akun Kasir tidak memiliki izin mengelola produk.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const all = await listMitraProducts();
    const existing = all.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    if (existing.mitraId !== auth.session.mitraId) {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus produk Mitra lain.' });
      return;
    }
    await saveMitraProducts(all.filter((p) => p.id !== id));
    res.json({ ok: true });
  });

  // Protected Mitra: Riwayat Kasir (pemilik melihat semua, kasir melihat transaksi sendiri)
  app.get('/api/mitra/orders', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    const all = await listMitraOrders();
    const scoped = all.filter((o) =>
      auth.session.role === 'cashier'
        ? o.mitraId === auth.session.mitraId && o.cashierId === auth.session.cashierId
        : o.mitraId === auth.session.mitraId
    );
    res.json({ orders: scoped });
  });

  // Protected Mitra: Transaksi Kasir Mitra (server-side total/PPN/kembalian + potong stok)
  app.post('/api/mitra/orders', async (req: Request, res: Response) => {
    const auth = await verifyMitraAuthHeader(req.headers.authorization);
    if (!auth) {
      res.status(401).json({ error: 'Sesi Mitra tidak valid.' });
      return;
    }
    const body = (req.body || {}) as {
      customerName?: string;
      customerPhone?: string;
      items?: Array<{ productId?: string; qty?: number }>;
      discountAmount?: number;
      ppnEnabled?: boolean;
      ppnRate?: number;
      paymentMethod?: string;
      cashReceived?: number;
      notes?: string;
    };

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 100) {
      res.status(400).json({ error: 'Keranjang kasir kosong atau melebihi batas item.' });
      return;
    }

    const allProducts = await listMitraProducts();
    const orderItems: ServerMitraOrderItem[] = [];
    const nextProducts = [...allProducts];
    let subtotal = 0;

    for (const rawItem of rawItems) {
      const productId = String(rawItem?.productId || '').trim();
      const qty = Math.floor(Number(rawItem?.qty));
      if (!productId || !Number.isFinite(qty) || qty < 1 || qty > 10_000) {
        res.status(400).json({ error: 'Item atau jumlah qty kasir tidak valid.' });
        return;
      }
      const pIdx = nextProducts.findIndex((p) => p.id === productId);
      if (pIdx === -1 || nextProducts[pIdx].mitraId !== auth.session.mitraId) {
        res.status(403).json({ error: 'Terdapat produk yang bukan milik akun Mitra Anda.' });
        return;
      }
      const prod = nextProducts[pIdx];
      if (!prod.active) {
        res.status(400).json({ error: `Produk "${prod.name}" sedang nonaktif.` });
        return;
      }
      const lineTotal = prod.sellPrice * qty;
      subtotal += lineTotal;
      orderItems.push({
        productId: prod.id,
        name: prod.name,
        sku: prod.sku,
        qty,
        costPrice: prod.costPrice,
        sellPrice: prod.sellPrice,
        lineTotal,
      });
      nextProducts[pIdx] = {
        ...prod,
        stock: Math.max(0, prod.stock - qty),
        updatedAt: formatWibLogTimestamp(Date.now()),
      };
    }

    const rawDiscount = sanitizeMitraMoney(body.discountAmount ?? 0) ?? 0;
    const discountAmount = Math.min(subtotal, rawDiscount);
    const taxable = Math.max(0, subtotal - discountAmount);
    const ppnEnabled = Boolean(body.ppnEnabled);
    const ppnRateNum = Number(body.ppnRate);
    const ppnRate = Number.isFinite(ppnRateNum) && ppnRateNum >= 0 && ppnRateNum <= 50 ? ppnRateNum : 10;
    const ppnAmount = ppnEnabled ? Math.round((taxable * ppnRate) / 100) : 0;
    const total = taxable + ppnAmount;

    const paymentMethod: 'Tunai' | 'Non Tunai' =
      body.paymentMethod === 'Non Tunai' ? 'Non Tunai' : 'Tunai';
    let cashReceived = total;
    let changeAmount = 0;

    if (paymentMethod === 'Tunai') {
      const parsedCash = sanitizeMitraMoney(body.cashReceived);
      if (parsedCash === null || parsedCash < total) {
        res.status(400).json({
          error: 'Nominal uang tunai diterima kurang dari total pembayaran.',
        });
        return;
      }
      cashReceived = parsedCash;
      changeAmount = cashReceived - total;
    }

    const nowTs = Date.now();
    const order: ServerMitraOrderRecord = {
      id: `MTR-${String(nowTs).slice(-6)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`,
      mitraId: auth.session.mitraId,
      mitraName: auth.account.businessName,
      cashierId: auth.session.role === 'cashier' ? auth.session.cashierId : undefined,
      cashierName:
        auth.session.role === 'cashier'
          ? auth.session.cashierName || auth.session.fullName
          : `${auth.account.fullName} (Pemilik)`,
      cashierUsername:
        auth.session.role === 'cashier'
          ? auth.session.cashierUsername || auth.session.username
          : auth.account.username,
      customerName: sanitizeLogText(body.customerName, 80) || 'Pelanggan Umum',
      customerPhone: sanitizeLogText(body.customerPhone, 32),
      items: orderItems,
      subtotal,
      discountAmount,
      ppnEnabled,
      ppnRate,
      ppnAmount,
      total,
      paymentMethod,
      cashReceived,
      changeAmount,
      notes: sanitizeLogText(body.notes, 200),
      createdAt: formatWibLogTimestamp(nowTs),
      timestamp: nowTs,
    };

    await saveMitraProducts(nextProducts);
    const existingOrders = await listMitraOrders();
    await saveMitraOrders([order, ...existingOrders]);

    res.status(201).json({
      order,
      products: nextProducts.filter((p) =>
        auth.session.role === 'cashier'
          ? p.mitraId === auth.session.mitraId && p.active
          : p.mitraId === auth.session.mitraId
      ),
    });
  });

  // Protected Admin: List semua akun Mitra
  app.get('/api/admin/mitra/accounts', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const accounts = await listMitraAccounts();
    const publicAccounts = accounts.map(toPublicMitraAccount);
    res.json({
      accounts: publicAccounts,
      pendingCount: publicAccounts.filter((a) => a.status === 'pending').length,
    });
  });

  // Protected Admin: Tambah akun Mitra baru secara langsung
  app.post('/api/admin/mitra/accounts', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const fullName = sanitizeLogText(body.fullName, 80);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
    const phone = sanitizeLogText(body.phone, 32);
    const personalAddress = sanitizeLogText(body.personalAddress, 220);
    const businessName = sanitizeLogText(body.businessName, 100);
    const businessCategory = sanitizeLogText(body.businessCategory, 60) || 'Produk Umum';
    const businessAddress = sanitizeLogText(body.businessAddress, 240);
    const businessCity = sanitizeLogText(body.businessCity, 80);
    const businessDescription = sanitizeLogText(body.businessDescription, 320);
    const bankInfo = sanitizeLogText(body.bankInfo, 140);
    const username = normalizeMitraUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    const status: MitraAccountStatusServer =
      body.status === 'pending' || body.status === 'rejected' ? body.status : 'approved';
    const active = status === 'approved' ? body.active !== false : false;
    const adminNote = sanitizeLogText(body.adminNote, 240);

    if (fullName.length < 2 || businessName.length < 2 || username.length < 4 || password.length < 6) {
      res.status(400).json({
        error: 'Nama lengkap, nama usaha, username (min 4 karakter), dan password (min 6 karakter) wajib diisi.',
      });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }

    const [accounts, cashiers] = await Promise.all([listMitraAccounts(), listMitraCashiers()]);
    if (
      accounts.some((acc) => acc.username.toLowerCase() === username) ||
      cashiers.some((c) => c.username.toLowerCase() === username)
    ) {
      res.status(409).json({ error: 'Username sudah dipakai akun Mitra atau Kasir lain.' });
      return;
    }
    if (
      email &&
      (accounts.some((acc) => acc.email.toLowerCase() === email) ||
        cashiers.some((c) => c.email && c.email.toLowerCase() === email))
    ) {
      res.status(409).json({ error: 'Email sudah dipakai akun Mitra atau Kasir lain.' });
      return;
    }

    const { salt, hash } = hashScryptPassword(password);
    const nowLabel = formatWibLogTimestamp(Date.now());
    const created: ServerMitraAccount = {
      id: `mitra-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      fullName,
      email: email || `${username}@mitra.local`,
      phone,
      personalAddress,
      businessName,
      businessCategory,
      businessAddress,
      businessCity,
      businessDescription,
      logoUrl: isSafeMitraImageUrl(body.logoUrl) || '',
      receiptFooterNote: sanitizeLogText(body.receiptFooterNote, 200),
      bankInfo,
      username,
      status,
      active,
      adminNote,
      scryptSalt: salt,
      scryptHash: hash,
      tokenVersion: 0,
      createdAt: nowLabel,
      updatedAt: nowLabel,
      ...(status === 'approved'
        ? { approvedAt: nowLabel, approvedBy: adminSession.displayName }
        : {}),
    };
    await saveMitraAccounts([created, ...accounts]);

    const geo = await resolveClientGeo(req);
    await appendActivityLogs([
      {
        category: 'admin',
        actor: adminSession.displayName,
        actorRole: adminSession.role,
        action: 'Tambah akun Mitra',
        detail: `Menambahkan akun Mitra ${businessName} (@${username}) — status ${status}.`,
        target: 'mitra',
        ipAddress: geo.ipAddress,
        country: geo.country,
        countryCode: geo.countryCode,
      },
    ]);

    const mapSync =
      created.status === 'approved' && created.active
        ? await syncMitraMapDestination(created)
        : { synced: false };

    res.status(201).json({ account: toPublicMitraAccount(created), mapPinSynced: mapSync.synced });
  });

  // Protected Admin: Edit / verifikasi / aktivasi / reset password akun Mitra
  app.put('/api/admin/mitra/accounts/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const accounts = await listMitraAccounts();
    const idx = accounts.findIndex((acc) => acc.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Akun Mitra tidak ditemukan.' });
      return;
    }

    const existing = accounts[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const nextStatus: MitraAccountStatusServer =
      body.status === 'pending' || body.status === 'approved' || body.status === 'rejected'
        ? body.status
        : existing.status;
    const nextActive =
      nextStatus !== 'approved'
        ? false
        : body.active !== undefined
          ? Boolean(body.active)
          : existing.active;
    const nextPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    let scryptSalt = existing.scryptSalt;
    let scryptHash = existing.scryptHash;
    let tokenVersion = existing.tokenVersion ?? 0;

    if (nextPassword) {
      if (nextPassword.length < 6 || nextPassword.length > 128) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const hashed = hashScryptPassword(nextPassword);
      scryptSalt = hashed.salt;
      scryptHash = hashed.hash;
      tokenVersion += 1;
    } else if (!nextActive && existing.active) {
      tokenVersion += 1;
    }

    const nextUsername =
      body.username !== undefined ? normalizeMitraUsername(body.username) || existing.username : existing.username;
    const nextEmail =
      body.email !== undefined
        ? String(body.email).trim().toLowerCase().slice(0, 120) || existing.email
        : existing.email;

    if (
      nextUsername !== existing.username &&
      accounts.some((a) => a.id !== id && a.username.toLowerCase() === nextUsername)
    ) {
      res.status(409).json({ error: 'Username sudah dipakai akun Mitra lain.' });
      return;
    }
    if (
      nextEmail !== existing.email &&
      accounts.some((a) => a.id !== id && a.email.toLowerCase() === nextEmail)
    ) {
      res.status(409).json({ error: 'Email sudah dipakai akun Mitra lain.' });
      return;
    }

    const nowLabel = formatWibLogTimestamp(Date.now());
    const updated: ServerMitraAccount = {
      ...existing,
      fullName: body.fullName !== undefined ? sanitizeLogText(body.fullName, 80) || existing.fullName : existing.fullName,
      email: nextEmail,
      phone: body.phone !== undefined ? sanitizeLogText(body.phone, 32) : existing.phone,
      personalAddress:
        body.personalAddress !== undefined
          ? sanitizeLogText(body.personalAddress, 220)
          : existing.personalAddress,
      businessName:
        body.businessName !== undefined
          ? sanitizeLogText(body.businessName, 100) || existing.businessName
          : existing.businessName,
      businessCategory:
        body.businessCategory !== undefined
          ? sanitizeLogText(body.businessCategory, 60) || existing.businessCategory
          : existing.businessCategory,
      businessAddress:
        body.businessAddress !== undefined
          ? sanitizeLogText(body.businessAddress, 240)
          : existing.businessAddress,
      businessCity:
        body.businessCity !== undefined ? sanitizeLogText(body.businessCity, 80) : existing.businessCity,
      businessDescription:
        body.businessDescription !== undefined
          ? sanitizeLogText(body.businessDescription, 320)
          : existing.businessDescription,
      logoUrl:
        body.logoUrl !== undefined
          ? typeof body.logoUrl === 'string' && !body.logoUrl.trim()
            ? ''
            : isSafeMitraImageUrl(body.logoUrl) ?? existing.logoUrl
          : existing.logoUrl,
      receiptFooterNote:
        body.receiptFooterNote !== undefined
          ? sanitizeLogText(body.receiptFooterNote, 200)
          : existing.receiptFooterNote,
      bankInfo: body.bankInfo !== undefined ? sanitizeLogText(body.bankInfo, 140) : existing.bankInfo,
      username: nextUsername,
      status: nextStatus,
      active: nextActive,
      adminNote: body.adminNote !== undefined ? sanitizeLogText(body.adminNote, 240) : existing.adminNote,
      scryptSalt,
      scryptHash,
      tokenVersion,
      updatedAt: nowLabel,
      ...(nextStatus === 'approved' && !existing.approvedAt
        ? { approvedAt: nowLabel, approvedBy: adminSession.displayName }
        : {}),
    };

    const nextAccounts = [...accounts];
    nextAccounts[idx] = updated;
    await saveMitraAccounts(nextAccounts);

    if (updated.businessName !== existing.businessName) {
      const products = await listMitraProducts();
      const synced = products.map((p) =>
        p.mitraId === updated.id ? { ...p, mitraName: updated.businessName } : p
      );
      await saveMitraProducts(synced);
    }

    const geo = await resolveClientGeo(req);
    await appendActivityLogs([
      {
        category: 'admin',
        actor: adminSession.displayName,
        actorRole: adminSession.role,
        action:
          existing.status !== updated.status
            ? updated.status === 'approved'
              ? 'Verifikasi & aktifkan Mitra'
              : 'Perbarui status verifikasi Mitra'
            : 'Edit akun Mitra',
        detail: `${updated.businessName} (@${updated.username}) — status: ${updated.status}, aktif: ${updated.active ? 'Ya' : 'Tidak'}.`,
        target: 'mitra',
        ipAddress: geo.ipAddress,
        country: geo.country,
        countryCode: geo.countryCode,
      },
    ]);

    let mapPinSynced = false;
    if (updated.status === 'approved' && updated.active) {
      const mapSync = await syncMitraMapDestination(updated);
      mapPinSynced = mapSync.synced;
    } else {
      await removeMitraMapDestination(updated.id);
    }

    res.json({ account: toPublicMitraAccount(updated), mapPinSynced });
  });

  // Protected Admin: Hapus akun Mitra
  app.delete('/api/admin/mitra/accounts/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const accounts = await listMitraAccounts();
    const existing = accounts.find((acc) => acc.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Akun Mitra tidak ditemukan.' });
      return;
    }
    await saveMitraAccounts(accounts.filter((acc) => acc.id !== id));
    const cashiers = await listMitraCashiers();
    if (cashiers.some((c) => c.mitraId === id)) {
      await saveMitraCashiers(cashiers.filter((c) => c.mitraId !== id));
    }
    if (String(req.query.deleteProducts || '') === 'true') {
      const products = await listMitraProducts();
      await saveMitraProducts(products.filter((p) => p.mitraId !== id));
    }
    await removeMitraMapDestination(id);
    res.json({ ok: true });
  });

  // Protected Admin: List semua produk Mitra Vendor
  app.get('/api/admin/mitra/products', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const mitraId = String(req.query.mitraId || '').trim();
    const products = await listMitraProducts();
    res.json({
      products: mitraId ? products.filter((p) => p.mitraId === mitraId) : products,
    });
  });

  // Protected Admin: Tambah produk Mitra Vendor (harga modal & harga jual)
  app.post('/api/admin/mitra/products', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const mitraId = String(body.mitraId || '').trim();
    const accounts = await listMitraAccounts();
    const vendor = accounts.find((a) => a.id === mitraId);
    const mitraName = vendor ? vendor.businessName : sanitizeLogText(body.mitraName, 100) || 'Vendor Umum';
    const name = sanitizeLogText(body.name, 120);
    const sku =
      sanitizeLogText(body.sku, 48).toUpperCase() ||
      `VND-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const category = sanitizeLogText(body.category, 60) || vendor?.businessCategory || 'Umum';
    const costPrice = sanitizeMitraMoney(body.costPrice);
    const sellPrice = sanitizeMitraMoney(body.sellPrice);
    const stock = sanitizeMitraStock(body.stock ?? 0);
    const unit = sanitizeLogText(body.unit, 24) || 'pcs';
    const description = sanitizeLogText(body.description, 400);
    const imageUrl = isSafeMitraImageUrl(body.imageUrl);
    const active = body.active !== false;

    if (name.length < 2 || costPrice === null || sellPrice === null || stock === null) {
      res.status(400).json({
        error: 'Nama produk, harga modal, harga jual, dan stok wajib diisi dengan angka valid.',
      });
      return;
    }

    const { marginAmount, marginPercent } = computeMitraMargins(costPrice, sellPrice);
    const nowLabel = formatWibLogTimestamp(Date.now());
    const created: ServerMitraProduct = {
      id: `mprod-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      mitraId: vendor ? vendor.id : 'direct-vendor',
      mitraName,
      sku,
      name,
      category,
      costPrice,
      sellPrice,
      marginAmount,
      marginPercent,
      stock,
      unit,
      description,
      ...(imageUrl ? { imageUrl } : {}),
      active,
      createdAt: nowLabel,
      updatedAt: nowLabel,
    };

    const all = await listMitraProducts();
    await saveMitraProducts([created, ...all]);
    res.status(201).json({ product: created });
  });

  // Protected Admin: Edit produk Mitra Vendor
  app.put('/api/admin/mitra/products/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const all = await listMitraProducts();
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produk vendor tidak ditemukan.' });
      return;
    }
    const existing = all[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const accounts = await listMitraAccounts();
    const nextMitraId =
      body.mitraId !== undefined ? String(body.mitraId || '').trim() || existing.mitraId : existing.mitraId;
    const vendor = accounts.find((a) => a.id === nextMitraId);
    const mitraName = vendor
      ? vendor.businessName
      : body.mitraName !== undefined
        ? sanitizeLogText(body.mitraName, 100) || existing.mitraName
        : existing.mitraName;
    const name = body.name !== undefined ? sanitizeLogText(body.name, 120) : existing.name;
    const sku = body.sku !== undefined ? sanitizeLogText(body.sku, 48).toUpperCase() || existing.sku : existing.sku;
    const category = body.category !== undefined ? sanitizeLogText(body.category, 60) || existing.category : existing.category;
    const costPrice = body.costPrice !== undefined ? sanitizeMitraMoney(body.costPrice) : existing.costPrice;
    const sellPrice = body.sellPrice !== undefined ? sanitizeMitraMoney(body.sellPrice) : existing.sellPrice;
    const stock = body.stock !== undefined ? sanitizeMitraStock(body.stock) : existing.stock;
    const unit = body.unit !== undefined ? sanitizeLogText(body.unit, 24) || 'pcs' : existing.unit;
    const description = body.description !== undefined ? sanitizeLogText(body.description, 400) : existing.description;
    const imageUrl =
      body.imageUrl !== undefined ? isSafeMitraImageUrl(body.imageUrl) : existing.imageUrl;
    const active = body.active !== undefined ? Boolean(body.active) : existing.active;

    if (name.length < 2 || costPrice === null || sellPrice === null || stock === null) {
      res.status(400).json({ error: 'Data produk vendor tidak valid.' });
      return;
    }
    const { marginAmount, marginPercent } = computeMitraMargins(costPrice, sellPrice);
    const updated: ServerMitraProduct = {
      ...existing,
      mitraId: nextMitraId,
      mitraName,
      sku,
      name,
      category,
      costPrice,
      sellPrice,
      marginAmount,
      marginPercent,
      stock,
      unit,
      description,
      ...(imageUrl ? { imageUrl } : { imageUrl: undefined }),
      active,
      updatedAt: formatWibLogTimestamp(Date.now()),
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveMitraProducts(nextList);
    res.json({ product: updated });
  });

  // Protected Admin: Hapus produk Mitra Vendor
  app.delete('/api/admin/mitra/products/:id', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul Mitra & Vendor tidak diizinkan.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const all = await listMitraProducts();
    await saveMitraProducts(all.filter((p) => p.id !== id));
    res.json({ ok: true });
  });

  // Protected Admin: Riwayat transaksi Kasir Mitra
  app.get('/api/admin/mitra/orders', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessMitraTab(adminSession) && !adminSession.allowedTabs.includes('sales-report')) {
      res.status(403).json({ error: 'Akses laporan transaksi Mitra tidak diizinkan.' });
      return;
    }
    const mitraId = String(req.query.mitraId || '').trim();
    const all = await listMitraOrders();
    res.json({ orders: mitraId ? all.filter((o) => o.mitraId === mitraId) : all });
  });

  // =========================================================================
  // WHATSAPP BUSINESS CLOUD API + BALQIS FULL-CONTROL CS / SALES / CASHIER
  // =========================================================================
  const canAccessWhatsAppTab = (session: AdminSessionContext): boolean =>
    session.accountType === 'owner' ||
    session.allowedTabs.includes('whatsapp') ||
    session.allowedTabs.includes('orders');

  const getGatewayRuntimeConfig = (settings?: Partial<WhatsAppSettings>) => {
    const provider: WhatsAppGatewayProvider = normalizeGatewayProvider(settings?.gatewayProvider);
    const validated = validateGatewayBaseUrl(process.env.WHATSAPP_GATEWAY_URL);
    const apiKey = cleanSecretKey(process.env.WHATSAPP_GATEWAY_API_KEY);
    const webhookSecret = cleanSecretKey(process.env.WHATSAPP_GATEWAY_WEBHOOK_SECRET);
    const envSession = String(process.env.WHATSAPP_GATEWAY_SESSION || '').trim();
    const sessionName = sanitizeGatewaySessionName(
      settings?.gatewaySessionName || envSession || 'default',
      'default'
    );
    return {
      provider,
      validated,
      apiKey,
      webhookSecret,
      envSessionSet: Boolean(envSession),
      sessionName,
      configured: Boolean(validated),
    };
  };

  const getWhatsAppEnvStatus = (): WhatsAppEnvStatus => {
    const accessTokenSet = Boolean(cleanSecretKey(process.env.WHATSAPP_ACCESS_TOKEN));
    const phoneNumberIdSet = Boolean(cleanSecretKey(process.env.WHATSAPP_PHONE_NUMBER_ID));
    const verifyTokenSet = Boolean(cleanSecretKey(process.env.WHATSAPP_VERIFY_TOKEN));
    const appSecretSet = Boolean(cleanSecretKey(process.env.WHATSAPP_APP_SECRET));
    const gwValidated = validateGatewayBaseUrl(process.env.WHATSAPP_GATEWAY_URL);
    const gatewayApiKeySet = Boolean(cleanSecretKey(process.env.WHATSAPP_GATEWAY_API_KEY));
    const gatewaySessionSet = Boolean(String(process.env.WHATSAPP_GATEWAY_SESSION || '').trim());
    const gatewayWebhookSecretSet = Boolean(
      cleanSecretKey(process.env.WHATSAPP_GATEWAY_WEBHOOK_SECRET)
    );
    return {
      cloudApiConfigured: accessTokenSet && phoneNumberIdSet,
      accessTokenSet,
      phoneNumberIdSet,
      verifyTokenSet,
      appSecretSet,
      webhookPath: '/api/whatsapp/webhook',
      gatewayConfigured: Boolean(gwValidated),
      gatewayUrlSet: Boolean(gwValidated),
      gatewayApiKeySet,
      gatewaySessionSet,
      gatewayWebhookSecretSet,
      gatewayWebhookPath: '/api/whatsapp/gateway-webhook',
      gatewayHostMasked: gwValidated?.maskedHost,
    };
  };

  const resolvePublicBaseUrl = (req?: Request, savedBaseUrl?: string): string => {
    const fromSettings = sanitizePublicBaseUrl(savedBaseUrl, '');
    if (fromSettings) return fromSettings;
    const fromEnv = sanitizePublicBaseUrl(process.env.APP_URL, '');
    if (fromEnv) return fromEnv;
    if (req) {
      const xfProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const proto = xfProto === 'http' ? 'http' : 'https';
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
        return sanitizePublicBaseUrl(`${proto}://${host}`, '');
      }
    }
    return '';
  };

  const getWhatsAppSettings = async (): Promise<WhatsAppSettings> => {
    const snap = await getStoreSnapshot('whatsapp_settings').catch(() => null);
    const envSessionDefault = sanitizeGatewaySessionName(
      process.env.WHATSAPP_GATEWAY_SESSION || 'default',
      'default'
    );
    if (!snap || typeof snap !== 'object') {
      return { ...DEFAULT_WHATSAPP_SETTINGS, gatewaySessionName: envSessionDefault };
    }
    const r = snap as Record<string, unknown>;
    return {
      autoReplyEnabled: r.autoReplyEnabled !== false,
      nonCashOnly: r.nonCashOnly !== false,
      requireProofBeforeValidate: r.requireProofBeforeValidate !== false,
      autoCreateOrders: r.autoCreateOrders !== false,
      businessPhone: normalizeWaPhone(r.businessPhone),
      publicBaseUrl: sanitizePublicBaseUrl(r.publicBaseUrl, ''),
      welcomeNote:
        typeof r.welcomeNote === 'string' && r.welcomeNote.trim()
          ? r.welcomeNote.trim().slice(0, 600)
          : DEFAULT_WHATSAPP_SETTINGS.welcomeNote,
      gatewayProvider: normalizeGatewayProvider(r.gatewayProvider),
      gatewaySessionName: sanitizeGatewaySessionName(r.gatewaySessionName, envSessionDefault),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
    };
  };

  const saveWhatsAppSettings = async (next: WhatsAppSettings): Promise<void> => {
    await upsertStoreSnapshot('whatsapp_settings', next as unknown as Record<string, unknown>);
  };

  const listWhatsAppConversations = async (): Promise<WhatsAppConversation[]> => {
    const snap = await getStoreSnapshot('whatsapp_conversations').catch(() => null);
    const items = snap && Array.isArray((snap as Record<string, unknown>).items)
      ? ((snap as Record<string, unknown>).items as WhatsAppConversation[])
      : [];
    return items.sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0));
  };

  const saveWhatsAppConversations = async (list: WhatsAppConversation[]): Promise<void> => {
    const trimmed = [...list]
      .sort((a, b) => (b.lastTimestamp || 0) - (a.lastTimestamp || 0))
      .slice(0, 200)
      .map((conv) => ({
        ...conv,
        messages: (Array.isArray(conv.messages) ? conv.messages : []).slice(-80),
      }));
    await upsertStoreSnapshot('whatsapp_conversations', { items: trimmed });
  };

  const listWhatsAppProofs = async (): Promise<WhatsAppPaymentProof[]> => {
    const snap = await getStoreSnapshot('whatsapp_proofs').catch(() => null);
    const items = snap && Array.isArray((snap as Record<string, unknown>).items)
      ? ((snap as Record<string, unknown>).items as WhatsAppPaymentProof[])
      : [];
    return items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  };

  const saveWhatsAppProofs = async (list: WhatsAppPaymentProof[]): Promise<void> => {
    const trimmed = [...list]
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 150);
    await upsertStoreSnapshot('whatsapp_proofs', { items: trimmed });
  };

  const listWhatsAppCustomers = async (): Promise<WhatsAppCustomerRecord[]> => {
    const snap = await getStoreSnapshot('whatsapp_customers').catch(() => null);
    const items = snap && Array.isArray((snap as Record<string, unknown>).items)
      ? ((snap as Record<string, unknown>).items as WhatsAppCustomerRecord[])
      : [];
    return items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  };

  const saveWhatsAppCustomers = async (list: WhatsAppCustomerRecord[]): Promise<void> => {
    const trimmed = [...list]
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 1000);
    await upsertStoreSnapshot('whatsapp_customers', { items: trimmed });
  };

  const listWhatsAppComplaints = async (): Promise<WhatsAppComplaintTicket[]> => {
    const snap = await getStoreSnapshot('whatsapp_complaints').catch(() => null);
    const items = snap && Array.isArray((snap as Record<string, unknown>).items)
      ? ((snap as Record<string, unknown>).items as WhatsAppComplaintTicket[])
      : [];
    return items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  };

  const saveWhatsAppComplaints = async (list: WhatsAppComplaintTicket[]): Promise<void> => {
    const trimmed = [...list]
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 400);
    await upsertStoreSnapshot('whatsapp_complaints', { items: trimmed });
  };

  const generateComplaintTicketId = (existing: WhatsAppComplaintTicket[]): string => {
    const year = new Date().getFullYear();
    const seq = existing.length + 1;
    const suffix = Math.random().toString(36).slice(2, 4).toUpperCase();
    return `CMP-${year}-${String(seq).padStart(4, '0')}${suffix}`;
  };

  const sendOutboundWhatsAppMessage = async (
    toPhone: string,
    bodyText: string,
    settingsOverride?: WhatsAppSettings
  ): Promise<{ sent: boolean; note: string }> => {
    const cleanTo = normalizeWaPhone(toPhone);
    if (!cleanTo || !/^\d{8,18}$/.test(cleanTo)) {
      return { sent: false, note: 'Nomor tujuan WhatsApp tidak valid.' };
    }
    const settings = settingsOverride || (await getWhatsAppSettings());
    const provider = normalizeGatewayProvider(settings.gatewayProvider);
    const trimmedText = bodyText.slice(0, 4000);

    // Route 1: Open-Source QR REST API Gateways (WAHA, Evolution API, Generic REST)
    if (provider !== 'meta-cloud') {
      const cfg = getGatewayRuntimeConfig(settings);
      if (!cfg.validated) {
        return {
          sent: false,
          note: 'Tersimpan di Inbox (set WHATSAPP_GATEWAY_URL di server untuk kirim via QR Gateway).',
        };
      }
      const endpoints = buildGatewayEndpoints(provider, cfg.validated.url, cfg.sessionName);
      const headers = buildGatewayAuthHeaders(provider, cfg.apiKey);
      let reqBody: Record<string, unknown>;
      if (provider === 'waha') {
        reqBody = {
          session: cfg.sessionName,
          chatId: `${cleanTo}@c.us`,
          text: trimmedText,
        };
      } else if (provider === 'evolution') {
        reqBody = {
          number: cleanTo,
          text: trimmedText,
        };
      } else {
        reqBody = {
          session: cfg.sessionName,
          to: cleanTo,
          text: trimmedText,
        };
      }
      try {
        const apiRes = await withTimeout(
          fetch(endpoints.sendText, {
            method: 'POST',
            headers,
            body: JSON.stringify(reqBody),
          }),
          8_000,
          'wa-gw-send'
        );
        if (!apiRes.ok) {
          return {
            sent: false,
            note: `Gagal kirim via ${provider.toUpperCase()} Gateway (HTTP ${apiRes.status}).`,
          };
        }
        const label =
          provider === 'waha'
            ? 'WAHA QR Gateway'
            : provider === 'evolution'
              ? 'Evolution API Gateway'
              : 'REST QR Gateway';
        return { sent: true, note: `Terkirim via ${label}.` };
      } catch {
        return { sent: false, note: `Koneksi ke ${provider.toUpperCase()} Gateway sedang sibuk.` };
      }
    }

    // Route 2: Optional Meta WhatsApp Business Cloud API
    const token = cleanSecretKey(process.env.WHATSAPP_ACCESS_TOKEN);
    const phoneNumberId = cleanSecretKey(process.env.WHATSAPP_PHONE_NUMBER_ID);
    if (!token || !phoneNumberId) {
      return {
        sent: false,
        note: 'Tersimpan di Inbox WhatsApp Admin (siap dikirim via QR Gateway atau Cloud API).',
      };
    }
    try {
      const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
      const apiRes = await withTimeout(
        fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'text',
            text: { preview_url: true, body: trimmedText },
          }),
        }),
        7_000,
        'wa-send-text'
      );
      if (!apiRes.ok) {
        return { sent: false, note: `Gagal kirim via Cloud API (HTTP ${apiRes.status}).` };
      }
      return { sent: true, note: 'Terkirim via WhatsApp Business Cloud API.' };
    } catch {
      return { sent: false, note: 'Koneksi ke WhatsApp Cloud API sedang sibuk.' };
    }
  };

  const fetchGatewayMediaAsDataUrl = async (
    event: ParsedGatewayInboundEvent,
    cfg: ReturnType<typeof getGatewayRuntimeConfig>
  ): Promise<string | null> => {
    // 1. Prefer inline base64 payload if provided by webhook
    if (event.mediaBase64) {
      const raw = event.mediaBase64.trim();
      const mime = (event.mediaMime || 'image/jpeg').toLowerCase().split(';')[0].trim();
      if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
        const candidate = raw.startsWith('data:')
          ? raw
          : `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${raw.replace(/\s+/g, '')}`;
        const sanitized = sanitizeProofImageDataUrl(candidate);
        if (sanitized) return sanitized;
      }
    }
    // 2. Download media ONLY from the configured gateway origin (strict same-origin pinning)
    if (!event.mediaUrl || !cfg.validated) return null;
    if (!isSameGatewayOrigin(event.mediaUrl, cfg.validated.origin)) return null;
    try {
      const headers = buildGatewayAuthHeaders(cfg.provider, cfg.apiKey);
      delete headers['Content-Type'];
      const binRes = await withTimeout(
        fetch(event.mediaUrl, { headers }),
        8_000,
        'wa-gw-media'
      );
      if (!binRes.ok) return null;
      const arrBuf = await binRes.arrayBuffer();
      if (arrBuf.byteLength === 0 || arrBuf.byteLength > 1_800_000) return null;
      const buf = Buffer.from(arrBuf);
      const detectedMime = detectImageMimeFromMagicBytes(buf);
      if (!detectedMime || !['image/jpeg', 'image/png', 'image/webp'].includes(detectedMime)) {
        return null;
      }
      return `data:${detectedMime};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  };

  const ALLOWED_META_MEDIA_HOSTS = new Set([
    'graph.facebook.com',
    'lookaside.fbsbx.com',
  ]);

  const fetchMetaWhatsAppMediaAsDataUrl = async (mediaId: string): Promise<string | null> => {
    const token = cleanSecretKey(process.env.WHATSAPP_ACCESS_TOKEN);
    if (!token || !/^[A-Za-z0-9_-]{4,128}$/.test(mediaId)) return null;
    try {
      const metaRes = await withTimeout(
        fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(mediaId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        6_000,
        'wa-media-meta'
      );
      if (!metaRes.ok) return null;
      const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
      if (!meta.url || !meta.mime_type) return null;
      const mime = meta.mime_type.toLowerCase().trim();
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
        return null;
      }
      const parsedMediaUrl = new URL(meta.url);
      if (parsedMediaUrl.protocol !== 'https:' || !ALLOWED_META_MEDIA_HOSTS.has(parsedMediaUrl.hostname)) {
        return null;
      }
      const binRes = await withTimeout(
        fetch(parsedMediaUrl.toString(), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        8_000,
        'wa-media-bin'
      );
      if (!binRes.ok) return null;
      const arrBuf = await binRes.arrayBuffer();
      if (arrBuf.byteLength > 1_800_000) return null;
      const b64 = Buffer.from(arrBuf).toString('base64');
      return `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${b64}`;
    } catch {
      return null;
    }
  };

  const generateBalqisWhatsAppReply = async (params: {
    incomingText: string;
    hasProofImage: boolean;
    conversation: WhatsAppConversation;
    publicCatalog: Record<string, unknown> | null;
    settings: WhatsAppSettings;
    baseUrl: string;
  }): Promise<{ replyText: string; actions: WaParsedAction[]; engineProvider?: string; modelUsed?: string }> => {
    const products = extractWaCatalogProducts(params.publicCatalog);
    const couriers = extractWaShippingCouriers(params.publicCatalog);
    const shippingSettings = extractWaShippingSettings(params.publicCatalog);
    const paymentInfo = extractWaPaymentInfo(params.publicCatalog);
    // WhatsApp persona is dedicated as "Bunawan Customer Support" powered primarily by xAI Grok
    const waAiObj =
      params.publicCatalog &&
      typeof params.publicCatalog.aiSettings === 'object' &&
      params.publicCatalog.aiSettings
        ? (params.publicCatalog.aiSettings as Record<string, unknown>)
        : null;
    const waProfile = normalizeAiAgentProfiles(
      waAiObj?.agentProfiles as Record<string, unknown> | undefined
    ).whatsapp;
    const assistantName = waProfile.displayName || 'Bunawan Customer Support';
    const waCharacterPromptBlock = buildAgentCharacterPromptBlock(waProfile);

    // Always confirm saved proof immediately and clearly
    if (params.hasProofImage) {
      const proofReply = buildWhatsAppFallbackReply({
        incomingText: params.incomingText,
        hasProofImage: true,
        assistantName,
        products,
        couriers,
        shippingSettings,
        paymentInfo,
        conversation: params.conversation,
        baseUrl: params.baseUrl,
      });
      return { ...proofReply, engineProvider: 'xAI Grok · Bunawan Customer Support', modelUsed: 'proof-ack' };
    }

    const systemPrompt = buildWhatsAppSystemPrompt({
      assistantName,
      products,
      couriers,
      shippingSettings,
      paymentInfo,
      settings: params.settings,
      conversation: params.conversation,
      baseUrl: params.baseUrl,
      characterPromptBlock: waCharacterPromptBlock,
    });

    const chatMessages = (params.conversation.messages || [])
      .slice(-8)
      .map((m) => ({
        role: (m.sender === 'customer' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: String(m.text || '').slice(0, 1200),
      }))
      .filter((m) => m.text.trim().length > 0);
    if (chatMessages.length === 0) {
      chatMessages.push({
        role: 'user',
        text: params.incomingText.slice(0, 1200),
      });
    }

    // 1. Primary Engine for WhatsApp Bunawan Customer Support: xAI Grok
    const xaiGrokKey =
      cleanSecretKey(process.env.XAI_API_KEY) || cleanSecretKey(process.env.GROK_API_KEY);
    if (xaiGrokKey) {
      const grokRes = await callOpenAiCompatibleChatProvider({
        providerLabel: 'xAI Grok',
        engineTier: 'xai-grok',
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey: xaiGrokKey,
        models: [
          process.env.XAI_MODEL || process.env.GROK_MODEL || '',
          'grok-3-mini-fast',
          'grok-3-fast',
        ],
        maxModels: 2,
        timeoutMs: 8_000,
        systemInstruction: systemPrompt,
        messages: chatMessages,
      }).catch(() => null);
      if (grokRes && grokRes.reply.trim()) {
        const parsed = extractWaActionsFromReply(grokRes.reply.trim());
        return {
          replyText: parsed.cleanText || grokRes.reply.trim(),
          actions: parsed.actions,
          engineProvider: grokRes.engineProvider,
          modelUsed: grokRes.modelUsed,
        };
      }
    }

    // 2. Fallback: OpenRouter.ai
    const openrouterKey = cleanSecretKey(process.env.OPENROUTER_API_KEY);
    if (openrouterKey) {
      const orRes = await callOpenAiCompatibleChatProvider({
        providerLabel: 'OpenRouter',
        engineTier: 'openrouter',
        endpoint: 'https://openrouter.ai/api/v1/chat/completions',
        apiKey: openrouterKey,
        models: [
          process.env.OPENROUTER_MODEL || '',
          'openrouter/free',
          'meta-llama/llama-3.3-70b-instruct:free',
        ],
        maxModels: 2,
        timeoutMs: 7_500,
        systemInstruction: systemPrompt,
        messages: chatMessages,
        extraHeaders: {
          'HTTP-Referer': cleanSecretKey(process.env.APP_URL) || 'https://bunawanatelier.local',
          'X-Title': 'Bunawan Customer Support WhatsApp',
        },
      }).catch(() => null);
      if (orRes && orRes.reply.trim()) {
        const parsed = extractWaActionsFromReply(orRes.reply.trim());
        return {
          replyText: parsed.cleanText || orRes.reply.trim(),
          actions: parsed.actions,
          engineProvider: orRes.engineProvider,
          modelUsed: orRes.modelUsed,
        };
      }
    }

    // 3. Fallback: Google Gemini
    const gemini = getGeminiClient();
    if (gemini && Date.now() >= geminiChatQuotaCooldownUntil) {
      try {
        const recentHistory = chatMessages.map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.text }],
        }));
        const response = await withTimeout(
          gemini.client.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: recentHistory,
            config: {
              systemInstruction: systemPrompt,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          7_500,
          'wa-bunawan-cs-gemini'
        );
        const rawText = (response.text || '').trim();
        if (rawText) {
          const parsed = extractWaActionsFromReply(rawText);
          return {
            replyText: parsed.cleanText || rawText,
            actions: parsed.actions,
            engineProvider: 'Google Gemini (Fallback WA)',
            modelUsed: 'gemini-3.5-flash-lite',
          };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (isGeminiStrictQuotaError(msg)) {
          geminiChatQuotaCooldownUntil = Date.now() + GEMINI_CHAT_QUOTA_COOLDOWN_MS;
        }
      }
    }

    // 4. Fallback: Groq
    const groqKey = cleanSecretKey(process.env.GROQ_API_KEY);
    if (groqKey) {
      const groqRes = await callOpenAiCompatibleChatProvider({
        providerLabel: 'Groq',
        engineTier: 'groq',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: groqKey,
        models: ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile'],
        maxModels: 2,
        timeoutMs: 6_500,
        systemInstruction: systemPrompt,
        messages: chatMessages,
      }).catch(() => null);
      if (groqRes && groqRes.reply.trim()) {
        const parsed = extractWaActionsFromReply(groqRes.reply.trim());
        return {
          replyText: parsed.cleanText || groqRes.reply.trim(),
          actions: parsed.actions,
          engineProvider: groqRes.engineProvider,
          modelUsed: groqRes.modelUsed,
        };
      }
    }

    const fallback = buildWhatsAppFallbackReply({
      incomingText: params.incomingText,
      hasProofImage: false,
      assistantName,
      products,
      couriers,
      shippingSettings,
      paymentInfo,
      conversation: params.conversation,
      baseUrl: params.baseUrl,
    });
    return {
      ...fallback,
      engineProvider: 'Bunawan Customer Support (Mode Cadangan)',
      modelUsed: 'wa-fallback-local',
    };
  };

  const processIncomingWhatsAppEvent = async (params: {
    phone: string;
    customerName?: string;
    text: string;
    proofImageUrl?: string | null;
    proofFileName?: string;
    req?: Request;
    forceAutoReply?: boolean;
  }): Promise<{
    conversation: WhatsAppConversation;
    proof?: WhatsAppPaymentProof;
    createdOrderId?: string;
    complaintTicket?: WhatsAppComplaintTicket;
    customer?: WhatsAppCustomerRecord;
    replyMessage?: WhatsAppMessage;
  }> => {
    const cleanPhone = normalizeWaPhone(params.phone);
    if (!cleanPhone || cleanPhone.length < 8) {
      throw new Error('Nomor WhatsApp pelanggan tidak valid.');
    }

    const [settings, conversations, proofs, customers, complaints, pubSnap] = await Promise.all([
      getWhatsAppSettings(),
      listWhatsAppConversations(),
      listWhatsAppProofs(),
      listWhatsAppCustomers(),
      listWhatsAppComplaints(),
      getCachedPublicCatalogSnapshot(),
    ]);

    const publicCatalog =
      pubSnap && typeof pubSnap === 'object' ? (pubSnap as Record<string, unknown>) : null;
    const baseUrl = resolvePublicBaseUrl(params.req, settings.publicBaseUrl);
    const products = extractWaCatalogProducts(publicCatalog);
    const couriers = extractWaShippingCouriers(publicCatalog);
    const shippingSettings = extractWaShippingSettings(publicCatalog);
    const paymentInfo = extractWaPaymentInfo(publicCatalog);

    const nowTs = Date.now();
    const nowLabel = formatTimeLabelServer();
    const fullNowLabel = `${new Date().toLocaleDateString('id-ID')} · ${nowLabel}`;

    // Upsert customer record in database and preserve customer-confirmed name
    let customer = customers.find((c) => c.phone === cleanPhone);
    const incomingText = params.text.trim();
    const detectedName = extractCustomerNameFromText(incomingText);
    const incomingProfileName = sanitizeCustomerName(params.customerName);
    let customersDirty = false;

    if (!customer) {
      const initialName = detectedName || incomingProfileName || 'Pelanggan WhatsApp';
      customer = {
        phone: cleanPhone,
        name: initialName,
        source: 'whatsapp',
        nameConfirmedByCustomer: Boolean(detectedName),
        totalOrders: 0,
        totalComplaints: 0,
        lastContactAt: fullNowLabel,
        createdAt: fullNowLabel,
        updatedAt: fullNowLabel,
        timestamp: nowTs,
      };
      customers.unshift(customer);
      customersDirty = true;
    } else {
      customer.lastContactAt = fullNowLabel;
      customer.timestamp = nowTs;
      customer.updatedAt = fullNowLabel;
      customersDirty = true;
      if (detectedName && detectedName !== customer.name) {
        customer.name = detectedName;
        customer.nameConfirmedByCustomer = true;
      } else if (!customer.nameConfirmedByCustomer && incomingProfileName && customer.name === 'Pelanggan WhatsApp') {
        customer.name = incomingProfileName;
      }
    }

    let conv = conversations.find((c) => c.phone === cleanPhone);
    if (!conv) {
      conv = {
        phone: cleanPhone,
        customerName: customer.name || 'Pelanggan WhatsApp',
        lastMessagePreview: '',
        lastMessageAt: nowLabel,
        lastTimestamp: nowTs,
        unreadCount: 0,
        balqisPaused: false,
        messages: [],
      };
      conversations.unshift(conv);
    } else {
      // Keep conversation display name synced with saved customer database record
      conv.customerName = customer.name || conv.customerName;
    }

    const complaintCheck = detectComplaintFromText(incomingText);
    const safeImageUrl = params.proofImageUrl ? sanitizeProofImageDataUrl(params.proofImageUrl) : null;
    const isComplaintImage = Boolean(safeImageUrl && complaintCheck.isComplaint);
    const safeProofUrl = safeImageUrl && !isComplaintImage ? safeImageUrl : null;
    let savedProof: WhatsAppPaymentProof | undefined;
    let createdTicket: WhatsAppComplaintTicket | undefined;
    let complaintsDirty = false;

    if (safeProofUrl) {
      const proofOrderId = conv.activeOrderId || `WA-MENUNGGU-${nowTs.toString().slice(-5)}`;
      const draftSubtotal = (conv.draft?.items || []).reduce((s, it) => s + it.price * it.qty, 0);
      const draftTotal = draftSubtotal + (conv.draft?.shippingFee || 0);
      savedProof = {
        id: `PROOF-${nowTs}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        phone: cleanPhone,
        customerName: conv.customerName,
        orderId: proofOrderId,
        amount: draftTotal,
        paymentMethod: conv.draft?.paymentMethod || 'Transfer Bank / QRIS',
        imageUrl: safeProofUrl,
        fileName: (params.proofFileName || 'bukti-bayar-wa.jpg').slice(0, 80),
        note: incomingText.slice(0, 280),
        status: 'menunggu',
        uploadedAt: fullNowLabel,
        timestamp: nowTs,
      };
      proofs.unshift(savedProof);
      await saveWhatsAppProofs(proofs);

      // Attach saved proof reference onto linked OrderRecord if it exists in admin_private
      if (conv.activeOrderId) {
        const privSnap = ((await getStoreSnapshot('admin_private').catch(() => null)) || {}) as Record<string, unknown>;
        const existingOrders = Array.isArray(privSnap.orders)
          ? (privSnap.orders as Array<Record<string, unknown>>)
          : [];
        let changed = false;
        const nextOrders = existingOrders.map((o) => {
          if (String(o.id || '') === conv?.activeOrderId) {
            changed = true;
            return { ...o, proof: savedProof?.id || 'bukti-wa-terupload' };
          }
          return o;
        });
        if (changed) {
          await upsertStoreSnapshot('admin_private', { ...privSnap, orders: nextOrders });
        }
      }

      await appendAdminNotifications([
        {
          id: `notif-wa-proof-${savedProof.id}`,
          type: 'payment',
          title: 'Bukti Bayar WhatsApp Masuk',
          message: `${conv.customerName} (+${cleanPhone}) mengirim bukti pembayaran untuk ${proofOrderId}. Siap divalidasi di tab WhatsApp.`,
          actor: conv.customerName,
          refId: savedProof.id,
          targetTab: 'whatsapp',
        },
      ]);
    }

    const inboundMsg: WhatsAppMessage = {
      id: `WA-IN-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'customer',
      text:
        incomingText ||
        (isComplaintImage
          ? 'Mengirim foto bukti keluhan pelanggan.'
          : safeProofUrl
            ? 'Mengirim foto bukti pembayaran.'
            : ''),
      timestamp: nowTs,
      createdAt: nowLabel,
      mediaUrl: safeImageUrl || undefined,
      mediaKind: safeImageUrl ? 'image' : undefined,
      proofId: savedProof?.id,
      orderId: conv.activeOrderId,
      deliveryStatus: 'received',
    };
    conv.messages.push(inboundMsg);
    conv.lastMessagePreview = inboundMsg.text.slice(0, 110);
    conv.lastMessageAt = nowLabel;
    conv.lastTimestamp = nowTs;
    conv.unreadCount = (conv.unreadCount || 0) + 1;

    let replyMessage: WhatsAppMessage | undefined;
    let createdOrderId: string | undefined;

    if ((settings.autoReplyEnabled || params.forceAutoReply) && !conv.balqisPaused) {
      const generated = await generateBalqisWhatsAppReply({
        incomingText: inboundMsg.text,
        hasProofImage: Boolean(savedProof),
        conversation: conv,
        publicCatalog,
        settings,
        baseUrl,
      });

      const recommendedProducts: WhatsAppProductRecommendation[] = [];
      let extraReceiptText = '';
      const extraBlocks: string[] = [];

      // Guarantee complaint ticket creation even if LLM omits the action tag
      const hasComplaintAction = generated.actions.some((a) => a.type === 'create_complaint');
      if (complaintCheck.isComplaint && !hasComplaintAction) {
        generated.actions.push({
          type: 'create_complaint',
          category: complaintCheck.category,
          priority: complaintCheck.priority,
          subject: complaintCheck.subject,
          description: incomingText.slice(0, 1000),
          orderId: complaintCheck.orderId || conv.activeOrderId,
        });
      }

      // Guarantee customer name persistence if extracted deterministically
      if (detectedName && !generated.actions.some((a) => a.type === 'save_customer')) {
        generated.actions.push({ type: 'save_customer', name: detectedName });
      }

      for (const act of generated.actions) {
        if (act.type === 'save_customer') {
          const cleanName = sanitizeCustomerName(act.name);
          if (cleanName && customer) {
            customer.name = cleanName;
            customer.nameConfirmedByCustomer = true;
            if (act.address) customer.address = act.address.slice(0, 260);
            customer.updatedAt = fullNowLabel;
            conv.customerName = cleanName;
            customersDirty = true;
          }
        } else if (act.type === 'create_complaint') {
          const ticketId = generateComplaintTicketId(complaints);
          const ticket: WhatsAppComplaintTicket = {
            ticketId,
            phone: cleanPhone,
            customerName: customer.name || conv.customerName,
            orderId: act.orderId || conv.activeOrderId,
            category: act.category,
            priority: act.priority,
            subject: act.subject.slice(0, 120),
            description: (act.description || incomingText).slice(0, 1000),
            evidenceUrl: isComplaintImage && safeImageUrl ? safeImageUrl : undefined,
            status: 'baru',
            createdAt: fullNowLabel,
            updatedAt: fullNowLabel,
            timestamp: nowTs,
            history: [
              {
                at: fullNowLabel,
                actor: 'Balqis (WhatsApp)',
                status: 'baru',
                note: 'Tiket keluhan otomatis dibuat dari laporan WhatsApp pelanggan.',
              },
            ],
          };
          complaints.unshift(ticket);
          complaintsDirty = true;
          createdTicket = ticket;
          customer.totalComplaints = (customer.totalComplaints || 0) + 1;
          customer.lastTicketId = ticketId;
          customer.updatedAt = fullNowLabel;
          customersDirty = true;
          inboundMsg.complaintTicketId = ticketId;

          extraBlocks.push(formatComplaintTicketMessage(ticket, 'created'));

          await appendAdminNotifications([
            {
              id: `notif-wa-cmp-${ticketId}`,
              type: 'comment',
              title: `Tiket Komplain Baru (${ticketId})`,
              message: `${ticket.customerName} (+${cleanPhone}): ${ticket.subject} [${ticket.priority.toUpperCase()}]. Perlu diproses, diverifikasi & divalidasi.`,
              actor: ticket.customerName,
              refId: ticketId,
              targetTab: 'whatsapp',
            },
          ]);
        } else if (act.type === 'check_complaint_status') {
          const targetTicket = act.ticketId
            ? complaints.find(
                (t) => t.ticketId.toUpperCase() === act.ticketId!.toUpperCase() && t.phone === cleanPhone
              )
            : complaints.find((t) => t.phone === cleanPhone);
          if (targetTicket) {
            extraBlocks.push(formatComplaintTicketMessage(targetTicket, 'status'));
          } else {
            extraBlocks.push(
              act.ticketId
                ? `Mohon maaf Kak, tiket *${act.ticketId}* tidak ditemukan pada nomor WhatsApp ini. Mohon pastikan kode tiketnya sesuai ya Kak 🙏`
                : `Saat ini belum ada tiket keluhan yang tercatat untuk nomor WhatsApp Kakak.`
            );
          }
        } else if (act.type === 'recommend_products') {
          for (const pid of act.ids) {
            const p = products.find((item) => item.id === pid);
            if (p && !recommendedProducts.some((x) => x.id === p.id)) {
              recommendedProducts.push(toProductRecommendation(p, baseUrl));
            }
          }
        } else if (act.type === 'select_shipping') {
          const found = couriers.find(
            (c) =>
              c.id.toLowerCase() === act.courierId.toLowerCase() ||
              c.name.toLowerCase().includes(act.courierId.toLowerCase())
          );
          if (found) {
            const draftItems = conv.draft?.items || [];
            const sub = draftItems.reduce((s, i) => s + i.price * i.qty, 0);
            conv.draft = {
              items: draftItems,
              ...conv.draft,
              courierId: found.id,
              courierName: `${found.name} (${found.serviceName})`,
              shippingService: found.serviceName,
              shippingFee: computeWaShippingFee(sub, found, shippingSettings),
              updatedAt: new Date().toISOString(),
            };
          }
        } else if (act.type === 'select_payment') {
          conv.draft = {
            items: conv.draft?.items || [],
            ...conv.draft,
            paymentMethod: act.method,
            awaitingProof: true,
            updatedAt: new Date().toISOString(),
          };
        } else if (act.type === 'create_order' && settings.autoCreateOrders) {
          const orderItems: Array<{
            productId: number;
            name: string;
            variant: string;
            price: number;
            qty: number;
          }> = [];
          for (const reqItem of act.items) {
            const prod = products.find((p) => p.id === reqItem.productId);
            if (!prod) continue;
            orderItems.push({
              productId: prod.id,
              name: prod.name,
              variant: reqItem.variant || prod.variants[0] || 'Standard',
              price: prod.price,
              qty: reqItem.qty,
            });
          }
          if (orderItems.length > 0) {
            const subtotal = orderItems.reduce((s, it) => s + it.price * it.qty, 0);
            const selectedCourier =
              couriers.find(
                (c) =>
                  act.courierId &&
                  (c.id.toLowerCase() === act.courierId.toLowerCase() ||
                    c.name.toLowerCase().includes(act.courierId.toLowerCase()))
              ) ||
              couriers.find((c) => c.id === shippingSettings.defaultCourierId) ||
              couriers.find((c) => c.isDefault) ||
              couriers[0];
            const shippingFee = computeWaShippingFee(subtotal, selectedCourier, shippingSettings);
            const total = subtotal + shippingFee;
            const orderId = `WA-${new Date().getFullYear()}-${String(nowTs).slice(-5)}`;
            const payMethod = act.paymentMethod === 'QRIS' ? 'QRIS' : 'Transfer Bank';
            const buyerName = (
              sanitizeCustomerName(act.customerName) ||
              customer.name ||
              conv.customerName ||
              'Pelanggan WhatsApp'
            ).slice(0, 80);
            const buyerAddress = (act.address || conv.draft?.address || customer.address || 'Konfirmasi via WhatsApp').slice(0, 260);

            const newOrderRecord = {
              id: orderId,
              status: 'Booking',
              orderType: 'cart',
              name: buyerName,
              wa: `+${cleanPhone}`,
              email: '',
              address: buyerAddress,
              payment: `${payMethod} (Kasir Non-Tunai WA)`,
              proof: '',
              total,
              items: orderItems.map(
                (it) => `${it.name} (${it.variant}) × ${it.qty} — ${formatRpId(it.price * it.qty)}`
              ),
              createdAt: fullNowLabel,
              shippingCourierId: selectedCourier?.id,
              shippingCourierName: selectedCourier?.name,
              shippingService: selectedCourier?.serviceName,
              shippingFee,
              shippingStatus: 'menunggu',
            };

            const privSnap = ((await getStoreSnapshot('admin_private').catch(() => null)) || {}) as Record<string, unknown>;
            const existingOrders = Array.isArray(privSnap.orders)
              ? (privSnap.orders as Array<Record<string, unknown>>)
              : [];
            await upsertStoreSnapshot('admin_private', {
              ...privSnap,
              orders: [newOrderRecord, ...existingOrders].slice(0, 400),
            });

            createdOrderId = orderId;
            conv.activeOrderId = orderId;
            conv.activeOrderStatus = 'Booking';
            conv.customerName = buyerName;
            customer.name = buyerName;
            if (buyerAddress !== 'Konfirmasi via WhatsApp') customer.address = buyerAddress;
            customer.totalOrders = (customer.totalOrders || 0) + 1;
            customer.lastOrderId = orderId;
            customer.updatedAt = fullNowLabel;
            customersDirty = true;

            conv.draft = {
              items: orderItems,
              customerName: buyerName,
              address: buyerAddress,
              courierId: selectedCourier?.id,
              courierName: selectedCourier ? `${selectedCourier.name} (${selectedCourier.serviceName})` : '-',
              shippingService: selectedCourier?.serviceName,
              shippingFee,
              paymentMethod: payMethod,
              orderId,
              awaitingProof: true,
              updatedAt: new Date().toISOString(),
            };

            extraReceiptText = formatOrderReceiptMessage({
              orderId,
              customerName: buyerName,
              address: buyerAddress,
              items: orderItems,
              subtotal,
              shippingName: selectedCourier ? `${selectedCourier.name} ${selectedCourier.serviceName}` : 'Kurir',
              shippingFee,
              total,
              paymentMethod: payMethod,
              paymentInfo,
              status: 'Booking',
            });

            await appendAdminNotifications([
              {
                id: `notif-wa-order-${orderId}`,
                type: 'order',
                title: 'Pesanan Baru via WhatsApp (Balqis)',
                message: `${buyerName} (+${cleanPhone}) memesan ${orderItems[0].name}${orderItems.length > 1 ? ` +${orderItems.length - 1} item` : ''} — ${formatRpId(total)}. Menunggu upload bukti bayar.`,
                actor: buyerName,
                refId: orderId,
                targetTab: 'whatsapp',
              },
            ]);
          }
        }
      }

      const finalReplyText = [generated.replyText, extraReceiptText, ...extraBlocks]
        .filter(Boolean)
        .join('\n\n');
      const delivery = await sendOutboundWhatsAppMessage(cleanPhone, finalReplyText, settings);
      const replyTs = Date.now();
      replyMessage = {
        id: `WA-OUT-${replyTs}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'balqis',
        text: finalReplyText,
        timestamp: replyTs,
        createdAt: formatTimeLabelServer(),
        orderId: createdOrderId || conv.activeOrderId,
        complaintTicketId: createdTicket?.ticketId,
        recommendedProducts: recommendedProducts.length > 0 ? recommendedProducts : undefined,
        deliveryStatus: delivery.sent ? 'sent' : 'logged',
        deliveryNote: delivery.note,
      };
      conv.messages.push(replyMessage);
      conv.lastMessagePreview = replyMessage.text.slice(0, 110);
      conv.lastMessageAt = replyMessage.createdAt;
      conv.lastTimestamp = replyTs;
    }

    const saves: Array<Promise<unknown>> = [saveWhatsAppConversations(conversations)];
    if (customersDirty) saves.push(saveWhatsAppCustomers(customers));
    if (complaintsDirty) saves.push(saveWhatsAppComplaints(complaints));
    await Promise.all(saves);

    return {
      conversation: conv,
      proof: savedProof,
      createdOrderId,
      complaintTicket: createdTicket,
      customer,
      replyMessage,
    };
  };

  // Public Meta WhatsApp Webhook Verification (GET)
  app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const expected = cleanSecretKey(process.env.WHATSAPP_VERIFY_TOKEN);

    if (!expected || mode !== 'subscribe' || !token) {
      res.sendStatus(403);
      return;
    }
    const tokenBuf = Buffer.from(token);
    const expectedBuf = Buffer.from(expected);
    if (tokenBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(tokenBuf, expectedBuf)) {
      res.sendStatus(403);
      return;
    }
    res.status(200).type('text/plain').send(challenge);
  });

  // Public Meta WhatsApp Incoming Webhook (POST)
  app.post('/api/whatsapp/webhook', async (req: Request, res: Response) => {
    const appSecret = cleanSecretKey(process.env.WHATSAPP_APP_SECRET);
    if (appSecret) {
      const sigHeader = String(req.headers['x-hub-signature-256'] || '');
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (!sigHeader.startsWith('sha256=') || !rawBody) {
        res.sendStatus(403);
        return;
      }
      const expectedSig = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
      const a = Buffer.from(sigHeader);
      const b = Buffer.from(expectedSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.sendStatus(403);
        return;
      }
    }

    // Acknowledge Meta promptly so retries aren't triggered
    const payload = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              from?: string;
              type?: string;
              text?: { body?: string };
              image?: { id?: string; caption?: string };
            }>;
          };
        }>;
      }>;
    };

    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    const jobs: Array<Promise<unknown>> = [];
    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const ch of changes) {
        const val = ch?.value;
        const contacts = Array.isArray(val?.contacts) ? val.contacts : [];
        const messages = Array.isArray(val?.messages) ? val.messages : [];
        for (const msg of messages) {
          const from = normalizeWaPhone(msg?.from);
          if (!from) continue;
          const contact = contacts.find((c) => normalizeWaPhone(c?.wa_id) === from);
          const customerName = contact?.profile?.name || 'Pelanggan WhatsApp';
          if (msg.type === 'text' && msg.text?.body) {
            jobs.push(
              processIncomingWhatsAppEvent({
                phone: from,
                customerName,
                text: msg.text.body,
                req,
              }).catch(() => undefined)
            );
          } else if (msg.type === 'image' && msg.image?.id) {
            jobs.push(
              (async () => {
                const dataUrl = await fetchMetaWhatsAppMediaAsDataUrl(msg.image?.id || '');
                await processIncomingWhatsAppEvent({
                  phone: from,
                  customerName,
                  text: msg.image?.caption || 'Mengirim foto bukti pembayaran.',
                  proofImageUrl: dataUrl,
                  proofFileName: `wa-proof-${msg.image?.id || 'img'}.jpg`,
                  req,
                });
              })().catch(() => undefined)
            );
          }
        }
      }
    }

    if (jobs.length > 0) {
      await Promise.allSettled(jobs);
    }
    res.sendStatus(200);
  });

  // Public Open-Source QR REST Gateway Incoming Webhook (WAHA / Evolution API / Generic REST)
  app.post('/api/whatsapp/gateway-webhook', async (req: Request, res: Response) => {
    const settings = await getWhatsAppSettings();
    const cfg = getGatewayRuntimeConfig(settings);

    if (cfg.webhookSecret) {
      const authHeader = String(req.headers.authorization || '');
      const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const candidateSecret = String(
        req.headers['x-webhook-secret'] ||
          req.headers['x-api-key'] ||
          req.headers.apikey ||
          bearerToken ||
          ''
      ).trim();
      const a = Buffer.from(candidateSecret);
      const b = Buffer.from(cfg.webhookSecret);
      if (!candidateSecret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.sendStatus(403);
        return;
      }
    }

    const events = parseAnyGatewayWebhookPayload(req.body, cfg.provider);
    if (events.length > 0) {
      await Promise.allSettled(
        events.map(async (ev) => {
          const proofImageUrl =
            ev.mediaBase64 || ev.mediaUrl ? await fetchGatewayMediaAsDataUrl(ev, cfg) : null;
          await processIncomingWhatsAppEvent({
            phone: ev.phone,
            customerName: ev.customerName,
            text:
              ev.text || (proofImageUrl ? 'Mengirim foto bukti pembayaran.' : ''),
            proofImageUrl,
            proofFileName: ev.mediaFileName || `wa-proof-${ev.eventSource}.jpg`,
            req,
          });
        })
      );
    }

    res.json({ ok: true, processed: events.length });
  });

  // Protected Admin: Check live QR gateway session status (WAHA / Evolution API / Generic)
  app.get('/api/admin/whatsapp/gateway/status', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const settings = await getWhatsAppSettings();
    const cfg = getGatewayRuntimeConfig(settings);
    const checkedAt = new Date().toISOString();

    if (cfg.provider === 'meta-cloud') {
      const env = getWhatsAppEnvStatus();
      const payload: WhatsAppGatewayStatusPayload = {
        provider: 'meta-cloud',
        sessionName: 'meta-cloud',
        configured: env.cloudApiConfigured,
        state: env.cloudApiConfigured ? 'WORKING' : 'unconfigured',
        qrSupported: false,
        message: env.cloudApiConfigured
          ? 'Meta WhatsApp Business Cloud API siap digunakan.'
          : 'Isi WHATSAPP_ACCESS_TOKEN dan WHATSAPP_PHONE_NUMBER_ID di env server.',
        checkedAt,
      };
      res.json(payload);
      return;
    }

    if (!cfg.validated) {
      const payload: WhatsAppGatewayStatusPayload = {
        provider: cfg.provider,
        sessionName: cfg.sessionName,
        configured: false,
        state: 'unconfigured',
        qrSupported: true,
        message:
          'Atur WHATSAPP_GATEWAY_URL (dan opsional WHATSAPP_GATEWAY_API_KEY) di server env untuk menampilkan QR Code.',
        checkedAt,
      };
      res.json(payload);
      return;
    }

    try {
      const endpoints = buildGatewayEndpoints(cfg.provider, cfg.validated.url, cfg.sessionName);
      const headers = buildGatewayAuthHeaders(cfg.provider, cfg.apiKey);
      const apiRes = await withTimeout(
        fetch(endpoints.status, { method: 'GET', headers }),
        7_000,
        'wa-gw-status'
      );
      if (apiRes.status === 404) {
        res.json({
          provider: cfg.provider,
          sessionName: cfg.sessionName,
          configured: true,
          state: 'STOPPED',
          qrSupported: true,
          message: 'Sesi belum dimulai. Klik "Mulai Sesi & Tampilkan QR".',
          checkedAt,
        } satisfies WhatsAppGatewayStatusPayload);
        return;
      }
      if (!apiRes.ok) {
        res.json({
          provider: cfg.provider,
          sessionName: cfg.sessionName,
          configured: true,
          state: 'FAILED',
          qrSupported: true,
          message: `Gateway merespon HTTP ${apiRes.status}. Pastikan API key & nama sesi sesuai.`,
          checkedAt,
        } satisfies WhatsAppGatewayStatusPayload);
        return;
      }
      const data = await apiRes.json().catch(() => ({}));
      const norm = normalizeGatewaySessionState(cfg.provider, data);
      res.json({
        provider: cfg.provider,
        sessionName: cfg.sessionName,
        configured: true,
        state: norm.state,
        connectedPhone: norm.connectedPhone,
        connectedName: norm.connectedName,
        message: norm.message,
        qrSupported: true,
        checkedAt,
      } satisfies WhatsAppGatewayStatusPayload);
    } catch {
      res.json({
        provider: cfg.provider,
        sessionName: cfg.sessionName,
        configured: true,
        state: 'FAILED',
        qrSupported: true,
        message: 'Tidak dapat terhubung ke gateway QR saat ini. Periksa URL & status server gateway.',
        checkedAt,
      } satisfies WhatsAppGatewayStatusPayload);
    }
  });

  // Protected Admin: Start/create QR session on open-source gateway
  app.post('/api/admin/whatsapp/gateway/start', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const settings = await getWhatsAppSettings();
    const cfg = getGatewayRuntimeConfig(settings);
    if (cfg.provider === 'meta-cloud') {
      res.status(400).json({ error: 'Meta Cloud API tidak memakai sesi QR code.' });
      return;
    }
    if (!cfg.validated) {
      res.status(400).json({
        error: 'WHATSAPP_GATEWAY_URL belum diatur di environment server.',
      });
      return;
    }

    const baseUrl = resolvePublicBaseUrl(req, settings.publicBaseUrl);
    const webhookUrl = baseUrl ? `${baseUrl}/api/whatsapp/gateway-webhook` : '';
    const endpoints = buildGatewayEndpoints(cfg.provider, cfg.validated.url, cfg.sessionName);
    const headers = buildGatewayAuthHeaders(cfg.provider, cfg.apiKey);

    try {
      if (cfg.provider === 'waha') {
        const wahaBody: Record<string, unknown> = {
          name: cfg.sessionName,
          config: webhookUrl
            ? {
                webhooks: [
                  {
                    url: webhookUrl,
                    events: ['message'],
                    ...(cfg.webhookSecret
                      ? {
                          customHeaders: [
                            { name: 'X-Webhook-Secret', value: cfg.webhookSecret },
                          ],
                        }
                      : {}),
                  },
                ],
              }
            : undefined,
        };
        const apiRes = await withTimeout(
          fetch(endpoints.start, {
            method: 'POST',
            headers,
            body: JSON.stringify(wahaBody),
          }),
          10_000,
          'wa-gw-start-waha'
        );
        const data = await apiRes.json().catch(() => ({}));
        if (!apiRes.ok && apiRes.status !== 409 && apiRes.status !== 422) {
          res.status(502).json({ error: `Gagal memulai sesi WAHA (HTTP ${apiRes.status}).` });
          return;
        }
        const norm = normalizeGatewaySessionState('waha', data);
        res.json({
          provider: 'waha',
          sessionName: cfg.sessionName,
          configured: true,
          state: norm.state === 'STOPPED' ? 'STARTING' : norm.state,
          connectedPhone: norm.connectedPhone,
          connectedName: norm.connectedName,
          qrSupported: true,
          checkedAt: new Date().toISOString(),
        } satisfies WhatsAppGatewayStatusPayload);
        return;
      }

      if (cfg.provider === 'evolution') {
        const createEndpoint = (endpoints as { create?: string }).create || endpoints.start;
        // Attempt instance create first (403/409 means instance already exists)
        await withTimeout(
          fetch(createEndpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              instanceName: cfg.sessionName,
              qrcode: true,
              integration: 'WHATSAPP-BAILEYS',
              ...(webhookUrl
                ? {
                    webhook: {
                      url: webhookUrl,
                      byEvents: false,
                      base64: true,
                      events: ['MESSAGES_UPSERT'],
                      ...(cfg.webhookSecret
                        ? { headers: { 'x-webhook-secret': cfg.webhookSecret } }
                        : {}),
                    },
                  }
                : {}),
            }),
          }),
          10_000,
          'wa-gw-evo-create'
        ).catch(() => null);

        const connectRes = await withTimeout(
          fetch(endpoints.start, { method: 'GET', headers }),
          10_000,
          'wa-gw-evo-connect'
        );
        const data = await connectRes.json().catch(() => ({}));
        const qr = extractQrFromGatewayJson(data);
        const norm = normalizeGatewaySessionState('evolution', data);
        res.json({
          provider: 'evolution',
          sessionName: cfg.sessionName,
          configured: true,
          state: qr.qrDataUrl ? 'SCAN_QR_CODE' : norm.state === 'STOPPED' ? 'STARTING' : norm.state,
          connectedPhone: norm.connectedPhone,
          connectedName: norm.connectedName,
          qrDataUrl: qr.qrDataUrl || undefined,
          pairingCode: qr.pairingCode,
          qrSupported: true,
          checkedAt: new Date().toISOString(),
        });
        return;
      }

      // Generic REST QR Gateway
      const genRes = await withTimeout(
        fetch(endpoints.start, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            session: cfg.sessionName,
            webhookUrl: webhookUrl || undefined,
          }),
        }),
        10_000,
        'wa-gw-gen-start'
      );
      if (!genRes.ok) {
        res.status(502).json({ error: `Gagal memulai sesi gateway (HTTP ${genRes.status}).` });
        return;
      }
      const data = await genRes.json().catch(() => ({}));
      const qr = extractQrFromGatewayJson(data);
      const norm = normalizeGatewaySessionState('generic', data);
      res.json({
        provider: 'generic',
        sessionName: cfg.sessionName,
        configured: true,
        state: qr.qrDataUrl ? 'SCAN_QR_CODE' : norm.state === 'STOPPED' ? 'STARTING' : norm.state,
        connectedPhone: norm.connectedPhone,
        connectedName: norm.connectedName,
        qrDataUrl: qr.qrDataUrl || undefined,
        qrSupported: true,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      res.status(502).json({
        error: 'Tidak dapat menghubungi server gateway WhatsApp QR. Pastikan gateway sedang berjalan.',
      });
    }
  });

  // Protected Admin: Fetch live QR code image from open-source gateway
  app.get('/api/admin/whatsapp/gateway/qr', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const settings = await getWhatsAppSettings();
    const cfg = getGatewayRuntimeConfig(settings);
    if (cfg.provider === 'meta-cloud' || !cfg.validated) {
      res.status(400).json({ error: 'QR Gateway belum dikonfigurasi di server env.' });
      return;
    }

    try {
      const endpoints = buildGatewayEndpoints(cfg.provider, cfg.validated.url, cfg.sessionName);
      const headers = buildGatewayAuthHeaders(cfg.provider, cfg.apiKey);
      delete headers['Content-Type'];
      const apiRes = await withTimeout(
        fetch(endpoints.qr, { method: 'GET', headers }),
        9_000,
        'wa-gw-qr'
      );
      if (!apiRes.ok) {
        res.status(apiRes.status === 404 ? 404 : 502).json({
          error:
            apiRes.status === 404
              ? 'QR belum siap. Klik "Mulai Sesi & Tampilkan QR" terlebih dahulu.'
              : `Gagal mengambil QR dari gateway (HTTP ${apiRes.status}).`,
        });
        return;
      }
      const contentType = String(apiRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.startsWith('image/')) {
        const arrBuf = await apiRes.arrayBuffer();
        if (arrBuf.byteLength === 0 || arrBuf.byteLength > 1_200_000) {
          res.status(502).json({ error: 'Ukuran gambar QR tidak valid.' });
          return;
        }
        const buf = Buffer.from(arrBuf);
        const detected = detectImageMimeFromMagicBytes(buf);
        if (!detected || !['image/png', 'image/jpeg', 'image/webp'].includes(detected)) {
          res.status(502).json({ error: 'Format gambar QR dari gateway tidak didukung.' });
          return;
        }
        res.json({
          qrDataUrl: `data:${detected};base64,${buf.toString('base64')}`,
          provider: cfg.provider,
          sessionName: cfg.sessionName,
        });
        return;
      }

      const json = await apiRes.json().catch(() => ({}));
      const extracted = extractQrFromGatewayJson(json);
      if (!extracted.qrDataUrl) {
        const rawFallback =
          typeof json === 'string' ? normalizeGatewayQrPayload(json) : null;
        if (rawFallback) {
          res.json({
            qrDataUrl: rawFallback,
            provider: cfg.provider,
            sessionName: cfg.sessionName,
          });
          return;
        }
        res.status(404).json({
          error: 'QR code belum tersedia atau sesi WhatsApp sudah terhubung.',
        });
        return;
      }
      res.json({
        qrDataUrl: extracted.qrDataUrl,
        pairingCode: extracted.pairingCode,
        provider: cfg.provider,
        sessionName: cfg.sessionName,
      });
    } catch {
      res.status(502).json({ error: 'Koneksi pengambilan QR code sedang sibuk.' });
    }
  });

  // Protected Admin: Logout / disconnect WhatsApp QR session
  app.post('/api/admin/whatsapp/gateway/logout', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const settings = await getWhatsAppSettings();
    const cfg = getGatewayRuntimeConfig(settings);
    if (cfg.provider === 'meta-cloud' || !cfg.validated) {
      res.status(400).json({ error: 'QR Gateway belum dikonfigurasi.' });
      return;
    }
    const endpoints = buildGatewayEndpoints(cfg.provider, cfg.validated.url, cfg.sessionName);
    const headers = buildGatewayAuthHeaders(cfg.provider, cfg.apiKey);
    try {
      const apiRes = await withTimeout(
        cfg.provider === 'evolution'
          ? fetch(endpoints.logout, { method: 'DELETE', headers })
          : fetch(endpoints.logout, {
              method: 'POST',
              headers,
              body: JSON.stringify({ name: cfg.sessionName, session: cfg.sessionName }),
            }),
        8_000,
        'wa-gw-logout'
      );
      if (!apiRes.ok && apiRes.status !== 404) {
        res.status(502).json({ error: `Gagal memutuskan sesi (HTTP ${apiRes.status}).` });
        return;
      }
      res.json({ ok: true, state: 'STOPPED' });
    } catch {
      res.status(502).json({ error: 'Gagal menghubungi gateway saat logout.' });
    }
  });

  // Admin: Get full WhatsApp state (settings, env flags only, threads, proofs, catalog helpers)
  app.get('/api/admin/whatsapp/state', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const [settings, conversations, proofs, customers, complaints, pubSnap] = await Promise.all([
      getWhatsAppSettings(),
      listWhatsAppConversations(),
      listWhatsAppProofs(),
      listWhatsAppCustomers(),
      listWhatsAppComplaints(),
      getCachedPublicCatalogSnapshot(),
    ]);
    const publicCatalog =
      pubSnap && typeof pubSnap === 'object' ? (pubSnap as Record<string, unknown>) : null;
    const baseUrl = resolvePublicBaseUrl(req, settings.publicBaseUrl);
    const products = extractWaCatalogProducts(publicCatalog).slice(0, 40).map((p) =>
      toProductRecommendation(p, baseUrl)
    );
    const couriers = extractWaShippingCouriers(publicCatalog);
    const paymentInfo = extractWaPaymentInfo(publicCatalog);
    res.json({
      settings,
      envStatus: getWhatsAppEnvStatus(),
      webhookUrl: `${baseUrl || ''}/api/whatsapp/webhook`,
      gatewayWebhookUrl: `${baseUrl || ''}/api/whatsapp/gateway-webhook`,
      resolvedBaseUrl: baseUrl,
      conversations,
      proofs,
      customers,
      complaints,
      complaintReport: computeComplaintReportSummary(complaints),
      products,
      couriers,
      paymentInfo,
    });
  });

  // Admin: Customer Database CRUD
  app.get('/api/admin/whatsapp/customers', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses database pelanggan tidak diizinkan.' });
      return;
    }
    const customers = await listWhatsAppCustomers();
    res.json({ customers });
  });

  app.post('/api/admin/whatsapp/customers', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses database pelanggan tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: string;
      name?: string;
      address?: string;
      notes?: string;
    };
    const phone = normalizeWaPhone(body.phone);
    const safeName = sanitizeCustomerName(body.name);
    if (!phone || phone.length < 8) {
      res.status(400).json({ error: 'Nomor WhatsApp pelanggan tidak valid.' });
      return;
    }
    if (!safeName) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi (2-60 karakter).' });
      return;
    }
    const [customers, conversations] = await Promise.all([
      listWhatsAppCustomers(),
      listWhatsAppConversations(),
    ]);
    const nowTs = Date.now();
    const nowLabel = `${new Date().toLocaleDateString('id-ID')} · ${formatTimeLabelServer()}`;
    let record = customers.find((c) => c.phone === phone);
    if (record) {
      record.name = safeName;
      record.nameConfirmedByCustomer = true;
      record.address = typeof body.address === 'string' ? body.address.trim().slice(0, 260) : record.address;
      record.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : record.notes;
      record.updatedAt = nowLabel;
      record.timestamp = nowTs;
    } else {
      record = {
        phone,
        name: safeName,
        source: 'admin',
        nameConfirmedByCustomer: true,
        address: typeof body.address === 'string' ? body.address.trim().slice(0, 260) : undefined,
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : undefined,
        totalOrders: 0,
        totalComplaints: 0,
        lastContactAt: nowLabel,
        createdAt: nowLabel,
        updatedAt: nowLabel,
        timestamp: nowTs,
      };
      customers.unshift(record);
    }
    const conv = conversations.find((c) => c.phone === phone);
    if (conv) {
      conv.customerName = safeName;
      await saveWhatsAppConversations(conversations);
    }
    await saveWhatsAppCustomers(customers);
    res.json({ customer: record });
  });

  app.put('/api/admin/whatsapp/customers/:phone', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses database pelanggan tidak diizinkan.' });
      return;
    }
    const phone = normalizeWaPhone(req.params.phone);
    const body = (req.body || {}) as { name?: string; address?: string; notes?: string };
    const safeName = typeof body.name === 'string' ? sanitizeCustomerName(body.name) : null;
    if (!phone || !safeName) {
      res.status(400).json({ error: 'Nomor dan nama pelanggan wajib valid.' });
      return;
    }
    const [customers, conversations] = await Promise.all([
      listWhatsAppCustomers(),
      listWhatsAppConversations(),
    ]);
    const record = customers.find((c) => c.phone === phone);
    if (!record) {
      res.status(404).json({ error: 'Data pelanggan tidak ditemukan.' });
      return;
    }
    record.name = safeName;
    record.nameConfirmedByCustomer = true;
    record.address = typeof body.address === 'string' ? body.address.trim().slice(0, 260) : record.address;
    record.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : record.notes;
    record.updatedAt = `${new Date().toLocaleDateString('id-ID')} · ${formatTimeLabelServer()}`;
    record.timestamp = Date.now();
    const conv = conversations.find((c) => c.phone === phone);
    if (conv) {
      conv.customerName = safeName;
      await saveWhatsAppConversations(conversations);
    }
    await saveWhatsAppCustomers(customers);
    res.json({ customer: record });
  });

  app.delete('/api/admin/whatsapp/customers/:phone', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses database pelanggan tidak diizinkan.' });
      return;
    }
    const phone = normalizeWaPhone(req.params.phone);
    const customers = await listWhatsAppCustomers();
    await saveWhatsAppCustomers(customers.filter((c) => c.phone !== phone));
    res.json({ ok: true });
  });

  // Admin: Complaint Tickets & Reports
  app.get('/api/admin/whatsapp/complaints', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul komplain tidak diizinkan.' });
      return;
    }
    const complaints = await listWhatsAppComplaints();
    res.json({
      complaints,
      report: computeComplaintReportSummary(complaints),
    });
  });

  app.post('/api/admin/whatsapp/complaints', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul komplain tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: string;
      customerName?: string;
      orderId?: string;
      category?: string;
      priority?: string;
      subject?: string;
      description?: string;
      notifyWhatsApp?: boolean;
    };
    const phone = normalizeWaPhone(body.phone);
    const subject = String(body.subject || '').trim().slice(0, 120);
    const description = String(body.description || subject).trim().slice(0, 1000);
    if (!phone || phone.length < 8 || !subject) {
      res.status(400).json({ error: 'Nomor WhatsApp dan ringkasan keluhan wajib diisi.' });
      return;
    }
    const catRaw = String(body.category || 'lainnya').toLowerCase();
    const category: WhatsAppComplaintCategory =
      catRaw === 'produk' || catRaw === 'pengiriman' || catRaw === 'pembayaran' || catRaw === 'pelayanan'
        ? catRaw
        : 'lainnya';
    const prioRaw = String(body.priority || 'sedang').toLowerCase();
    const priority: WhatsAppComplaintPriority =
      prioRaw === 'tinggi' || prioRaw === 'rendah' ? prioRaw : 'sedang';

    const [complaints, customers, conversations] = await Promise.all([
      listWhatsAppComplaints(),
      listWhatsAppCustomers(),
      listWhatsAppConversations(),
    ]);
    const nowTs = Date.now();
    const nowLabel = `${new Date().toLocaleDateString('id-ID')} · ${formatTimeLabelServer()}`;
    let customer = customers.find((c) => c.phone === phone);
    const safeName = sanitizeCustomerName(body.customerName) || customer?.name || 'Pelanggan WhatsApp';
    if (!customer) {
      customer = {
        phone,
        name: safeName,
        source: 'admin',
        nameConfirmedByCustomer: Boolean(sanitizeCustomerName(body.customerName)),
        totalOrders: 0,
        totalComplaints: 1,
        lastContactAt: nowLabel,
        createdAt: nowLabel,
        updatedAt: nowLabel,
        timestamp: nowTs,
      };
      customers.unshift(customer);
    } else {
      customer.totalComplaints = (customer.totalComplaints || 0) + 1;
      customer.updatedAt = nowLabel;
      customer.timestamp = nowTs;
    }
    const ticketId = generateComplaintTicketId(complaints);
    const ticket: WhatsAppComplaintTicket = {
      ticketId,
      phone,
      customerName: customer.name,
      orderId: typeof body.orderId === 'string' && body.orderId.trim() ? body.orderId.trim().slice(0, 40) : undefined,
      category,
      priority,
      subject,
      description,
      status: 'baru',
      createdAt: nowLabel,
      updatedAt: nowLabel,
      timestamp: nowTs,
      history: [
        {
          at: nowLabel,
          actor: adminSession.displayName,
          status: 'baru',
          note: 'Tiket keluhan dicatat manual melalui panel Admin.',
        },
      ],
    };
    customer.lastTicketId = ticketId;
    complaints.unshift(ticket);
    await Promise.all([saveWhatsAppComplaints(complaints), saveWhatsAppCustomers(customers)]);

    if (body.notifyWhatsApp !== false) {
      const msgText = formatComplaintTicketMessage(ticket, 'created');
      const delivery = await sendOutboundWhatsAppMessage(phone, msgText);
      const conv = conversations.find((c) => c.phone === phone);
      if (conv) {
        conv.messages.push({
          id: `WA-CMP-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'balqis',
          text: msgText,
          timestamp: nowTs,
          createdAt: formatTimeLabelServer(),
          complaintTicketId: ticketId,
          deliveryStatus: delivery.sent ? 'sent' : 'logged',
          deliveryNote: delivery.note,
        });
        conv.lastMessagePreview = `Tiket keluhan dibuat: ${ticketId}`;
        conv.lastMessageAt = formatTimeLabelServer();
        conv.lastTimestamp = nowTs;
        await saveWhatsAppConversations(conversations);
      }
    }

    res.json({ ticket, report: computeComplaintReportSummary(complaints) });
  });

  app.post('/api/admin/whatsapp/complaints/:ticketId/transition', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul komplain tidak diizinkan.' });
      return;
    }
    const ticketId = String(req.params.ticketId || '').trim().toUpperCase();
    const body = (req.body || {}) as {
      status?: WhatsAppComplaintStatus;
      note?: string;
      resolutionSummary?: string;
      notifyWhatsApp?: boolean;
    };
    const allowedStatuses = new Set<WhatsAppComplaintStatus>([
      'diproses',
      'terverifikasi',
      'selesai',
      'ditolak',
    ]);
    const nextStatus = body.status;
    if (!nextStatus || !allowedStatuses.has(nextStatus)) {
      res.status(400).json({ error: 'Status proses tiket komplain tidak valid.' });
      return;
    }
    const [complaints, conversations] = await Promise.all([
      listWhatsAppComplaints(),
      listWhatsAppConversations(),
    ]);
    const ticket = complaints.find((t) => t.ticketId.toUpperCase() === ticketId);
    if (!ticket) {
      res.status(404).json({ error: 'Tiket komplain tidak ditemukan.' });
      return;
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';
    const resolution =
      typeof body.resolutionSummary === 'string'
        ? body.resolutionSummary.trim().slice(0, 500)
        : '';
    const nowTs = Date.now();
    const nowLabel = `${new Date().toLocaleDateString('id-ID')} · ${formatTimeLabelServer()}`;

    ticket.status = nextStatus;
    ticket.updatedAt = nowLabel;
    if (nextStatus === 'terverifikasi') {
      ticket.verifiedBy = adminSession.displayName;
      ticket.verifiedAt = nowLabel;
      if (note) ticket.verificationNote = note;
    } else if (nextStatus === 'selesai' || nextStatus === 'ditolak') {
      ticket.validatedBy = adminSession.displayName;
      ticket.validatedAt = nowLabel;
      if (note) ticket.validationNote = note;
      if (resolution) ticket.resolutionSummary = resolution;
    } else if (nextStatus === 'diproses' && note) {
      ticket.verificationNote = note;
    }
    ticket.history = Array.isArray(ticket.history) ? ticket.history : [];
    ticket.history.push({
      at: nowLabel,
      actor: adminSession.displayName,
      status: nextStatus,
      note:
        resolution ||
        note ||
        `Status tiket diperbarui menjadi ${nextStatus.toUpperCase()} oleh ${adminSession.displayName}.`,
    });

    await saveWhatsAppComplaints(complaints);

    let updatedConv: WhatsAppConversation | undefined;
    if (body.notifyWhatsApp !== false) {
      const msgText = formatComplaintTicketMessage(ticket, 'updated');
      const delivery = await sendOutboundWhatsAppMessage(ticket.phone, msgText);
      const conv = conversations.find((c) => c.phone === ticket.phone);
      if (conv) {
        conv.messages.push({
          id: `WA-CMPU-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'balqis',
          text: msgText,
          timestamp: nowTs,
          createdAt: formatTimeLabelServer(),
          complaintTicketId: ticket.ticketId,
          deliveryStatus: delivery.sent ? 'sent' : 'logged',
          deliveryNote: delivery.note,
        });
        conv.lastMessagePreview = `Tiket ${ticket.ticketId}: ${nextStatus.toUpperCase()}`;
        conv.lastMessageAt = formatTimeLabelServer();
        conv.lastTimestamp = nowTs;
        await saveWhatsAppConversations(conversations);
        updatedConv = conv;
      }
    }

    res.json({
      ticket,
      report: computeComplaintReportSummary(complaints),
      conversation: updatedConv,
    });
  });

  // Admin: Update WhatsApp settings (auto-reply toggle, business phone, base URL, welcome note)
  app.put('/api/admin/whatsapp/settings', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as Partial<WhatsAppSettings>;
    const current = await getWhatsAppSettings();
    const next: WhatsAppSettings = {
      autoReplyEnabled:
        typeof body.autoReplyEnabled === 'boolean'
          ? body.autoReplyEnabled
          : current.autoReplyEnabled,
      nonCashOnly: true,
      requireProofBeforeValidate:
        typeof body.requireProofBeforeValidate === 'boolean'
          ? body.requireProofBeforeValidate
          : current.requireProofBeforeValidate,
      autoCreateOrders:
        typeof body.autoCreateOrders === 'boolean'
          ? body.autoCreateOrders
          : current.autoCreateOrders,
      businessPhone:
        typeof body.businessPhone === 'string'
          ? normalizeWaPhone(body.businessPhone)
          : current.businessPhone,
      publicBaseUrl:
        typeof body.publicBaseUrl === 'string'
          ? sanitizePublicBaseUrl(body.publicBaseUrl, '')
          : current.publicBaseUrl,
      welcomeNote:
        typeof body.welcomeNote === 'string' && body.welcomeNote.trim()
          ? body.welcomeNote.trim().slice(0, 600)
          : current.welcomeNote,
      gatewayProvider:
        typeof body.gatewayProvider === 'string'
          ? normalizeGatewayProvider(body.gatewayProvider)
          : normalizeGatewayProvider(current.gatewayProvider),
      gatewaySessionName:
        typeof body.gatewaySessionName === 'string'
          ? sanitizeGatewaySessionName(body.gatewaySessionName, current.gatewaySessionName || 'default')
          : sanitizeGatewaySessionName(current.gatewaySessionName, 'default'),
      updatedAt: new Date().toISOString(),
    };
    await saveWhatsAppSettings(next);
    res.json({ settings: next });
  });

  // Admin: Manual reply or toggle Balqis pause / mark read on a conversation
  app.post('/api/admin/whatsapp/conversations/:phone/reply', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const phone = normalizeWaPhone(req.params.phone);
    if (!phone) {
      res.status(400).json({ error: 'Nomor WhatsApp tidak valid.' });
      return;
    }
    const body = (req.body || {}) as {
      text?: string;
      balqisPaused?: boolean;
      markRead?: boolean;
      sendAs?: 'admin' | 'balqis';
    };
    const conversations = await listWhatsAppConversations();
    const conv = conversations.find((c) => c.phone === phone);
    if (!conv) {
      res.status(404).json({ error: 'Percakapan WhatsApp tidak ditemukan.' });
      return;
    }
    if (typeof body.balqisPaused === 'boolean') {
      conv.balqisPaused = body.balqisPaused;
    }
    if (body.markRead) {
      conv.unreadCount = 0;
    }
    const cleanText = typeof body.text === 'string' ? body.text.trim().slice(0, 2500) : '';
    if (cleanText) {
      const delivery = await sendOutboundWhatsAppMessage(phone, cleanText);
      const nowTs = Date.now();
      const msg: WhatsAppMessage = {
        id: `WA-ADM-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
        sender: body.sendAs === 'balqis' ? 'balqis' : 'admin',
        text: cleanText,
        timestamp: nowTs,
        createdAt: formatTimeLabelServer(),
        orderId: conv.activeOrderId,
        deliveryStatus: delivery.sent ? 'sent' : 'logged',
        deliveryNote: delivery.note,
      };
      conv.messages.push(msg);
      conv.lastMessagePreview = cleanText.slice(0, 110);
      conv.lastMessageAt = msg.createdAt;
      conv.lastTimestamp = nowTs;
      conv.unreadCount = 0;
    }
    await saveWhatsAppConversations(conversations);
    res.json({ conversation: conv });
  });

  // Admin: Send product recommendation + clickable link into a WhatsApp conversation
  app.post('/api/admin/whatsapp/conversations/:phone/send-product', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const phone = normalizeWaPhone(req.params.phone);
    const productId = Number((req.body as { productId?: unknown })?.productId);
    if (!phone || !Number.isFinite(productId)) {
      res.status(400).json({ error: 'Nomor WhatsApp dan ID produk wajib valid.' });
      return;
    }
    const [settings, conversations, pubSnap] = await Promise.all([
      getWhatsAppSettings(),
      listWhatsAppConversations(),
      getCachedPublicCatalogSnapshot(),
    ]);
    const conv = conversations.find((c) => c.phone === phone);
    if (!conv) {
      res.status(404).json({ error: 'Percakapan WhatsApp tidak ditemukan.' });
      return;
    }
    const publicCatalog =
      pubSnap && typeof pubSnap === 'object' ? (pubSnap as Record<string, unknown>) : null;
    const prod = extractWaCatalogProducts(publicCatalog).find((p) => p.id === productId);
    if (!prod) {
      res.status(404).json({ error: 'Produk tidak ditemukan atau nonaktif.' });
      return;
    }
    const baseUrl = resolvePublicBaseUrl(req, settings.publicBaseUrl);
    const rec = toProductRecommendation(prod, baseUrl);
    const link = buildProductDeepLink(prod.id, baseUrl);
    const text = [
      `Rekomendasi pilihan untuk Kak ${conv.customerName} ✨`,
      `*${prod.name}* — ${formatRpId(prod.price)}`,
      `Status: ${prod.availability === 'preorder' ? 'Pre-Order' : prod.stock > 0 ? `Ready (${prod.stock})` : 'Stok Habis'}`,
      prod.material ? `Bahan: ${prod.material}` : '',
      `Lihat detail & pesan langsung di sini: ${link}`,
    ]
      .filter(Boolean)
      .join('\n');
    const delivery = await sendOutboundWhatsAppMessage(phone, text, settings);
    const nowTs = Date.now();
    conv.messages.push({
      id: `WA-PRD-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'balqis',
      text,
      timestamp: nowTs,
      createdAt: formatTimeLabelServer(),
      recommendedProducts: [rec],
      deliveryStatus: delivery.sent ? 'sent' : 'logged',
      deliveryNote: delivery.note,
    });
    conv.lastMessagePreview = `Rekomendasi: ${prod.name}`;
    conv.lastMessageAt = formatTimeLabelServer();
    conv.lastTimestamp = nowTs;
    await saveWhatsAppConversations(conversations);
    res.json({ conversation: conv });
  });

  // Admin: Delete a conversation thread
  app.delete('/api/admin/whatsapp/conversations/:phone', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const phone = normalizeWaPhone(req.params.phone);
    const conversations = await listWhatsAppConversations();
    await saveWhatsAppConversations(conversations.filter((c) => c.phone !== phone));
    res.json({ ok: true });
  });

  // Admin: Simulate/Process an incoming customer WhatsApp message (text and/or payment proof image)
  app.post('/api/admin/whatsapp/simulate-inbound', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const body = (req.body || {}) as {
      phone?: string;
      customerName?: string;
      text?: string;
      proofImageUrl?: string;
      proofFileName?: string;
    };
    const phone = normalizeWaPhone(body.phone);
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
    const hasProof = Boolean(body.proofImageUrl && sanitizeProofImageDataUrl(body.proofImageUrl));
    if (!phone || phone.length < 8) {
      res.status(400).json({ error: 'Masukkan nomor WhatsApp pelanggan yang valid (contoh: 081234567890).' });
      return;
    }
    if (!text && !hasProof) {
      res.status(400).json({ error: 'Tulis pesan pelanggan atau lampirkan foto bukti bayar.' });
      return;
    }
    try {
      const result = await processIncomingWhatsAppEvent({
        phone,
        customerName: typeof body.customerName === 'string' ? body.customerName.trim() : undefined,
        text: text || 'Berikut foto bukti pembayaran saya ya Kak.',
        proofImageUrl: body.proofImageUrl || null,
        proofFileName: typeof body.proofFileName === 'string' ? body.proofFileName : undefined,
        req,
        forceAutoReply: true,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memproses pesan WhatsApp.',
      });
    }
  });

  // Admin: Validate or reject saved payment proof (syncs OrderRecord status to Lunas!)
  app.post('/api/admin/whatsapp/proofs/:proofId/validate', async (req: Request, res: Response) => {
    const adminSession = await verifyAdminAuthHeader(req.headers.authorization);
    if (!adminSession) {
      res.status(401).json({ error: 'Sesi admin tidak valid.' });
      return;
    }
    if (!canAccessWhatsAppTab(adminSession)) {
      res.status(403).json({ error: 'Akses modul WhatsApp tidak diizinkan.' });
      return;
    }
    const proofId = String(req.params.proofId || '').trim();
    const body = (req.body || {}) as {
      decision?: 'valid' | 'ditolak';
      rejectionReason?: string;
    };
    const decision = body.decision === 'ditolak' ? 'ditolak' : 'valid';
    const [proofs, conversations] = await Promise.all([
      listWhatsAppProofs(),
      listWhatsAppConversations(),
    ]);
    const proof = proofs.find((p) => p.id === proofId);
    if (!proof) {
      res.status(404).json({ error: 'Bukti pembayaran tidak ditemukan.' });
      return;
    }
    const nowLabel = `${new Date().toLocaleDateString('id-ID')} · ${formatTimeLabelServer()}`;
    proof.status = decision;
    proof.validatedAt = nowLabel;
    proof.validatedBy = adminSession.displayName;
    proof.rejectionReason =
      decision === 'ditolak'
        ? String(body.rejectionReason || 'Foto bukti bayar kurang jelas atau nominal belum sesuai.').slice(0, 260)
        : undefined;
    await saveWhatsAppProofs(proofs);

    // Sync OrderRecord status in admin_private if linked
    let receiptText = '';
    if (decision === 'valid') {
      const privSnap = ((await getStoreSnapshot('admin_private').catch(() => null)) || {}) as Record<string, unknown>;
      const existingOrders = Array.isArray(privSnap.orders)
        ? (privSnap.orders as Array<Record<string, unknown>>)
        : [];
      let matchedOrder: Record<string, unknown> | undefined;
      const nextOrders = existingOrders.map((o) => {
        if (String(o.id || '') === proof.orderId) {
          matchedOrder = { ...o, status: 'Lunas', proof: proof.id };
          return matchedOrder;
        }
        return o;
      });
      if (matchedOrder) {
        await upsertStoreSnapshot('admin_private', { ...privSnap, orders: nextOrders });
      }
      const orderItemLines = Array.isArray(matchedOrder?.items)
        ? matchedOrder.items.map((it, idx) => `${idx + 1}. ${String(it)}`).join('\n')
        : '';
      receiptText = matchedOrder
        ? [
            `✅ *BUKTI VALIDASI PEMBAYARAN — LUNAS*`,
            `No. Order: *${proof.orderId}*`,
            `Ref Bukti: *${proof.id}*`,
            `Nama: ${proof.customerName}`,
            `Alamat: ${String(matchedOrder.address || '-')}`,
            ...(orderItemLines ? ['', '*Rincian Pesanan:*', orderItemLines] : []),
            '',
            `Pengiriman (${String(matchedOrder.shippingCourierName || 'Kurir')}): ${Number(matchedOrder.shippingFee || 0) === 0 ? 'GRATIS' : formatRpId(Number(matchedOrder.shippingFee || 0))}`,
            `*Total Lunas: ${formatRpId(Number(matchedOrder.total || proof.amount || 0))}*`,
            `Metode: *${String(matchedOrder.payment || proof.paymentMethod)}*`,
            `Status: *LUNAS & TERVALIDASI* (${adminSession.displayName})`,
            '',
            'Terima kasih banyak Kak! Pembayaran sudah kami terima dan simpan. Pesanan segera kami kemas dan informasikan nomor resi pengirimannya ✨',
          ].join('\n')
        : `✅ *BUKTI VALIDASI PEMBAYARAN — LUNAS*\nRef Bukti: *${proof.id}*\nNo. Order: *${proof.orderId}*\nAtas Nama: ${proof.customerName}\n\nTerima kasih Kak! Pembayaran telah berhasil divalidasi oleh ${adminSession.displayName}. Pesanan segera diproses ✨`;
    } else {
      receiptText = `Mohon maaf Kak ${proof.customerName}, bukti pembayaran untuk *${proof.orderId}* belum dapat kami validasi.\nAlasan: _${proof.rejectionReason}_\n\nMohon upload ulang foto bukti transfer atau screenshot QRIS yang jelas dan menampilkan nominal penuh ya Kak 🙏`;
    }

    const conv = conversations.find((c) => c.phone === proof.phone);
    if (conv) {
      if (decision === 'valid') {
        conv.activeOrderStatus = 'Lunas';
        if (conv.draft) conv.draft.awaitingProof = false;
      }
      const delivery = await sendOutboundWhatsAppMessage(proof.phone, receiptText);
      const nowTs = Date.now();
      conv.messages.push({
        id: `WA-VAL-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'balqis',
        text: receiptText,
        timestamp: nowTs,
        createdAt: formatTimeLabelServer(),
        proofId: proof.id,
        orderId: proof.orderId,
        deliveryStatus: delivery.sent ? 'sent' : 'logged',
        deliveryNote: delivery.note,
      });
      conv.lastMessagePreview =
        decision === 'valid' ? `LUNAS & tervalidasi: ${proof.orderId}` : `Minta upload ulang bukti bayar`;
      conv.lastMessageAt = formatTimeLabelServer();
      conv.lastTimestamp = nowTs;
      await saveWhatsAppConversations(conversations);
    }

    res.json({ proof, conversation: conv });
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!IS_PROD) {
    let viteMiddleware: express.RequestHandler | null = null;
    let viteDevServer: Awaited<ReturnType<(typeof import('vite'))['createServer']>> | null = null;
    let viteInitError: Error | null = null;

    const viteInitPromise = (async () => {
      try {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: {
            middlewareMode: true,
            hmr: disableHmr ? false : { server: httpServer },
            ws: disableHmr ? false : undefined,
          },
          appType: 'spa',
        });
        viteDevServer = vite;
        viteMiddleware = vite.middlewares;
      } catch (err) {
        viteInitError = err instanceof Error ? err : new Error(String(err));
        console.error('Failed to initialize Vite dev middleware:', viteInitError);
      }
    })();

    app.use(async (req, res, next) => {
      await viteInitPromise;
      if (disableHmr && req.path === '/@vite/client' && viteDevServer) {
        try {
          const transformed = await viteDevServer.transformRequest('/@vite/client');
          if (transformed?.code) {
            const patchedCode = transformed.code
              .replace('await wsTransport.connect(handlers);', 'return;')
              .replace(
                'ws.send(JSON.stringify(data));',
                'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
              );
            res.status(200);
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(patchedCode);
            return;
          }
        } catch {
          // Fall back to standard Vite middleware if transform fails
        }
      }
      if (viteMiddleware) {
        if (req.path.startsWith('/src/assets/images/')) {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
        return viteMiddleware(req, res, next);
      }
      if (viteInitError) {
        res.status(500).send(`Vite middleware error: ${viteInitError.message}`);
        return;
      }
      next();
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        etag: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/index.html') || normalized.endsWith('/sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.includes('/src/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Bunawan Atelier server running on http://0.0.0.0:${PORT}`);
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
    const ai = gemini.liveClient;

    const [liveSnapForVoice, liveMitraForVoice] = await Promise.all([
      getCachedPublicCatalogSnapshot().catch(() => null),
      getStoreSnapshot('mitra_products').catch(() => null),
    ]);
    const savedAiForVoice =
      liveSnapForVoice &&
      typeof liveSnapForVoice === 'object' &&
      (liveSnapForVoice as Record<string, unknown>).aiSettings &&
      typeof (liveSnapForVoice as Record<string, unknown>).aiSettings === 'object'
        ? ((liveSnapForVoice as Record<string, unknown>).aiSettings as Record<string, unknown>)
        : null;
    const liveProfiles = normalizeAiAgentProfiles(
      savedAiForVoice?.agentProfiles as Record<string, unknown> | undefined
    );
    const livePersonaParam = (url.searchParams.get('persona') || '').trim().toLowerCase();
    const isBalqisLive = livePersonaParam === 'balqis';
    const activeLiveProfile = isBalqisLive ? liveProfiles.balqis : liveProfiles.buna;
    const liveAgentRole: StylistAgentRole = isBalqisLive ? 'customer-care' : 'stylist';

    let liveVoiceCatalogBlock: string | undefined;
    try {
      const publicCatalogObj =
        liveSnapForVoice && typeof liveSnapForVoice === 'object'
          ? (liveSnapForVoice as Record<string, unknown>)
          : null;
      const rawMitraList =
        liveMitraForVoice && Array.isArray((liveMitraForVoice as Record<string, unknown>).products)
          ? ((liveMitraForVoice as Record<string, unknown>).products as Array<Record<string, unknown>>)
          : [];
      const liveKnowledge = buildSalesKnowledgePromptBlock({
        messages: [{ role: 'user', text: 'semua produk' }],
        publicCatalog: publicCatalogObj,
        mitraProducts: rawMitraList,
      });
      liveVoiceCatalogBlock = liveKnowledge.promptBlock || undefined;
    } catch {
      liveVoiceCatalogBlock = undefined;
    }

    const assistantName =
      url.searchParams.get('name') || activeLiveProfile.displayName || (isBalqisLive ? 'BALQIS' : 'Buna');
    const rawVoice =
      url.searchParams.get('voice') || activeLiveProfile.voiceName || (isBalqisLive ? 'Kore' : 'Zephyr');
    const voiceName = ALLOWED_VOICES.has(rawVoice) ? rawVoice : isBalqisLive ? 'Kore' : 'Zephyr';
    const tone = url.searchParams.get('tone') || 'ramah-butik';

    let sessionClosed = false;
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    const pendingMessages: Array<{ audio?: string; text?: string }> = [];

    const forwardClientPayload = (parsed: { audio?: string; text?: string }) => {
      if (!liveSession || sessionClosed) return;
      if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
        liveSession.sendRealtimeInput({
          audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (typeof parsed.text === 'string' && parsed.text.trim()) {
        liveSession.sendRealtimeInput({
          text: parsed.text.trim().slice(0, 1000),
        });
      }
    };

    clientWs.on('message', (raw) => {
      if (sessionClosed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
        };
        if (!liveSession) {
          if (pendingMessages.length < 32) {
            pendingMessages.push(parsed);
          }
          return;
        }
        forwardClientPayload(parsed);
      } catch {
        // Ignore malformed client audio chunk
      }
    });

    clientWs.on('close', () => {
      sessionClosed = true;
      pendingMessages.length = 0;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
      }
    });

    try {
      const activeCharacterBlock = buildAgentCharacterPromptBlock(activeLiveProfile);
      const systemInstruction = buildSystemInstruction(
        {
          assistantName,
          personaTone: tone,
          systemPrompt:
            `Ini adalah obrolan suara real-time dua arah dengan pengunjung Bunawan Atelier (mendukung speaker perangkat & headset Bluetooth). GAYA BICARA MANUSIAWI, HALUS, HANGAT & BERSAHABAT: bicaralah seperti seorang perempuan muda Indonesia sungguhan yang lembut, tulus, tenang, tidak terburu-buru, dan ramah layaknya sahabat dekat. Gunakan jeda koma alami seperti bernapas ringan, intonasi tersenyum lembut, dan kalimat sederhana yang mengalir nyaman. DILARANG KERAS menyebut atau melafalkan nama tanda baca atau simbol apa pun (jangan pernah bilang "titik", "koma", "garis miring", "tanda seru", "kurung buka"), dan jangan bacakan sintaks kurung siku atau narasi akting. Siap bernyanyi dengan anggun dan merdu penuh melodi kapan pun diminta!\n\n${activeCharacterBlock}`,
        },
        liveVoiceCatalogBlock,
        liveAgentRole
      );

      const connectedSession = await ai.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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

      if (sessionClosed || clientWs.readyState !== WebSocket.OPEN) {
        try {
          connectedSession.close();
        } catch {
          // Ignore close errors
        }
        return;
      }

      liveSession = connectedSession;
      clientWs.send(JSON.stringify({ ready: true }));
      while (pendingMessages.length > 0 && !sessionClosed) {
        const queued = pendingMessages.shift();
        if (queued) forwardClientPayload(queued);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memulai sesi suara live Gemini.';
      const mapped = mapGeminiErrorStatus(msg);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: mapped.userMessage }));
        clientWs.close();
      }
      return;
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
