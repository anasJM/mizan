import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { TrimToNull, toLower, toUpper } from '../../../common/utils/transforms.js';
import { CLIENT_TYPES, type ClientType } from '../clients.types.js';
import {
  ADDRESS_MAX,
  CIN_PATTERN,
  CITY_MAX,
  COMPANY_NAME_MAX,
  COMPANY_NAME_MIN,
  EMAIL_MAX,
  ICE_PATTERN,
  NAME_MAX,
  NOTES_MAX,
  PHONE_PATTERN,
} from './client-rules.js';

/**
 * Only the fields sent are changed. `null` (or an empty string) clears a field.
 * Rules that depend on the type (PERSON needs a name, COMPANY a company name)
 * are checked by ClientsService on the merged client, since `type` may not be sent.
 */
export class UpdateClientDto {
  // Not @IsOptional: that would also accept null, and a client always has a type.
  @ValidateIf((_dto: UpdateClientDto, value: unknown) => value !== undefined)
  @IsIn(CLIENT_TYPES)
  type?: ClientType;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @Length(1, NAME_MAX)
  firstName?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @Length(1, NAME_MAX)
  lastName?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @Length(COMPANY_NAME_MIN, COMPANY_NAME_MAX)
  companyName?: string | null;

  @IsOptional()
  @TrimToNull(toUpper)
  @IsString()
  @Matches(CIN_PATTERN)
  cin?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @Matches(ICE_PATTERN)
  ice?: string | null;

  @IsOptional()
  @TrimToNull(toLower)
  @IsEmail()
  @MaxLength(EMAIL_MAX)
  email?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @Matches(PHONE_PATTERN)
  phone?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(ADDRESS_MAX)
  address?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(CITY_MAX)
  city?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(NOTES_MAX)
  notes?: string | null;
}
