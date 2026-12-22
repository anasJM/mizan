import { Embeddings, type EmbeddingsParams } from '@langchain/core/embeddings';

export const EMBEDDING_PROVIDERS = ['nvidia', 'jina'] as const;
export type EmbeddingProvider = (typeof EMBEDDING_PROVIDERS)[number];

type InputMode = 'passage' | 'query';

/**
 * What differs between the providers. Both take `POST <baseUrl>/embeddings` with a list of texts
 * and answer `{ data: [{ index, embedding }] }`, but each has its own way to say "passage" (when
 * indexing documents) or "query" (when searching), and to cut a text that is too long.
 */
const PROVIDERS: Record<
  EmbeddingProvider,
  {
    baseUrl: string;
    defaultModel: string;
    modeParams: (mode: InputMode) => Record<string, unknown>;
  }
> = {
  nvidia: {
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'nvidia/nemotron-3.5-embed-1b',
    modeParams: (mode) => ({
      input_type: mode,
      encoding_format: 'float',
      truncate: 'END',
    }),
  },
  jina: {
    baseUrl: 'https://api.jina.ai/v1',
    defaultModel: 'jina-embeddings-v3',
    modeParams: (mode) => ({ task: `retrieval.${mode}`, truncate: true }),
  },
};

export function defaultEmbeddingModel(provider: EmbeddingProvider): string {
  return PROVIDERS[provider].defaultModel;
}

export interface RetrievalEmbeddingsParams extends EmbeddingsParams {
  provider: EmbeddingProvider;
  apiKey: string;
  model: string;
  /** Omit to use the provider's own URL. */
  baseUrl?: string;
  /** Output size, for models that support choosing it. Omit to use the model default. */
  dimensions?: number;
  /** Texts per API request. */
  batchSize?: number;
  /** Milliseconds before one request is abandoned (then retried like a 5xx). */
  timeoutMs?: number;
}

type EmbeddingResponse = {
  data: { index: number; embedding: number[] }[];
};

/** HTTP error carrying `status`, so LangChain's AsyncCaller retries 429/5xx but not 4xx. */
class EmbeddingApiError extends Error {
  constructor(
    provider: EmbeddingProvider,
    readonly status: number,
    body: string,
  ) {
    super(`${provider} embeddings API error ${status}: ${body.slice(0, 300)}`);
  }
}

/**
 * Embeddings for retrieval models, which embed a document passage and a search question
 * differently. (The standard OpenAIEmbeddings class doesn't send that mode.)
 * One class for NVIDIA and Jina: see PROVIDERS.
 */
export class RetrievalEmbeddings extends Embeddings {
  private readonly provider: EmbeddingProvider;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly dimensions?: number;
  private readonly batchSize: number;
  private readonly timeoutMs: number;

  constructor(params: RetrievalEmbeddingsParams) {
    super({ maxRetries: 4, ...params });
    this.provider = params.provider;
    this.apiKey = params.apiKey;
    this.model = params.model;
    this.baseUrl = (
      params.baseUrl ?? PROVIDERS[params.provider].baseUrl
    ).replace(/\/+$/, '');
    this.dimensions = params.dimensions;
    this.batchSize = params.batchSize ?? 32;
    this.timeoutMs = params.timeoutMs ?? 30_000;
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      vectors.push(...(await this.embed(batch, 'passage')));
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embed([text], 'query');
    return vector;
  }

  private embed(input: string[], mode: InputMode): Promise<number[][]> {
    return this.caller.call(async () => {
      const res = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          input,
          ...PROVIDERS[this.provider].modeParams(mode),
          ...(this.dimensions ? { dimensions: this.dimensions } : {}),
        }),
        // Without it a hung request would block the caller forever. Fails with a TimeoutError,
        // which LangChain's AsyncCaller retries.
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) {
        throw new EmbeddingApiError(
          this.provider,
          res.status,
          await res.text(),
        );
      }
      const body = (await res.json()) as EmbeddingResponse;
      return [...body.data]
        .sort((a, b) => a.index - b.index)
        .map((d) => d.embedding);
    });
  }
}
