import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AIMessage, type BaseMessage } from '@langchain/core/messages';
import { StringOutputParser } from '@langchain/core/output_parsers';
import type { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import type { z } from 'zod';
import type { Env } from '../../config/env.validation.js';
import { RetrievalEmbeddings } from './retrieval-embeddings.js';
import { parseListTexts } from './tool-call-lists.js';

export type AiErrorReason = 'RATE_LIMIT' | 'TIMEOUT' | 'INVALID_OUTPUT' | 'UNAVAILABLE';

/**
 * A failed model call, sorted by what the user can do about it.
 * The message holds only the reason and an HTTP status or error name: never the prompt or the
 * model's output, which contain document text (so it can be logged safely).
 */
export class AiError extends Error {
  constructor(
    readonly reason: AiErrorReason,
    detail: string,
  ) {
    super(`${reason} (${detail})`);
    this.name = 'AiError';
  }
}

/**
 * One try and one retry (timeouts, 429 and 5xx) per model. With the backup model that is
 * 4 × 60 s = 4 min at most per call, well under the worker's 10-minute "stuck" limit.
 */
const LLM_TIMEOUT_MS = 60_000;
const LLM_MAX_RETRIES = 1;

/**
 * Chat: someone is waiting, and the Vercel rewrite gives up after 120 s. One try per model:
 * 2 × 25 s, plus ~20 s at most for the question's embedding.
 */
const CHAT_TIMEOUT_MS = 25_000;
/** Room for a long list in Arabic; stops a model that rambles. */
const CHAT_MAX_TOKENS = 1_500;

/**
 * Structured output someone is waiting for (case recommendations): longer than a chat answer, but
 * both models must still fit under Vercel's 120 s. One try each: 2 × 45 s.
 */
const INTERACTIVE_JSON_TIMEOUT_MS = 45_000;
const INTERACTIVE_JSON_MAX_TOKENS = 2_000;

/** `background`: the worker, patient. `interactive`: a user is waiting for the answer. */
export type GenerateJsonMode = 'background' | 'interactive';

/**
 * The only place that talks to the AI models, via LangChain: the LLM (NVIDIA API catalog) and the
 * embeddings (NVIDIA or Jina, see EMBEDDING_PROVIDER).
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  /** The main LLM, then the backup, tried in this order (see withFallback). */
  private readonly models: ChatOpenAI[];
  /** The same two models, with the chat's shorter limits. */
  private readonly chatModels: ChatOpenAI[];
  /** The same two models again, for structured output a user is waiting for. */
  private readonly interactiveJsonModels: ChatOpenAI[];
  private readonly embeddings: RetrievalEmbeddings;
  private readonly queryEmbeddings: RetrievalEmbeddings;
  private readonly dimensions: number;

  /**
   * Which model makes the vectors, e.g. "jina-embeddings-v3@1024". Vectors of two models can't be
   * compared, so each document stores the one it was indexed with (`indexModel`): another value
   * means "not searchable, index again".
   */
  readonly embeddingId: string;

  constructor(config: ConfigService<Env, true>) {
    // A Set: the same model twice (backup = main) is tried once.
    const modelNames = new Set([
      config.get('LLM_MODEL', { infer: true }),
      config.get('LLM_FALLBACK_MODEL', { infer: true }),
    ]);
    const createModels = (limits: { timeout: number; maxRetries: number; maxTokens?: number }) =>
      [...modelNames].map(
        (model) =>
          new ChatOpenAI({
            model,
            apiKey: config.get('NVIDIA_API_KEY', { infer: true }),
            configuration: { baseURL: config.get('NVIDIA_BASE_URL', { infer: true }) },
            temperature: 0,
            ...limits,
            // Reasoning off (sent as is to NVIDIA): these models otherwise "think" for thousands of
            // characters first, which took up to 95 s, or used up the whole answer (22 Dec 2026).
            modelKwargs: { chat_template_kwargs: { enable_thinking: false } },
          }),
      );
    this.models = createModels({ timeout: LLM_TIMEOUT_MS, maxRetries: LLM_MAX_RETRIES });
    this.chatModels = createModels({
      timeout: CHAT_TIMEOUT_MS,
      maxRetries: 0,
      maxTokens: CHAT_MAX_TOKENS,
    });
    this.interactiveJsonModels = createModels({
      timeout: INTERACTIVE_JSON_TIMEOUT_MS,
      maxRetries: 0,
      maxTokens: INTERACTIVE_JSON_MAX_TOKENS,
    });
    this.dimensions = config.get('EMBEDDING_DIMENSIONS', { infer: true });
    const provider = config.get('EMBEDDING_PROVIDER', { infer: true });
    const model = config.get('EMBEDDING_MODEL', { infer: true });
    this.embeddingId = `${model}@${this.dimensions}`;
    const embeddingParams = {
      provider,
      model,
      dimensions: this.dimensions,
      ...(provider === 'jina'
        ? { apiKey: config.get('JINA_API_KEY', { infer: true }) ?? '' } // env validation requires it
        : {
            apiKey: config.get('NVIDIA_API_KEY', { infer: true }),
            baseUrl: config.get('NVIDIA_BASE_URL', { infer: true }),
          }),
    };
    // Indexing runs in the background, so it can be patient: embeddings answered in < 1 s per
    // batch in the Day 1 spike, 30 s leaves room for a slow day, with 4 retries (429, 5xx,
    // timeouts) and backoff.
    this.embeddings = new RetrievalEmbeddings({ ...embeddingParams, timeoutMs: 30_000, maxRetries: 4 });
    // A search question: someone is waiting, so ~20 s at most (10 s, one retry) before the
    // "recherche indisponible" message, instead of minutes when the API hangs.
    this.queryEmbeddings = new RetrievalEmbeddings({ ...embeddingParams, timeoutMs: 10_000, maxRetries: 1 });
  }

  /**
   * Embeddings of document chunks (passage mode), in the same order as `texts`.
   * Throws AiError; INVALID_OUTPUT when the API returns the wrong number or size of vectors
   * (which would break the vector index silently).
   */
  async embedPassages(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    let vectors: number[][];
    try {
      vectors = await this.embeddings.embedDocuments(texts);
    } catch (error) {
      throw toAiError(error);
    }
    if (vectors.length !== texts.length) {
      throw new AiError('INVALID_OUTPUT', `${vectors.length} vectors for ${texts.length} texts`);
    }
    vectors.forEach((vector) => this.checkVector(vector));
    return vectors;
  }

  /** Embedding of a search question (query mode). Throws AiError. */
  async embedQuery(text: string): Promise<number[]> {
    let vector: number[] | undefined;
    try {
      vector = await this.queryEmbeddings.embedQuery(text);
    } catch (error) {
      throw toAiError(error);
    }
    if (!vector) throw new AiError('INVALID_OUTPUT', 'no vector');
    this.checkVector(vector);
    return vector;
  }

  /** The index expects EMBEDDING_DIMENSIONS finite numbers per vector. */
  private checkVector(vector: number[]): void {
    if (vector.length !== this.dimensions || !vector.every(Number.isFinite)) {
      throw new AiError('INVALID_OUTPUT', `vector of ${vector.length} dimensions`);
    }
  }

  /**
   * Structured output: the prompt piped into the model, which must answer through a tool call
   * matching `schema` (checked by zod). `name` is the tool's name the model sees; `mode` sets how
   * long we wait. Throws AiError.
   */
  async generateJson<T extends Record<string, unknown>>(
    prompt: ChatPromptTemplate,
    schema: z.ZodType<T>,
    input: Record<string, string>,
    name: string,
    mode: GenerateJsonMode = 'background',
  ): Promise<T> {
    const models = mode === 'interactive' ? this.interactiveJsonModels : this.models;
    return this.withFallback(models, async (model) => {
      // includeRaw: an answer that doesn't match the schema gives `parsed: null` instead of an
      // error, so it can be repaired before giving up on the model.
      const { raw, parsed } = await prompt
        .pipe(
          model.withStructuredOutput<T>(schema, {
            name,
            method: 'functionCalling',
            includeRaw: true,
          }),
        )
        .invoke(input);
      if (parsed) return parsed;
      const args = AIMessage.isInstance(raw) ? raw.tool_calls?.[0]?.args : undefined;
      const repaired = args && schema.safeParse(parseListTexts(args));
      if (!repaired?.success) throw new AiError('INVALID_OUTPUT', 'no valid tool call');
      return repaired.data;
    });
  }

  /**
   * Free text, for the chat: prompt → model → string (an LCEL chain). An empty answer counts as a
   * failure, so the backup model gets a try. Throws AiError.
   */
  async generateText(
    prompt: ChatPromptTemplate,
    input: Record<string, string | BaseMessage[]>,
  ): Promise<string> {
    return this.withFallback(this.chatModels, async (model) => {
      const text = await prompt.pipe(model).pipe(new StringOutputParser()).invoke(input);
      if (!text.trim()) throw new AiError('INVALID_OUTPUT', 'empty answer');
      return text;
    });
  }

  /**
   * Runs `call` with the main LLM and, if it fails for any reason, with the backup: NVIDIA's free
   * models go down one at a time (Qwen on 22 Dec 2026). Our own loop instead of LangChain's
   * `withFallbacks`, which switches silently: the log must say that the main model is failing.
   * Throws the last AiError when every model failed.
   */
  private async withFallback<T>(
    models: ChatOpenAI[],
    call: (model: ChatOpenAI) => Promise<T>,
  ): Promise<T> {
    let failure = new AiError('UNAVAILABLE', 'no model');
    for (const model of models) {
      try {
        return await call(model);
      } catch (error) {
        failure = toAiError(error);
        // The reason only, never the prompt or the answer (see AiError).
        this.logger.warn(`${model.model} failed: ${failure.message}`);
      }
    }
    throw failure;
  }
}

function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (!(error instanceof Error)) return new AiError('UNAVAILABLE', 'unknown');
  const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined;
  if (status === 429) return new AiError('RATE_LIMIT', '429');
  if (error.name === 'TimeoutError' || error.name === 'AbortError') {
    return new AiError('TIMEOUT', error.name);
  }
  return new AiError('UNAVAILABLE', status ? String(status) : error.name);
}
