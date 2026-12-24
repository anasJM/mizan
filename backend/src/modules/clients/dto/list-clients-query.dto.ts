import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { sortValues, type Sort } from '../../../common/utils/sorting.js';
import {
  CLIENT_STATUS_FILTERS,
  CLIENT_TYPES,
  type ClientStatusFilter,
  type ClientType,
} from '../clients.types.js';

export const CLIENT_SORTS = ['name', 'city', 'updatedAt'] as const;
export type ClientSort = (typeof CLIENT_SORTS)[number];

/** `GET /clients?page=&limit=&q=&sort=&status=&type=` */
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
}
