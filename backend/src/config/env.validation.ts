import { z } from 'zod';

/**
 * Environment variables the app needs to start.
 * A variable becomes required here on the day its feature lands
 * (NVIDIA_* on Day 6); see .env.example.
 */
const envSchema = z.object({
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
});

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
