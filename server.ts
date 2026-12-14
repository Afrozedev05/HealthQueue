import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Fast, verified Gemini Flash-Lite model with strict 8-second timeout
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const AI_TIMEOUT_MS = 8000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: AI_TIMEOUT_MS,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutError = new Error(
            `Gemini request timed out after ${ms / 1000} seconds`
          );
          timeoutError.name = 'TimeoutError';
          reject(timeoutError);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Check whether Gemini AI is connected on the server
  app.get('/api/ai/status', (_req, res) => {
    const connected = Boolean(getGeminiClient());
    res.json({ connected, model: GEMINI_MODEL });
  });

  // Server-side Gemini endpoint for Organizer Operational Insights (ZERO PII)
  app.post('/api/ai/insights', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_NOT_CONNECTED',
        error: 'Gemini API key is not configured.',
      });
      return;
    }

    try {
      // Whitelist strictly aggregated numeric fields so zero PII can pass through
      const raw = req.body?.metrics || {};
      const safeAggregate = {
        totalRegistered: Number(raw.totalRegistered || 0),
        waitingCount: Number(raw.waitingCount || 0),
        calledCount: Number(raw.calledCount || 0),
        screeningCount: Number(raw.screeningCount || 0),
        donationCount: Number(raw.donationCount || 0),
        completedCount: Number(raw.completedCount || 0),
        skippedCount: Number(raw.skippedCount || 0),
        avgProcessingMinutes: Number(raw.avgProcessingMinutes || 8),
        peakHour: String(raw.peakHour || 'N/A').slice(0, 20),
        bottleneckStage: String(raw.bottleneckStage || 'None').slice(0, 40),
      };

      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

      let response;
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Generate 4 concise operational recommendations for a blood donation camp organizer based strictly on these aggregate queue metrics: ${JSON.stringify(
              safeAggregate
            )}`,
            config: {
              abortSignal: controller.signal,
              systemInstruction:
                'You are an operations assistant for a blood donation camp queue system. Give 3 to 5 brief, practical queue-flow recommendations based strictly on the provided aggregate counts. Never give medical advice, eligibility judgments, or invent donor data.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  suggestions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3 to 5 concise operational suggestions.',
                  },
                },
              },
            },
          }),
          AI_TIMEOUT_MS
        );
      } finally {
        clearTimeout(abortTimer);
      }

      const parsed = JSON.parse(response.text || '{}');
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s: unknown) => typeof s === 'string' && s.trim())
            .slice(0, 5)
        : [];

      if (suggestions.length === 0) {
        res.status(502).json({ error: 'Empty AI response' });
        return;
      }

      res.json({ suggestions });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      console.error('Gemini insights error:', err);
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? 'Gemini insights request timed out after 8 seconds'
          : 'Gemini insights generation failed',
      });
    }
  });

  // Server-side Gemini endpoint for the Floating Operational Assistant (ZERO PII)
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_NOT_CONNECTED',
        error: 'Gemini API key is not configured.',
      });
      return;
    }

    try {
      const message = String(req.body?.message || '').trim().slice(0, 500);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      // Strictly whitelist non-personal camp & single-token fields
      const rawCamp = req.body?.campData || {};
      const safeCamp = {
        name: String(rawCamp.name || ''),
        location: String(rawCamp.location || ''),
        schedule: String(rawCamp.schedule || ''),
        contactEmail: String(rawCamp.contactEmail || ''),
        helpDesk: String(rawCamp.helpDesk || ''),
        liveCounts: rawCamp.liveCounts || {},
      };

      const rawToken = req.body?.tokenStatus || null;
      const safeToken = rawToken
        ? {
            token: String(rawToken.token || ''),
            status: String(rawToken.status || ''),
            queuePosition: rawToken.queuePosition ?? null,
            estimatedWaitLabel: String(rawToken.estimatedWaitLabel || ''),
          }
        : null;

      const requestedTokenNotFound = Boolean(req.body?.requestedTokenNotFound);

      const prompt = [
        `CAMP DATA: ${JSON.stringify(safeCamp)}`,
        safeToken
          ? `REQUESTED TOKEN STATUS (no PII): ${JSON.stringify(safeToken)}`
          : requestedTokenNotFound
          ? 'THE REQUESTED TOKEN WAS NOT FOUND IN THIS CAMP.'
          : 'NO SPECIFIC TOKEN PROVIDED.',
        `USER QUESTION: ${message}`,
      ].join('\n');

      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

      let response;
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: prompt,
            config: {
              abortSignal: controller.signal,
              systemInstruction: [
                'You are the HealthQueue operational blood donation camp assistant.',
                'Reply in the same language the user writes in (English, Hindi, Kannada, or Tamil).',
                'Answer ONLY registration, token/QR tracking, queue status, and camp location/time/contact questions using strictly the provided CAMP DATA and REQUESTED TOKEN STATUS. Never invent dates, locations, phone numbers, or medical facts.',
                'If the user asks ANY medical, health, symptom, medication, or donor eligibility question, refuse strictly with: "I can\'t give medical advice or decide eligibility. Please speak to the medical staff at the camp." (and optionally add a short translation in their language).',
                'Keep answers concise (2 to 4 sentences). Never mention or expose personal donor information.',
              ].join(' '),
            },
          }),
          AI_TIMEOUT_MS
        );
      } finally {
        clearTimeout(abortTimer);
      }

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Empty AI reply' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      console.error('Gemini chat error:', err);
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? 'Gemini assistant request timed out after 8 seconds'
          : 'Gemini assistant request failed',
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HealthQueue server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
