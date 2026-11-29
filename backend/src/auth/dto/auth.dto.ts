import { IsString, IsNotEmpty, IsEmail, IsEnum, IsOptional, MinLength, MaxLength, Length } from 'class-validator';
import { Language } from '../../generated/prisma/client.js';

// Same values as the frontend (frontend/src/utils/limits.ts): change both together
export const MAX_DISPLAY_NAME_LENGTH = 42;
export const MAX_BIO_LENGTH = 300;        // "About me"
export const MAX_PASSWORD_LENGTH = 64;    // NIST guidance, below bcrypt's 72-byte limit

export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'Username should not be empty' })
  @MinLength(2, { message: 'Username must be at least 2 characters long' })
  username: string;

  @IsString()
  @IsNotEmpty({ message: 'Email should not be empty' })
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;

  @IsString()
  @IsOptional() // Optional to support 42 OAuth login
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Password must be at most ${MAX_PASSWORD_LENGTH} characters long` })
  password?: string;
}

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: 'Username or Email should not be empty' })
  @MinLength(2, { message: 'Username or Email must be at least 2 characters long' })
  identifier: string;

  @IsString()
  @IsNotEmpty({ message: 'Password should not be empty' })
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password: string;
}

export class TwoFactorCodeDto {
  @IsString()
  @IsNotEmpty({ message: '2FA code should not be empty' })
  @Length(6, 6, { message: '2FA code must be exactly 6 digits' })
  code: string;
}

export class TwoFactorLoginDto {
  @IsString()
  @IsNotEmpty({ message: 'User ID should not be empty' })
  userId: string;

  @IsString()
  @IsNotEmpty({ message: '2FA code should not be empty' })
  @Length(6, 6, { message: '2FA code must be exactly 6 digits' })
  code: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Length(1, MAX_DISPLAY_NAME_LENGTH, { message: `Display name must be 1 to ${MAX_DISPLAY_NAME_LENGTH} characters long` })
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_BIO_LENGTH, { message: `About me must be at most ${MAX_BIO_LENGTH} characters long` })
  bio?: string;

  @IsOptional()
  @IsEnum(Language) // 👈 允许接收 EN, FR, ZH 等枚举值
  language?: Language;
}

export class ChangePasswordDto {
  @IsString()
  oldPassword: string;

  @IsString()
  @MinLength(6, { message: 'New password must be at least 6 characters long' })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `New password must be at most ${MAX_PASSWORD_LENGTH} characters long` })
  newPassword: string;
}