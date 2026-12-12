import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// In-memory log of Gemini API calls for the UI "Gemini call log" panel.
const callLogs = [];
let activeKeyIndex = 0;

/**
 * Collect configured Gemini API keys from environment variables.
 * Never exposes actual key strings to callers or the frontend.
 */
function getConfiguredKeys() {
  const slots = ['GEMINI_KEY_1', 'GEMINI_KEY_2', 'GEMINI_KEY_3', 'GEMINI_KEY_4'];
  const keys = [];
  for (const slot of slots) {
    const val = (process.env[slot] || '').trim();
    if (val) {
      keys.push({ slot, key: val });
    }
  }
  return keys;
}

function isQuotaOrRateLimitError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = err?.status || err?.code;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

function pushLog(entry) {
  callLogs.unshift({
    id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (callLogs.length > 50) {
    callLogs.length = 50;
  }
}

export function getGeminiStatus() {
  const keys = getConfiguredKeys();
  const safeIndex = keys.length > 0 ? activeKeyIndex % keys.length : 0;
  return {
    model: DEFAULT_MODEL,
    keysConfigured: keys.length,
    activeKeySlot: keys[safeIndex]?.slot || null,
  };
}

export function getGeminiLogs() {
  return callLogs;
}

/**
 * Execute a structured JSON Gemini call with automatic 429/quota failover across GEMINI_KEY_1..4.
 * Never falls back to a non-Gemini model.
 */
export async function callGeminiJSON({
  purpose,
  contents,
  responseSchema,
  inputSummary = '',
  temperature = 0.2,
  model = DEFAULT_MODEL,
}) {
  const keys = getConfiguredKeys();
  if (keys.length === 0) {
    const err = new Error('No Gemini API keys configured. Add GEMINI_KEY_1 to .env.');
    pushLog({
      purpose,
      model,
      keySlot: 'none',
      inputSummary,
      outputSummary: 'Failed: no API keys configured',
      durationMs: 0,
      ok: false,
      error: err.message,
    });
    throw err;
  }

  const startTime = Date.now();
  let lastError = null;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const idx = (activeKeyIndex + attempt) % keys.length;
    const { slot, key } = keys[idx];

    try {
      // Official Google Gen AI SDK call
      const ai = new GoogleGenAI({ apiKey: key });
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          temperature,
          responseMimeType: 'application/json',
          responseSchema,
        },
      });

      const rawText = response.text;
      const parsed = JSON.parse(rawText);

      // Stick with the working key for future calls
      activeKeyIndex = idx;

      const durationMs = Date.now() - startTime;
      pushLog({
        purpose,
        model,
        keySlot: slot,
        inputSummary,
        outputSummary: rawText.slice(0, 220) + (rawText.length > 220 ? '...' : ''),
        durationMs,
        ok: true,
      });

      return parsed;
    } catch (err) {
      lastError = err;
      if (isQuotaOrRateLimitError(err) && attempt < keys.length - 1) {
        // Rotate to the next configured key on 429/quota exhaustion
        console.warn(`[Gemini] ${slot} hit quota/rate limit; failing over to next key...`);
        continue;
      }
      break;
    }
  }

  const durationMs = Date.now() - startTime;
  pushLog({
    purpose,
    model,
    keySlot: keys[activeKeyIndex % keys.length]?.slot || 'unknown',
    inputSummary,
    outputSummary: `Error: ${lastError?.message || 'Unknown Gemini error'}`,
    durationMs,
    ok: false,
    error: lastError?.message || 'Unknown error',
  });

  throw lastError;
}

export { Type };
