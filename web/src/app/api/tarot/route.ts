import { TAROT_SPREADS } from "../../../data/tarotDeck.ts";
import type { DrawnCard, TarotSpread, TarotTopic } from "../../../data/tarotDeck.ts";
import {
  buildLocalReading,
  evaluateYesNo,
  hasTenOfWandsWarning,
  isValidDraw,
} from "../../../lib/tarot/tarotEngine.ts";
import type { TarotFallbackReason } from "../../../lib/tarot/tarotEngine.ts";
import {
  TAROT_RESPONSE_JSON_SCHEMA,
  TAROT_SYSTEM_INSTRUCTION,
  buildTarotUserPrompt,
  parseAndValidateTarotAiResponse,
} from "../../../lib/tarot/tarotPrompt.ts";
import { createTarotQuota } from "../../../lib/tarot/tarotQuota.ts";

export const maxDuration = 60;

const MAX_BODY_CHARS = 4096;
const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const GEMINI_TIMEOUT_MS = 30_000;
const THINKING_TOKEN_ALLOWANCE = 2048;

const tarotQuota = createTarotQuota();

const VALID_TOPICS: ReadonlySet<string> = new Set([
  "today",
  "month",
  "work",
  "finance",
  "love",
]);

interface ValidatedTarotRequest {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  cards: DrawnCard[];
  question: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTopic(value: unknown): value is TarotTopic {
  return typeof value === "string" && VALID_TOPICS.has(value);
}

function isSpread(value: unknown): value is TarotSpread {
  return typeof value === "string" && Object.hasOwn(TAROT_SPREADS, value);
}

function jsonNoStore(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function invalidRequest(): Response {
  return jsonNoStore({ error: "invalid_request" }, 400);
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded !== null) {
    const first = forwarded.split(",")[0]?.trim();
    if (first !== undefined && first.length > 0) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp !== undefined && realIp.length > 0) return realIp;
  return "unknown";
}

function getAnswerTokenBudget(spread: TarotSpread): number {
  const count = TAROT_SPREADS[spread].cardCount;
  if (count >= 10) return 1800;
  if (count >= 8) return 1500;
  if (count === 1) return 700;
  return 900;
}

function validateRequestBody(parsed: unknown): ValidatedTarotRequest | null {
  if (!isRecord(parsed)) return null;
  if (!isTopic(parsed.topic)) return null;
  if (!isSpread(parsed.spread)) return null;
  if (typeof parsed.allowReversed !== "boolean") return null;
  if (!Array.isArray(parsed.cards)) return null;

  const question = parsed.question === undefined ? "" : parsed.question;
  if (typeof question !== "string") return null;

  const cards: DrawnCard[] = [];
  for (const item of parsed.cards) {
    if (!isRecord(item)) return null;
    if (
      typeof item.position !== "number" ||
      typeof item.cardId !== "number" ||
      typeof item.reversed !== "boolean"
    ) {
      return null;
    }
    cards.push({
      position: item.position,
      cardId: item.cardId,
      reversed: item.reversed,
    });
  }

  if (!isValidDraw(parsed.spread, cards)) return null;

  return {
    topic: parsed.topic,
    spread: parsed.spread,
    allowReversed: parsed.allowReversed,
    cards,
    question,
  };
}

function extractGeminiCandidateText(payload: unknown): {
  text: string | null;
  finishReason: string | null;
} {
  if (!isRecord(payload)) return { text: null, finishReason: null };
  if (!Array.isArray(payload.candidates) || payload.candidates.length === 0) {
    return { text: null, finishReason: null };
  }

  const firstCandidate = payload.candidates[0];
  if (!isRecord(firstCandidate)) return { text: null, finishReason: null };

  const finishReason =
    typeof firstCandidate.finishReason === "string" ? firstCandidate.finishReason : null;

  if (!isRecord(firstCandidate.content) || !Array.isArray(firstCandidate.content.parts)) {
    return { text: null, finishReason };
  }

  const chunks: string[] = [];
  for (const part of firstCandidate.content.parts) {
    if (!isRecord(part)) continue;
    if (part.thought === true) continue;
    if (typeof part.text === "string") {
      chunks.push(part.text);
    }
  }

  const joined = chunks.join("");
  return { text: joined.length > 0 ? joined : null, finishReason };
}

type TarotFallbackLogReason =
  | "timeout"
  | "rate_limited"
  | "global_cap"
  | "upstream_error"
  | "schema_invalid";

interface TarotFallbackLogEvent {
  event: "tarot_fallback";
  reason: TarotFallbackLogReason;
  detail: string;
  status?: number;
  store?: "upstash" | "memory";
}

function logFallback(
  reason: TarotFallbackLogReason,
  detail: string,
  extra: { status?: number; store?: "upstash" | "memory" } = {}
): void {
  const payload: TarotFallbackLogEvent = {
    event: "tarot_fallback",
    reason,
    detail,
    ...(extra.status !== undefined ? { status: extra.status } : {}),
    ...(extra.store !== undefined ? { store: extra.store } : {}),
  };
  const line = JSON.stringify(payload);
  if (reason === "upstream_error") {
    console.error(line);
  } else {
    console.warn(line);
  }
}

function localResponse(
  validated: ValidatedTarotRequest,
  fallbackReason: TarotFallbackReason
): Response {
  return jsonNoStore(
    buildLocalReading({
      topic: validated.topic,
      spread: validated.spread,
      allowReversed: validated.allowReversed,
      cards: validated.cards,
      fallbackReason,
    }),
    200
  );
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return invalidRequest();
  }

  if (rawBody.length > MAX_BODY_CHARS) {
    return invalidRequest();
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return invalidRequest();
  }

  const validated = validateRequestBody(parsedBody);
  if (validated === null) {
    return invalidRequest();
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (apiKey.length === 0) {
    logFallback("upstream_error", "missing_api_key");
    return localResponse(validated, "unavailable");
  }

  const clientIp = getClientIp(request);
  const quota = await tarotQuota.consume(clientIp, Date.now());
  if (!quota.allowed) {
    if (quota.reason === "rate_limited") {
      logFallback("rate_limited", "per_ip_limit", { store: quota.store });
      return localResponse(validated, "rate_limit");
    }
    if (quota.reason === "global_cap") {
      logFallback("global_cap", "global_daily_cap", { store: quota.store });
      return localResponse(validated, "unavailable");
    }
    logFallback("upstream_error", "quota_store", { store: quota.store });
    return localResponse(validated, "unavailable");
  }

  const normalizedCards = [...validated.cards]
    .sort((a, b) => a.position - b.position)
    .map((drawn) => ({
      position: drawn.position,
      cardId: drawn.cardId,
      reversed: validated.allowReversed ? drawn.reversed : false,
    }));

  const grounding = {
    positions: normalizedCards.map((card) => card.position),
    tenOfWandsWarning: hasTenOfWandsWarning(normalizedCards),
    yesNoVerdict:
      validated.spread === "yes_no"
        ? evaluateYesNo(normalizedCards, validated.allowReversed).verdictTh
        : undefined,
  };

  const model = process.env.GEMINI_TAROT_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const userPrompt = buildTarotUserPrompt({
    topic: validated.topic,
    spread: validated.spread,
    allowReversed: validated.allowReversed,
    cards: normalizedCards,
    question: validated.question,
  });

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: TAROT_SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: TAROT_RESPONSE_JSON_SCHEMA,
          maxOutputTokens: getAnswerTokenBudget(validated.spread) + THINKING_TOKEN_ALLOWANCE,
          thinkingConfig: { thinkingLevel: "low" },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      logFallback("upstream_error", "http_error", { status: res.status });
      return localResponse(validated, "unavailable");
    }

    const rawResponseText = await res.text();
    let geminiPayload: unknown;
    try {
      geminiPayload = JSON.parse(rawResponseText);
    } catch {
      logFallback("schema_invalid", "invalid_gemini_json");
      return localResponse(validated, "unavailable");
    }

    const { text, finishReason } = extractGeminiCandidateText(geminiPayload);
    if (finishReason !== "STOP") {
      logFallback("schema_invalid", "finish_reason");
      return localResponse(validated, "unavailable");
    }
    if (text === null) {
      logFallback("schema_invalid", "empty_text");
      return localResponse(validated, "unavailable");
    }

    const reading = parseAndValidateTarotAiResponse(text, grounding);
    if (reading === null) {
      logFallback("schema_invalid", "validation_failed");
      return localResponse(validated, "unavailable");
    }

    return jsonNoStore(reading, 200);
  } catch {
    if (timedOut) {
      logFallback("timeout", "gemini_timeout");
      return localResponse(validated, "timeout");
    }
    logFallback("upstream_error", "network_error");
    return localResponse(validated, "unavailable");
  } finally {
    clearTimeout(timeoutId);
  }
}
