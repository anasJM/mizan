import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { UsersService } from '../modules/users/users.service.js';

/**
 * `npm run seed`: creates the first admin from SEED_ADMIN_* in .env.
 * Safe to run again: an existing email is left untouched.
 * Demo clients, cases and documents: `npm run seed:demo` (seed-demo.ts).
 */
async function seed(): Promise<void> {
  const logger = new Logger('Seed');
  // SEED_* aren't part of the app's validated config: read them from .env directly.
  try {
    process.loadEnvFile();
  } catch {
    // No .env file (e.g. vars set in the shell): fine.
  }
  // Boots the Nest modules (DB, services) without starting the HTTP server.
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const name = process.env.SEED_ADMIN_NAME ?? 'Administrateur';
    const email = process.env.SEED_ADMIN_EMAIL;
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!email || !password || password.length < 8) {
      throw new Error(
        'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (8+ characters) in backend/.env',
      );
    }

    const users = app.get(UsersService);
    if (await users.findByEmail(email)) {
      logger.log(`Admin ${email} already exists, nothing to do`);
    } else {
      await users.create({ name, email, password, role: 'ADMIN' });
      logger.log(`Admin ${email} created`);
    }
  } finally {
    await app.close();
  }
}

await seed();
