import type {
  WhatsAppGatewayProvider,
  WhatsAppGatewaySessionState,
} from '../types/atelier';

export interface ValidatedGatewayUrl {
  url: string;
  origin: string;
  maskedHost: string;
}

export interface ParsedGatewayInboundEvent {
  phone: string;
  customerName: string;
  text: string;
  mediaUrl?: string;
  mediaBase64?: string;
  mediaMime?: string;
  mediaFileName?: string;
  eventSource: 'waha' | 'evolution' | 'generic';
}

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
]);

const SAFE_SESSION_NAME_RE = /^[a-zA-Z0-9_-]{1,48}$/;

export function normalizeGatewayProvider(raw: unknown): WhatsAppGatewayProvider {
  if (raw === 'waha' || raw === 'evolution' || raw === 'generic' || raw === 'meta-cloud') {
    return raw;
  }
  return 'waha';
}

export function sanitizeGatewaySessionName(raw: unknown, fallback = 'default'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  if (cleaned && SAFE_SESSION_NAME_RE.test(cleaned)) {
    return cleaned;
  }
  return SAFE_SESSION_NAME_RE.test(fallback) ? fallback : 'default';
}

export function validateGatewayBaseUrl(raw: unknown): ValidatedGatewayUrl | null {
  const candidate = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    const lowerHost = parsed.hostname.toLowerCase();
    if (!lowerHost || BLOCKED_METADATA_HOSTS.has(lowerHost)) {
      return null;
    }
    const basePath = parsed.pathname.replace(/\/+$/, '');
    const normalizedUrl = `${parsed.origin}${basePath}`;
    return {
      url: normalizedUrl,
      origin: parsed.origin,
      maskedHost: `${parsed.protocol}//${parsed.host}`,
    };
  } catch {
    return null;
  }
}

export function isSameGatewayOrigin(candidateUrl: string, allowedOrigin: string): boolean {
  if (!candidateUrl || !allowedOrigin) return false;
  try {
    const parsed = new URL(candidateUrl);
    const base = new URL(allowedOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return parsed.origin === base.origin;
  } catch {
    return false;
  }
}

export function extractPhoneFromJid(rawJid: unknown): string {
  const str = String(rawJid ?? '').trim();
  if (!str) return '';
  const lower = str.toLowerCase();
  // Skip group chats, channels, broadcasts, and status stories
  if (
    lower.endsWith('@g.us') ||
    lower.endsWith('@broadcast') ||
    lower.endsWith('@newsletter') ||
    lower === 'status@broadcast'
  ) {
    return '';
  }
  const userPart = str.split('@')[0].split(':')[0];
  const digits = userPart.replace(/[^\d]/g, '');
  if (!digits || digits.length < 8 || digits.length > 18) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8') && digits.length >= 9 && digits.length <= 13) {
    return `62${digits}`;
  }
  return digits;
}

export function buildGatewayAuthHeaders(
  provider: WhatsAppGatewayProvider,
  apiKey: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (!apiKey) return headers;
  if (provider === 'waha') {
    headers['X-Api-Key'] = apiKey;
  } else if (provider === 'evolution') {
    headers.apikey = apiKey;
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['X-Api-Key'] = apiKey;
  }
  return headers;
}

export function normalizeGatewaySessionState(
  provider: WhatsAppGatewayProvider,
  payload: unknown
): {
  state: WhatsAppGatewaySessionState;
  connectedPhone?: string;
  connectedName?: string;
  message?: string;
} {
  if (!payload || typeof payload !== 'object') {
    return { state: 'STOPPED' };
  }
  const rec = payload as Record<string, unknown>;

  if (provider === 'waha') {
    const rawStatus = String(rec.status || '').toUpperCase();
    const me =
      rec.me && typeof rec.me === 'object' ? (rec.me as Record<string, unknown>) : undefined;
    const connectedPhone = extractPhoneFromJid(me?.id);
    const connectedName = typeof me?.pushName === 'string' ? me.pushName.trim().slice(0, 80) : undefined;
    const state: WhatsAppGatewaySessionState =
      rawStatus === 'WORKING'
        ? 'WORKING'
        : rawStatus === 'SCAN_QR_CODE'
          ? 'SCAN_QR_CODE'
          : rawStatus === 'STARTING'
            ? 'STARTING'
            : rawStatus === 'FAILED'
              ? 'FAILED'
              : 'STOPPED';
    return {
      state,
      connectedPhone: connectedPhone || undefined,
      connectedName,
    };
  }

  if (provider === 'evolution') {
    const instance =
      rec.instance && typeof rec.instance === 'object'
        ? (rec.instance as Record<string, unknown>)
        : rec;
    const rawState = String(instance.state || instance.status || rec.state || '').toLowerCase();
    const state: WhatsAppGatewaySessionState =
      rawState === 'open' || rawState === 'connected'
        ? 'WORKING'
        : rawState === 'connecting' || rawState === 'qr'
          ? 'SCAN_QR_CODE'
          : rawState === 'close' || rawState === 'closed'
            ? 'STOPPED'
            : 'STOPPED';
    const owner = extractPhoneFromJid(instance.owner || instance.wuid || rec.owner);
    return {
      state,
      connectedPhone: owner || undefined,
      connectedName:
        typeof instance.profileName === 'string'
          ? instance.profileName.trim().slice(0, 80)
          : undefined,
    };
  }

  // Generic REST QR Gateway
  const rawState = String(rec.state || rec.status || '').toLowerCase();
  const state: WhatsAppGatewaySessionState =
    rawState === 'working' || rawState === 'connected' || rawState === 'open' || rawState === 'ready'
      ? 'WORKING'
      : rawState === 'scan_qr_code' || rawState === 'qr' || rawState === 'pairing'
        ? 'SCAN_QR_CODE'
        : rawState === 'starting' || rawState === 'connecting' || rawState === 'initializing'
          ? 'STARTING'
          : rawState === 'failed' || rawState === 'error'
            ? 'FAILED'
            : 'STOPPED';
  const connectedPhone = extractPhoneFromJid(rec.phone || rec.number || rec.jid);
  return {
    state,
    connectedPhone: connectedPhone || undefined,
    connectedName: typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : undefined,
    message: typeof rec.message === 'string' ? rec.message.trim().slice(0, 200) : undefined,
  };
}

export function normalizeGatewayQrPayload(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1_200_000) return null;

  // Accept strict raster data URLs only (never SVG or HTML)
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.replace(/\s+/g, '').replace(/^data:image\/jpg;/i, 'data:image/jpeg;');
  }

  // Raw base64 PNG / JPEG returned by WAHA or Evolution API JSON
  const compact = trimmed.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/=]{120,}$/.test(compact)) {
    if (compact.startsWith('iVBOR')) {
      return `data:image/png;base64,${compact}`;
    }
    if (compact.startsWith('/9j/')) {
      return `data:image/jpeg;base64,${compact}`;
    }
    if (compact.startsWith('UklGR')) {
      return `data:image/webp;base64,${compact}`;
    }
  }

  return null;
}

export function extractQrFromGatewayJson(payload: unknown): {
  qrDataUrl: string | null;
  pairingCode?: string;
} {
  if (!payload || typeof payload !== 'object') {
    return { qrDataUrl: normalizeGatewayQrPayload(payload) };
  }
  const rec = payload as Record<string, unknown>;
  const candidates = [
    rec.base64,
    rec.qr,
    rec.qrcode,
    rec.data,
    rec.image,
    rec.qrDataUrl,
    rec.qr_code,
    rec.value,
  ];
  for (const item of candidates) {
    const normalized = normalizeGatewayQrPayload(item);
    if (normalized) {
      return {
        qrDataUrl: normalized,
        pairingCode:
          typeof rec.pairingCode === 'string' && rec.pairingCode.trim()
            ? rec.pairingCode.trim().slice(0, 32)
            : typeof rec.code === 'string' && rec.code.length <= 32
              ? rec.code.trim()
              : undefined,
      };
    }
    if (item && typeof item === 'object') {
      const nested = extractQrFromGatewayJson(item);
      if (nested.qrDataUrl) return nested;
    }
  }
  return {
    qrDataUrl: null,
    pairingCode:
      typeof rec.pairingCode === 'string' && rec.pairingCode.trim()
        ? rec.pairingCode.trim().slice(0, 32)
        : undefined,
  };
}

export function buildGatewayEndpoints(
  provider: WhatsAppGatewayProvider,
  baseUrl: string,
  sessionName: string
) {
  const s = encodeURIComponent(sanitizeGatewaySessionName(sessionName));
  if (provider === 'waha') {
    return {
      start: `${baseUrl}/api/sessions/start`,
      status: `${baseUrl}/api/sessions/${s}`,
      qr: `${baseUrl}/api/${s}/auth/qr`,
      logout: `${baseUrl}/api/sessions/logout`,
      stop: `${baseUrl}/api/sessions/stop`,
      sendText: `${baseUrl}/api/sendText`,
    };
  }
  if (provider === 'evolution') {
    return {
      create: `${baseUrl}/instance/create`,
      start: `${baseUrl}/instance/connect/${s}`,
      status: `${baseUrl}/instance/connectionState/${s}`,
      qr: `${baseUrl}/instance/connect/${s}`,
      logout: `${baseUrl}/instance/logout/${s}`,
      stop: `${baseUrl}/instance/logout/${s}`,
      sendText: `${baseUrl}/message/sendText/${s}`,
    };
  }
  // Generic REST QR Gateway
  return {
    start: `${baseUrl}/session/start`,
    status: `${baseUrl}/session/status?session=${s}`,
    qr: `${baseUrl}/session/qr?session=${s}`,
    logout: `${baseUrl}/session/logout`,
    stop: `${baseUrl}/session/logout`,
    sendText: `${baseUrl}/messages/send`,
  };
}

export function parseWahaWebhookPayload(body: unknown): ParsedGatewayInboundEvent[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const eventName = String(root.event || '').toLowerCase();
  if (eventName && eventName !== 'message' && eventName !== 'message.any') {
    return [];
  }
  const payload =
    root.payload && typeof root.payload === 'object'
      ? (root.payload as Record<string, unknown>)
      : null;
  if (!payload) return [];
  if (payload.fromMe === true) return [];

  const phone = extractPhoneFromJid(payload.from);
  if (!phone) return [];

  const _data =
    payload._data && typeof payload._data === 'object'
      ? (payload._data as Record<string, unknown>)
      : undefined;
  const customerName = String(
    payload.pushName || _data?.notifyName || payload.notifyName || 'Pelanggan WhatsApp'
  )
    .trim()
    .slice(0, 80);
  const text = String(payload.body || payload.caption || '').trim().slice(0, 2000);

  const mediaObj =
    payload.media && typeof payload.media === 'object'
      ? (payload.media as Record<string, unknown>)
      : undefined;
  const hasMedia = Boolean(payload.hasMedia || mediaObj?.url || mediaObj?.data);
  const mediaMime = typeof mediaObj?.mimetype === 'string' ? mediaObj.mimetype : undefined;
  const mediaUrl = hasMedia && typeof mediaObj?.url === 'string' ? mediaObj.url : undefined;
  const mediaBase64 =
    hasMedia && typeof mediaObj?.data === 'string' ? mediaObj.data : undefined;
  const mediaFileName =
    hasMedia && typeof mediaObj?.filename === 'string'
      ? mediaObj.filename.slice(0, 80)
      : undefined;

  if (!text && !mediaUrl && !mediaBase64) return [];

  return [
    {
      phone,
      customerName: customerName || 'Pelanggan WhatsApp',
      text,
      mediaUrl,
      mediaBase64,
      mediaMime,
      mediaFileName,
      eventSource: 'waha',
    },
  ];
}

export function parseEvolutionWebhookPayload(body: unknown): ParsedGatewayInboundEvent[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const eventName = String(root.event || '').toLowerCase();
  if (eventName && eventName !== 'messages.upsert' && eventName !== 'messages_upsert') {
    return [];
  }
  const data = root.data;
  const items: Array<Record<string, unknown>> = Array.isArray(data)
    ? data.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    : data && typeof data === 'object'
      ? [data as Record<string, unknown>]
      : [];

  const events: ParsedGatewayInboundEvent[] = [];
  for (const item of items) {
    const key =
      item.key && typeof item.key === 'object' ? (item.key as Record<string, unknown>) : undefined;
    if (key?.fromMe === true) continue;
    const phone = extractPhoneFromJid(key?.remoteJid || item.remoteJid || item.from);
    if (!phone) continue;

    const msg =
      item.message && typeof item.message === 'object'
        ? (item.message as Record<string, unknown>)
        : undefined;
    const extended =
      msg?.extendedTextMessage && typeof msg.extendedTextMessage === 'object'
        ? (msg.extendedTextMessage as Record<string, unknown>)
        : undefined;
    const imageMsg =
      msg?.imageMessage && typeof msg.imageMessage === 'object'
        ? (item.message as Record<string, unknown>).imageMessage as Record<string, unknown>
        : undefined;
    const text = String(
      msg?.conversation || extended?.text || imageMsg?.caption || item.body || ''
    )
      .trim()
      .slice(0, 2000);
    const mediaBase64 =
      typeof msg?.base64 === 'string'
        ? msg.base64
        : typeof item.base64 === 'string'
          ? item.base64
          : undefined;
    const mediaMime =
      typeof imageMsg?.mimetype === 'string' ? imageMsg.mimetype : mediaBase64 ? 'image/jpeg' : undefined;

    if (!text && !mediaBase64 && !imageMsg) continue;
    events.push({
      phone,
      customerName:
        String(item.pushName || 'Pelanggan WhatsApp').trim().slice(0, 80) || 'Pelanggan WhatsApp',
      text,
      mediaBase64: imageMsg || mediaBase64 ? mediaBase64 : undefined,
      mediaMime,
      mediaFileName: 'wa-proof-evolution.jpg',
      eventSource: 'evolution',
    });
  }
  return events;
}

export function parseGenericWebhookPayload(body: unknown): ParsedGatewayInboundEvent[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  if (root.fromMe === true) return [];
  const phone = extractPhoneFromJid(root.from || root.phone || root.sender);
  if (!phone) return [];
  const text = String(root.text || root.body || root.message || root.caption || '')
    .trim()
    .slice(0, 2000);
  const mediaUrl = typeof root.mediaUrl === 'string' ? root.mediaUrl : undefined;
  const mediaBase64 =
    typeof root.mediaBase64 === 'string'
      ? root.mediaBase64
      : typeof root.imageBase64 === 'string'
        ? root.imageBase64
        : undefined;
  const mediaMime = typeof root.mediaMime === 'string' ? root.mediaMime : undefined;
  if (!text && !mediaUrl && !mediaBase64) return [];
  return [
    {
      phone,
      customerName:
        String(root.customerName || root.pushName || root.name || 'Pelanggan WhatsApp')
          .trim()
          .slice(0, 80) || 'Pelanggan WhatsApp',
      text,
      mediaUrl,
      mediaBase64,
      mediaMime,
      mediaFileName:
        typeof root.fileName === 'string' ? root.fileName.slice(0, 80) : 'wa-proof-gateway.jpg',
      eventSource: 'generic',
    },
  ];
}

export function parseAnyGatewayWebhookPayload(
  body: unknown,
  preferredProvider: WhatsAppGatewayProvider = 'waha'
): ParsedGatewayInboundEvent[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const eventStr = String(root.event || '').toLowerCase();

  // Explicit event auto-detection
  if (eventStr === 'messages.upsert' || eventStr === 'messages_upsert') {
    return parseEvolutionWebhookPayload(body);
  }
  if ((eventStr === 'message' || eventStr === 'message.any') && root.payload) {
    return parseWahaWebhookPayload(body);
  }

  if (preferredProvider === 'evolution') {
    const evo = parseEvolutionWebhookPayload(body);
    if (evo.length > 0) return evo;
  }
  if (preferredProvider === 'waha') {
    const waha = parseWahaWebhookPayload(body);
    if (waha.length > 0) return waha;
  }
  const generic = parseGenericWebhookPayload(body);
  if (generic.length > 0) return generic;
  const fallbackWaha = parseWahaWebhookPayload(body);
  if (fallbackWaha.length > 0) return fallbackWaha;
  return parseEvolutionWebhookPayload(body);
}
