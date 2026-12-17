import { z } from 'zod';

/**
 * Environment variables the app needs to start.
 * A variable becomes required here on the day its feature lands
 * (JWT_SECRET on Day 2, NVIDIA_* and CLOUDINARY_* later); see .env.example.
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
