import { plainToInstance } from 'class-transformer';
import { IsString, Matches, MinLength, validateSync } from 'class-validator';

export class AuthConfig {
  @IsString()
  @MinLength(32)
  JWT_SECRET!: string;

  @IsString()
  @Matches(/^rediss?:\/\//)
  REDIS_URL!: string;
}

export function validateAuthConfig(raw: Record<string, unknown>): AuthConfig {
  const config = plainToInstance(AuthConfig, { ...raw });
  const errors = validateSync(config);

  if (errors.length > 0) {
    const fields = errors.map((error) => error.property).join(', ');
    throw new Error(`Configuração inválida em: ${fields}`);
  }
  return config;
}
