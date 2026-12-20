/**
 * Runs pipeline 1 (classify + summarize) on local files, without the database or Cloudinary:
 * same text extraction, prompt, model and clean-up as the app. Uses the NVIDIA quota: one call per file.
 *
 * Run from backend/:
 *   npx tsx scripts/analyze-file.ts ../docs/demo-documents/convocation-audience.pdf [more files…]
 */
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { validate, type Env } from '../src/config/env.validation.js';
import { AiService } from '../src/modules/ai/ai.service.js';
import { analyzeDocument } from '../src/modules/ai/chains/document-analysis.chain.js';
import { extractText } from '../src/modules/documents/text-extraction.js';

process.loadEnvFile('.env');

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: npx tsx scripts/analyze-file.ts <file.pdf|file.docx> [...]');
  process.exit(1);
}

const config = new ConfigService<Env, true>(validate(process.env));
const ai = new AiService(config);

for (const file of files) {
  const extension = extname(file).toLowerCase();
  const fileType = extension === '.pdf' ? 'PDF' : extension === '.docx' ? 'DOCX' : null;
  if (!fileType) {
    console.log(`\n=== ${file}: skipped (PDF or DOCX only)`);
    continue;
  }
  const text = await extractText(await readFile(file), fileType);
  const title = basename(file, extension).replace(/[-_]+/g, ' ');
  const start = Date.now();
  try {
    const result = await analyzeDocument(ai, title, text);
    console.log(`\n=== ${basename(file)} · ${text.length} chars · ${((Date.now() - start) / 1000).toFixed(1)} s`);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.log(`\n=== ${basename(file)}: FAILED ${error instanceof Error ? error.message : String(error)}`);
  }
}
