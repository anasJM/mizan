import { IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from '../search.types.js';

/**
 * `POST /search/semantic`. A POST, not a GET: the question stays out of the URL, so out of the
 * Vercel and Render access logs and the browser history.
 */
export class SemanticSearchDto {
  // Spaces collapsed; blank → undefined → 400.
  @TrimToUndefined((text) => text.replace(/\s+/g, ' '))
  @IsString()
  @MinLength(MIN_QUERY_LENGTH)
  @MaxLength(MAX_QUERY_LENGTH)
  q: string;

  // Limit the search to one case (checked: 404 when it isn't the user's).
  @IsOptional()
  @IsMongoId()
  case?: string;
}
