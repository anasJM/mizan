import mammoth from 'mammoth';
import { PasswordException, PDFParse, VerbosityLevel } from 'pdf-parse';
import type { DocumentFileType } from './documents.types.js';

/** Stored text is capped: enough for search and the AI, far below MongoDB's 16 MB per document. */
export const MAX_TEXT_LENGTH = 500_000;

/** Why a file can't be read: it isn't stored, the user gets a 400 with a French message. */
export class TextExtractionError extends Error {
  constructor(
    readonly reason: 'UNREADABLE' | 'PASSWORD',
    cause?: unknown,
  ) {
    super(`Text extraction failed: ${reason}`, { cause });
    this.name = 'TextExtractionError';
  }
}

/**
 * The text of a PDF (pdf-parse) or DOCX (mammoth), whitespace tidied, capped at
 * MAX_TEXT_LENGTH. An empty string means the file has no text layer (a scanned PDF):
 * the caller decides what to do. No AI here; plain functions, also used by scripts.
 */
export async function extractText(buffer: Buffer, fileType: DocumentFileType): Promise<string> {
  const raw = fileType === 'PDF' ? await extractPdf(buffer) : await extractDocx(buffer);
  return normalizeText(raw).slice(0, MAX_TEXT_LENGTH);
}

async function extractPdf(buffer: Buffer): Promise<string> {
  // pdf.js may keep the buffer; give it a copy it can own.
  const parser = new PDFParse({ data: new Uint8Array(buffer), verbosity: VerbosityLevel.ERRORS });
  try {
    const result = await parser.getText({ pageJoiner: '' });
    return result.text;
  } catch (error) {
    throw new TextExtractionError(
      error instanceof PasswordException ? 'PASSWORD' : 'UNREADABLE',
      error,
    );
  } finally {
    await parser.destroy();
  }
}

async function extractDocx(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch (error) {
    // A zip that isn't a Word document, or a damaged one.
    throw new TextExtractionError('UNREADABLE', error);
  }
}

/** Spaces collapsed, at most one blank line in a row (paragraphs kept for chunking on Day 7). */
function normalizeText(text: string): string {
  return text
    .replace(/\0/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
