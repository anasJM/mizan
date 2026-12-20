import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import type { z } from 'zod';
import type { Env } from '../../config/env.validation.js';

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
 * The only place that talks to the LLM (NVIDIA API catalog, OpenAI-compatible, via LangChain).
 * Day 7 adds the embeddings and the vector store here.
 */
@Injectable()
export class AiService {
  private readonly model: ChatOpenAI;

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
