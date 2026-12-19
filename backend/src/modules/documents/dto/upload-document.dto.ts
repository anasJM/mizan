import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import {
  DOCUMENT_CATEGORIES,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
  type DocumentCategory,
} from '../documents.types.js';
import { NormalizeTags } from './tags.js';

/**
 * The text fields of the multipart upload (`file` itself comes through FileInterceptor).
 * Multipart values are strings; tags may be sent once per tag.
 */
export class UploadDocumentDto {
  @IsMongoId()
  case: string;

  // Defaults to the file name without its extension.
  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @Length(1, MAX_TITLE_LENGTH)
  title?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory;

  @IsOptional()
  @NormalizeTags()
  @IsArray()
  @ArrayMaxSize(MAX_TAGS)
  @IsString({ each: true })
  @Length(1, MAX_TAG_LENGTH, { each: true })
  tags?: string[];
}
