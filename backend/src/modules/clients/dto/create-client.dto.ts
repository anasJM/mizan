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
import { TrimToUndefined, toLower, toUpper } from '../../../common/utils/transforms.js';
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
 * PERSON: firstName + lastName required. COMPANY: companyName required,
 * firstName + lastName (the legal representative) optional.
 * Empty strings count as "not given".
 */
export class CreateClientDto {
  @IsIn(CLIENT_TYPES)
  type: ClientType;

  // @ValidateIf: check the field when it's required for this type, or when it was sent.
  @ValidateIf((dto: CreateClientDto) => dto.type === 'PERSON' || dto.firstName !== undefined)
  @TrimToUndefined()
  @IsString()
  @Length(1, NAME_MAX)
  firstName?: string;

  @ValidateIf((dto: CreateClientDto) => dto.type === 'PERSON' || dto.lastName !== undefined)
  @TrimToUndefined()
  @IsString()
  @Length(1, NAME_MAX)
  lastName?: string;

  @ValidateIf((dto: CreateClientDto) => dto.type === 'COMPANY' || dto.companyName !== undefined)
  @TrimToUndefined()
  @IsString()
  @Length(COMPANY_NAME_MIN, COMPANY_NAME_MAX)
  companyName?: string;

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

  @IsOptional()
  @TrimToUndefined(toLower)
  @IsEmail()
  @MaxLength(EMAIL_MAX)
  email?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @Matches(PHONE_PATTERN)
  phone?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(ADDRESS_MAX)
  address?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(CITY_MAX)
  city?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(NOTES_MAX)
  notes?: string;
}
