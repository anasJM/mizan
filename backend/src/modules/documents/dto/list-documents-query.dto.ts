import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsDay } from '../../../common/utils/is-day.js';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { sortValues, type Sort } from '../../../common/utils/sorting.js';
import { MAX_CHUNKS } from '../../ai/document-chunks.js';
import {
  DOCUMENT_CATEGORIES,
  MAX_TAG_LENGTH,
  PROCESSING_STATUSES,
  type DocumentCategory,
  type ProcessingStatus,
} from '../documents.types.js';
import { normalizeTag } from './tags.js';

export const DOCUMENT_SORTS = ['title', 'createdAt'] as const;
export type DocumentSort = (typeof DOCUMENT_SORTS)[number];

/**
 * `GET /documents?page=&limit=&q=&sort=&case=&category=&status=&tag=&analyzedFrom=`, always limited
 * to the documents of the cases the user can see.
 */
export class ListDocumentsQueryDto extends PaginationQueryDto {
  /** `title`, or `-title` for the other way round. Without it: last added first. */
  @IsOptional()
  @IsIn(sortValues(DOCUMENT_SORTS))
  sort?: Sort<DocumentSort>;

  // Validated so a bad id is a 400, not a CastError (500).
  @IsOptional()
  @IsMongoId()
  case?: string;

  @IsOptional()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory;

  @IsOptional()
  @IsIn(PROCESSING_STATUSES)
  status?: ProcessingStatus;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? normalizeTag(value) : value))
  @IsString()
  @MaxLength(MAX_TAG_LENGTH)
  tag?: string;

  /** Analysed by the AI on this day or later. */
  @IsOptional()
  @IsDay()
  analyzedFrom?: string;
}

/** `GET /documents/:id/text?passage=3`: the position of a passage found by the search, from 0. */
export class DocumentTextQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_CHUNKS - 1)
  passage?: number;
}

/** `GET /documents/:id/file?download=true|false`. */
export class FileLinkQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true' || value === '1' || value === true)
  @IsBoolean()
  download: boolean = false;
}
