import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { sortValues, type Sort } from '../../../common/utils/sorting.js';
import { TrimToUndefined, toUpper } from '../../../common/utils/transforms.js';
import {
  CLIENT_STATUS_FILTERS,
  CLIENT_TYPES,
  type ClientStatusFilter,
  type ClientType,
} from '../clients.types.js';
import { CIN_PATTERN, ICE_PATTERN } from './client-rules.js';

export const CLIENT_SORTS = ['name', 'city', 'updatedAt'] as const;
export type ClientSort = (typeof CLIENT_SORTS)[number];

/** `GET /clients?page=&limit=&q=&sort=&status=&type=&cin=&ice=` */
export class ListClientsQueryDto extends PaginationQueryDto {
  /** `name`, or `-name` for the other way round. Without it: last updated first. */
  @IsOptional()
  @IsIn(sortValues(CLIENT_SORTS))
  sort?: Sort<ClientSort>;

  @IsOptional()
  @IsIn(CLIENT_STATUS_FILTERS)
  status: ClientStatusFilter = 'ACTIVE';

  @IsOptional()
  @IsIn(CLIENT_TYPES)
  type?: ClientType;

  /** The client with exactly this CIN: the form warns before a duplicate is sent. */
  @IsOptional()
  @TrimToUndefined(toUpper)
  @IsString()
  @Matches(CIN_PATTERN)
  cin?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @Matches(ICE_PATTERN)
  ice?: string;
}
