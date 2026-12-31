import 'reflect-metadata';

import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

const isPostgres = (env: Env): boolean => env.DB_TYPE === 'postgres';

export class Env {
  @IsIn(['sqlite', 'postgres'])
  DB_TYPE: 'sqlite' | 'postgres' = 'sqlite';

  @IsString()
  @IsNotEmpty()
  DB_SQLITE_PATH: string = 'data/app.sqlite';

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  POSTGRES_HOST?: string;

  @ValidateIf(isPostgres)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  POSTGRES_PORT?: number;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  POSTGRES_USER?: string;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  POSTGRES_PASSWORD?: string;

  @ValidateIf(isPostgres)
  @IsString()
  @IsNotEmpty()
  POSTGRES_DB?: string;

  @IsIn(['true', 'false'])
  POSTGRES_SSL: 'true' | 'false' = 'false';
}

export function validateEnv(raw: Record<string, unknown>): Env {
  // `DB_TYPE=` no .env vale o mesmo que não declarar.
  const declared = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  const env = plainToInstance(Env, declared);
  const errors = validateSync(env);

  if (errors.length > 0) {
    const fields = errors.map((error) => error.property).join(', ');
    throw new Error(`Configuração inválida em: ${fields}`);
  }
  return env;
}
