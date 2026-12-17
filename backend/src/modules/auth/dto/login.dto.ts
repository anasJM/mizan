import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(200)
  email: string;

  // No strength rules at sign-in: they belong to account creation.
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}
