import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import { CASE_TYPES, type CaseType } from '../cases.types.js';
import {
  COURT_MAX,
  DESCRIPTION_MAX,
  MAX_ASSIGNEES,
  OPPOSING_PARTY_MAX,
  TITLE_MAX,
  TITLE_MIN,
} from './case-rules.js';

/**
 * A new case. The status starts at OPEN and the reference is generated.
 * "At least one lawyer" is checked by CasesService, since a lawyer who
 * creates a case is added to it automatically.
 */
export class CreateCaseDto {
  @IsMongoId()
  client: string;

  @TrimToUndefined()
  @IsString()
  @Length(TITLE_MIN, TITLE_MAX)
  title: string;

  @IsIn(CASE_TYPES)
  type: CaseType;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(COURT_MAX)
  court?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(OPPOSING_PARTY_MAX)
  opposingParty?: string;

  // ValidateIf instead of IsOptional: may be left out, but null is refused.
  @ValidateIf((_dto: CreateCaseDto, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_ASSIGNEES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assignedLawyers?: string[];

  @ValidateIf((_dto: CreateCaseDto, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_ASSIGNEES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assignedAssistants?: string[];
}
