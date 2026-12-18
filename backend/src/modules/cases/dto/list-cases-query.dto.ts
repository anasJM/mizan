import { IsIn, IsMongoId, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  CASE_STATUS_FILTERS,
  CASE_TYPES,
  type CaseStatusFilter,
  type CaseType,
} from '../cases.types.js';

/** `GET /cases?page=&limit=&q=&status=&client=&type=` (always limited to the cases the user can see). */
export class ListCasesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(CASE_STATUS_FILTERS)
  status: CaseStatusFilter = 'ONGOING';

  // Validated so a bad id is a 400, not a CastError (500).
  @IsOptional()
  @IsMongoId()
  client?: string;

  @IsOptional()
  @IsIn(CASE_TYPES)
  type?: CaseType;
}
