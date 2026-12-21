import { Embeddings, type EmbeddingsParams } from '@langchain/core/embeddings';

export interface NvidiaEmbeddingsParams extends EmbeddingsParams {
  apiKey: string;
  model: string;
  baseUrl?: string;
  /** Output size, for models that support choosing it. Omit to use the model default. */
  dimensions?: number;
  /** Texts per API request. */
  batchSize?: number;
  /** Milliseconds before one request is abandoned (then retried like a 5xx). */
  timeoutMs?: number;
}

type NvidiaEmbeddingResponse = {
  data: { index: number; embedding: number[] }[];
};

/** HTTP error carrying `status`, so LangChain's AsyncCaller retries 429/5xx but not 4xx. */
class NvidiaApiError extends Error {
  constructor(
    readonly status: number,
    body: string,
  ) {
    super(`NVIDIA embeddings API error ${status}: ${body.slice(0, 300)}`);
  }
}

/**
 * Embeddings for NVIDIA retrieval models, which need `input_type`:
 * "passage" when indexing documents, "query" when searching.
 * (The standard OpenAIEmbeddings class doesn't send it.)
 */
export class NvidiaEmbeddings extends Embeddings {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly dimensions?: number;
  private readonly batchSize: number;
  private readonly timeoutMs: number;

  constructor(params: NvidiaEmbeddingsParams) {
    super({ maxRetries: 4, ...params });
    this.apiKey = params.apiKey;
    this.model = params.model;
    this.baseUrl = (
      params.baseUrl ?? 'https://integrate.api.nvidia.com/v1'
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

  private embed(
    input: string[],
    inputType: 'passage' | 'query',
  ): Promise<number[][]> {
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
          input_type: inputType,
          encoding_format: 'float',
          truncate: 'END',
          ...(this.dimensions ? { dimensions: this.dimensions } : {}),
        }),
        // Without it a hung request would block the caller forever. Fails with a TimeoutError,
        // which LangChain's AsyncCaller retries.
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) {
        throw new NvidiaApiError(res.status, await res.text());
      }
      const body = (await res.json()) as NvidiaEmbeddingResponse;
      return [...body.data]
        .sort((a, b) => a.index - b.index)
        .map((d) => d.embedding);
    });
  }
}
