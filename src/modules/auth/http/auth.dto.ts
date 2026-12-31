import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const normalize = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : (value as unknown);

export class RegisterDto {
  @Transform(normalize)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class EmailDto {
  @Transform(normalize)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class ConfirmEmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class LoginDto {
  @Transform(normalize)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;

  /** Devolvido por `verify-device`; sem ele o login pede um código. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceToken?: string;
}

export class VerifyDeviceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  challengeId!: string;

  @Matches(/^\d{6}$/)
  code!: string;
}

export class ChallengeResponseDto {
  challengeId!: string;
}

export class SessionResponseDto {
  id!: string;
  createdAt!: string;
  lastUsedAt!: string;
  userAgent!: string;
  ip!: string;
  current!: boolean;
}

export class RefreshDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken!: string;
}

export class MeResponseDto {
  id!: string;
  email!: string;
}

export class TokensResponseDto {
  accessToken!: string;
  refreshToken!: string;
  /** Segundos de validade do access token. */
  expiresIn!: number;
}

export class VerifiedResponseDto extends TokensResponseDto {
  deviceToken!: string;
}
