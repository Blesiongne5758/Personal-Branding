import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({ configured });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan AI belum terhubung. Silakan pastikan GEMINI_API_KEY telah diatur pada panel Settings > Secrets.',
      });
      return;
    }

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

    const assistantName =
      typeof settings.assistantName === 'string' && settings.assistantName.trim()
        ? settings.assistantName.trim().slice(0, 60)
        : 'Aurelia AI Assistant';

    const toneKey =
      typeof settings.personaTone === 'string' && settings.personaTone in TONE_GUIDES
        ? settings.personaTone
        : 'ramah-butik';

    const customSystem =
      typeof settings.systemPrompt === 'string' ? settings.systemPrompt.trim().slice(0, 1500) : '';

    const catalogText =
      settings.includeCatalogContext !== false &&
      typeof body?.catalogSummary === 'string' &&
      body.catalogSummary.trim()
        ? `\n\n[Data Toko Live Bunawan Atelier]\n${body.catalogSummary.trim().slice(0, 4000)}`
        : '';

    const systemInstruction = [
      `Kamu adalah ${assistantName} untuk butik Bunawan Atelier.`,
      TONE_GUIDES[toneKey],
      customSystem,
      'Jawab dengan akurat berdasarkan data toko yang tersedia jika ditanya mengenai produk, harga, status Ready Stock/Pre-Order, jastip, booking fitting, atau preloved. Jika ada informasi yang tidak ada di data toko, sampaikan secara jujur tanpa mengarang harga atau stok.',
      catalogText,
    ]
      .filter(Boolean)
      .join('\n\n');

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
      const lower = message.toLowerCase();

      if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
        res.status(403).json({
          error:
            'Kunci API Gemini tidak valid atau akses ditolak. Silakan periksa GEMINI_API_KEY di panel Settings > Secrets.',
        });
        return;
      }
      if (lower.includes('resource_exhausted') || lower.includes('429')) {
        res.status(429).json({
          error:
            'Batas kuota permintaan AI sementara tercapai. Silakan tunggu beberapa saat lalu coba lagi.',
        });
        return;
      }
      if (lower.includes('not_found') || lower.includes('404')) {
        res.status(404).json({
          error: `Model AI (${model}) tidak ditemukan. Silakan pilih model lain pada pengaturan Admin.`,
        });
        return;
      }

      res.status(500).json({
        error: `Gagal memproses permintaan AI: ${message}`,
      });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bunawan Atelier server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
