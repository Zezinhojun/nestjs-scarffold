import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { IsString, Matches, validateSync } from 'class-validator';

export class Env {
  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\//)
  MONGODB_URI!: string;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, { ...raw });
  const errors = validateSync(env);

  if (errors.length > 0) {
    const fields = errors.map((error) => error.property).join(', ');
    throw new Error(`Configuração inválida em: ${fields}`);
  }
  return env;
}
