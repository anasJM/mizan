import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import type { z } from 'zod';
import type { Env } from '../../config/env.validation.js';
import { RetrievalEmbeddings } from './retrieval-embeddings.js';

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
 * The only place that talks to the AI models, via LangChain: the LLM (NVIDIA API catalog) and the
 * embeddings (NVIDIA or Jina, see EMBEDDING_PROVIDER).
 */
@Injectable()
export class AiService {
  private readonly model: ChatOpenAI;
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
    this.model = new ChatOpenAI({
      model: config.get('LLM_MODEL', { infer: true }),
      apiKey: config.get('NVIDIA_API_KEY', { infer: true }),
      configuration: { baseURL: config.get('NVIDIA_BASE_URL', { infer: true }) },
      temperature: 0,
      // The free endpoint can be very slow (15–165 s for one short document on 20 Dec 2026).
      // One retry (timeouts, 429 and 5xx): at most ~5 min per document, under the worker's
      // 10-minute "stuck" limit.
      timeout: 150_000,
      maxRetries: 1,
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
   * matching `schema` (checked by zod). `name` is the tool's name the model sees.
   */
  async generateJson<T extends Record<string, unknown>>(
    prompt: ChatPromptTemplate,
    schema: z.ZodType<T>,
    input: Record<string, string>,
    name: string,
  ): Promise<T> {
    const chain = prompt.pipe(
      this.model.withStructuredOutput<T>(schema, { name, method: 'functionCalling' }),
    );
    try {
      return await chain.invoke(input);
    } catch (error) {
      throw toAiError(error);
    }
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
  // The model answered, but not with a valid tool call (OutputParserException, ZodError).
  if (error.name === 'OutputParserException' || error.name === 'ZodError') {
    return new AiError('INVALID_OUTPUT', error.name);
  }
  return new AiError('UNAVAILABLE', status ? String(status) : error.name);
}
