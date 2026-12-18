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
import { TrimToNull } from '../../../common/utils/transforms.js';
import { CASE_TYPES, type CaseType } from '../cases.types.js';
import {
  COURT_MAX,
  DESCRIPTION_MAX,
  MAX_ASSIGNEES,
  OPPOSING_PARTY_MAX,
  TITLE_MAX,
  TITLE_MIN,
} from './case-rules.js';

const sent = (_dto: UpdateCaseDto, value: unknown): boolean => value !== undefined;

/**
 * Only the fields sent are changed. `null` (or an empty string) clears an
 * optional text field. The client and the status can't be changed here.
 * Assignee rules (at least one lawyer, roles, a lawyer can't remove themselves)
 * are checked by CasesService on the merged case.
 */
export class UpdateCaseDto {
  // Not @IsOptional: that would accept null, and a case always has a title and a type.
  @ValidateIf(sent)
  @TrimToNull()
  @IsString()
  @Length(TITLE_MIN, TITLE_MAX)
  title?: string;

  @ValidateIf(sent)
  @IsIn(CASE_TYPES)
  type?: CaseType;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(DESCRIPTION_MAX)
  description?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(COURT_MAX)
  court?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(OPPOSING_PARTY_MAX)
  opposingParty?: string | null;

  @ValidateIf(sent)
  @IsArray()
  @ArrayMaxSize(MAX_ASSIGNEES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assignedLawyers?: string[];

  @ValidateIf(sent)
  @IsArray()
  @ArrayMaxSize(MAX_ASSIGNEES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  assignedAssistants?: string[];
}
