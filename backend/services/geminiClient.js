// backend/services/geminiClient.js
const axios = require("axios");

const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "models/gemini-3.5-flash-lite";
const DEFAULT_FALLBACK_MODELS = [
  "models/gemini-3.5-flash-lite",
  "models/gemini-3.8-flash",
];
const FALLBACK_MODELS = process.env.GEMINI_FALLBACK_MODELS
  ? process.env.GEMINI_FALLBACK_MODELS.split(",").map((m) => m.trim()).filter(Boolean)
  : DEFAULT_FALLBACK_MODELS;

const SECONDARY_AI_URL = process.env.SECONDARY_AI_URL; // Optional OpenAI-compatible chat completions endpoint
const SECONDARY_AI_KEY = process.env.SECONDARY_AI_KEY;
const SECONDARY_AI_MODEL = process.env.SECONDARY_AI_MODEL || "llama-3.1-8b-instant";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT = parseInt(process.env.GEMINI_TIMEOUT_MS || "30000", 10);

function modelUrl(model = MODEL) {
  const normalized = model.startsWith("models/") ? model : `models/${model}`;
  return `${BASE}/${normalized}:generateContent`;
}

function safeSnippet(parts) {
  try {
    if (!Array.isArray(parts)) return "";
    return parts.map((p) => (p.text || "").slice(0, 300)).join(" ");
  } catch {
    return "";
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableModelError(err) {
  const status = err?.response?.status;
  return (
    status === 429 ||
    status === 404 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    err?.code === "ECONNABORTED" ||
    Boolean(err?.message?.includes("timeout"))
  );
}

async function callGeminiModel(model, body) {
  const url = modelUrl(model);
  const resp = await axios.post(url, body, {
    params: { key: API_KEY },
    headers: { "Content-Type": "application/json" },
    timeout: TIMEOUT,
  });

  const raw = resp.data;
  const candidate = raw?.candidates?.[0];
  const content = candidate?.content;
  const textParts = content?.parts || [];
  const text = textParts.map((p) => p.text || "").join("");

  return {
    text,
    raw,
    metadata: {
      model,
      finishReason: candidate?.finishReason,
      safetyRatings: candidate?.safetyRatings,
    },
  };
}

async function callSecondaryFallback(promptText, options = {}) {
  if (!SECONDARY_AI_URL || !SECONDARY_AI_KEY) return null;

  console.log(`[geminiClient] attempting secondary AI fallback (${SECONDARY_AI_MODEL})`);
  const resp = await axios.post(
    SECONDARY_AI_URL,
    {
      model: SECONDARY_AI_MODEL,
      messages: [{ role: "user", content: promptText }],
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxOutputTokens ?? 1024,
    },
    {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SECONDARY_AI_KEY}`,
      },
      timeout: TIMEOUT,
    }
  );

  const text = resp.data?.choices?.[0]?.message?.content || "";
  return {
    text,
    raw: resp.data,
    metadata: {
      model: SECONDARY_AI_MODEL,
      provider: "secondary-fallback",
    },
  };
}

async function generateText(promptParts, options = {}) {
  if (!API_KEY && !(SECONDARY_AI_URL && SECONDARY_AI_KEY)) {
    throw new Error("GEMINI_API_KEY not set in environment");
  }

  const parts = Array.isArray(promptParts)
    ? promptParts.map((p) => ({ text: String(p) }))
    : [{ text: String(promptParts) }];

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: options.temperature ?? 0.7,
      maxOutputTokens: options.maxOutputTokens ?? 1024,
      topP: options.topP ?? 0.9,
    },
  };

  if (options.response_mime_type) {
    body.generationConfig.response_mime_type = options.response_mime_type;
  }

  const primaryModel = options.model || MODEL;
  const candidateModels = Array.from(new Set([primaryModel, ...FALLBACK_MODELS]));
  const snippet = safeSnippet(parts);

  let lastError = null;

  if (API_KEY) {
    for (let i = 0; i < candidateModels.length; i++) {
      const model = candidateModels[i];
      console.log(`[geminiClient] calling model: ${model}`);
      if (i === 0) {
        console.log(`[geminiClient] request snippet: ${snippet}`);
      }

      try {
        const result = await callGeminiModel(model, body);
        console.log(`[geminiClient] success (${model}). response length: ${result.text.length} chars`);
        return result;
      } catch (err) {
        lastError = err;
        const status = err?.response?.status;
        if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
          console.error(`[geminiClient] timeout (${model}) after ${TIMEOUT}ms`);
        } else if (err.response) {
          console.error(`[geminiClient] API error (${model}): ${status} - ${JSON.stringify(err.response.data)}`);
        } else {
          console.error(`[geminiClient] network/error (${model}): ${err.message}`);
        }

        const hasNext = i < candidateModels.length - 1;
        if (hasNext && isRetryableModelError(err)) {
          const delayMs = status === 429 ? 400 + Math.floor(Math.random() * 300) : 150;
          console.warn(`[geminiClient] falling back to next Gemini model after ${delayMs}ms...`);
          await sleep(delayMs);
          continue;
        }
        break;
      }
    }
  }

  // Optional secondary provider fallback if Gemini models are rate-limited/unavailable
  if (SECONDARY_AI_URL && SECONDARY_AI_KEY) {
    try {
      const promptText = parts.map((p) => p.text).join("\n");
      const fallbackResult = await callSecondaryFallback(promptText, options);
      if (fallbackResult && fallbackResult.text) {
        console.log(`[geminiClient] secondary fallback succeeded (${fallbackResult.text.length} chars)`);
        return fallbackResult;
      }
    } catch (secErr) {
      console.error("[geminiClient] secondary fallback failed:", secErr.message);
      lastError = lastError || secErr;
    }
  }

  throw lastError || new Error("AI generation failed");
}

module.exports = { generateText };
