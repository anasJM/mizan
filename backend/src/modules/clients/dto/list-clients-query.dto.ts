import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  CLIENT_STATUS_FILTERS,
  CLIENT_TYPES,
  type ClientStatusFilter,
  type ClientType,
} from '../clients.types.js';

/** `GET /clients?page=&limit=&q=&status=&type=` */
export class ListClientsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(CLIENT_STATUS_FILTERS)
  status: ClientStatusFilter = 'ACTIVE';

  @IsOptional()
  @IsIn(CLIENT_TYPES)
  type?: ClientType;
}
