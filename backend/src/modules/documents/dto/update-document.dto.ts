import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { TrimToNull } from '../../../common/utils/transforms.js';
import {
  DOCUMENT_CATEGORIES,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
  type DocumentCategory,
} from '../documents.types.js';
import { NormalizeTags } from './tags.js';

const sent = (_dto: UpdateDocumentDto, value: unknown): boolean => value !== undefined;

/** Only the fields sent change. `category: null` (or "") clears the category; `tags: []` removes all tags. */
export class UpdateDocumentDto {
  // Not @IsOptional: that would accept null, and a document always has a title.
  @ValidateIf(sent)
  @TrimToNull()
  @IsString()
  @Length(1, MAX_TITLE_LENGTH)
  title?: string;

  @IsOptional()
  @TrimToNull()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory | null;

  @ValidateIf(sent)
  @NormalizeTags()
  @IsArray()
  @ArrayMaxSize(MAX_TAGS)
  @IsString({ each: true })
  @Length(1, MAX_TAG_LENGTH, { each: true })
  tags?: string[];
}
