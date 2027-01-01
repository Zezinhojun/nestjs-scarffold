import { plainToInstance } from 'class-transformer';
import { Equals, Matches, validateSync } from 'class-validator';

export class ChatConfig {
  /** A detecção de apelido repetido é a do PostgreSQL. */
  @Equals('postgres')
  DB_TYPE!: string;

  @Matches(/^rediss?:\/\//)
  REDIS_URL!: string;

  @Matches(/^https?:\/\//)
  AUTH_URL!: string;
}

export function validateChatConfig(raw: Record<string, unknown>): ChatConfig {
  const config = plainToInstance(ChatConfig, { ...raw });
  const errors = validateSync(config);

  if (errors.length > 0) {
    const fields = errors.map((error) => error.property).join(', ');
    throw new Error(`Configuração inválida em: ${fields}`);
  }
  return config;
}
