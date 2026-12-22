import { z } from 'zod';
import {
  defaultEmbeddingModel,
  EMBEDDING_PROVIDERS,
} from '../modules/ai/retrieval-embeddings.js';

/**
 * Environment variables the app needs to start.
 * A variable becomes required here on the day its feature lands; see .env.example.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    MONGODB_URI: z
      .string()
      .regex(
        /^mongodb(\+srv)?:\/\//,
        'must start with mongodb:// or mongodb+srv://',
      ),
    FRONTEND_URL: z.url(),
    // Signs the auth cookie's JWT (HS256 needs 32+ bytes).
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    // Uploaded documents (private raw files on Cloudinary).
    CLOUDINARY_CLOUD_NAME: z.string().min(1),
    CLOUDINARY_API_KEY: z.string().min(1),
    CLOUDINARY_API_SECRET: z.string().min(1),
    // Top folder of every upload: keeps local test files apart from production ones.
    CLOUDINARY_FOLDER: z
      .string()
      .regex(/^[a-z0-9-]+$/, 'lowercase letters, digits and dashes only')
      .default('mizan-dev'),
    // AI (NVIDIA API catalog, OpenAI-compatible). Models measured on 22 Dec 2026, see
    // docs/03-architecture.md. The fallback answers when the main model fails.
    NVIDIA_API_KEY: z.string().min(1),
    NVIDIA_BASE_URL: z.url().default('https://integrate.api.nvidia.com/v1'),
    LLM_MODEL: z
      .string()
      .min(1)
      .default('nvidia/nemotron-3.5-super-vl-120b-a12b'),
    LLM_FALLBACK_MODEL: z
      .string()
      .min(1)
      .default('nvidia/nemotron-3.5-lightning-30b-a3b'),
    // Embeddings for semantic search (Day 7), from NVIDIA or Jina. After a change of provider, model
    // or dimensions the worker re-embeds every document by itself. The dimensions must also match
    // the Atlas Vector Search index (scripts/create-vector-index.ts reads the same value).
    EMBEDDING_PROVIDER: z.enum(EMBEDDING_PROVIDERS).default('nvidia'),
    // Required when EMBEDDING_PROVIDER is jina (checked below).
    JINA_API_KEY: z.string().optional(),
    // Default: the provider's model, see modules/ai/retrieval-embeddings.ts.
    EMBEDDING_MODEL: z.string().min(1).optional(),
    EMBEDDING_DIMENSIONS: z.coerce
      .number()
      .int()
      .min(256)
      .max(4096)
      .default(1024),
  })
  .superRefine((env, ctx) => {
    if (env.EMBEDDING_PROVIDER === 'jina' && !env.JINA_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['JINA_API_KEY'],
        message: 'is required when EMBEDDING_PROVIDER is jina',
      });
    }
    // Catches a switch of provider that forgot EMBEDDING_MODEL: every call would fail otherwise.
    const isJinaModel = env.EMBEDDING_MODEL?.startsWith('jina-');
    if (
      env.EMBEDDING_MODEL &&
      isJinaModel !== (env.EMBEDDING_PROVIDER === 'jina')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMBEDDING_MODEL'],
        message: `"${env.EMBEDDING_MODEL}" is not a ${env.EMBEDDING_PROVIDER} model (leave it out to use the default)`,
      });
    }
  })
  .transform((env) => ({
    ...env,
    EMBEDDING_MODEL:
      env.EMBEDDING_MODEL ?? defaultEmbeddingModel(env.EMBEDDING_PROVIDER),
  }));

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: throws at startup if the env is invalid. */
export function validate(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
