import { DataSourceOptions } from 'typeorm';

import { migrations } from '../../migrations/index.js';
import { Env } from '../config/env.js';

export function databaseOptions(env: Env): DataSourceOptions {
  const common = { synchronize: false, migrations };

  if (env.DB_TYPE === 'postgres') {
    return {
      ...common,
      type: 'postgres',
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
      username: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
      database: env.POSTGRES_DB,
      ssl: env.POSTGRES_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
      // Várias instâncias subindo juntas não devem disputar a migration.
      migrationsRun: false,
    };
  }

  return { ...common, type: 'better-sqlite3', database: env.DB_SQLITE_PATH, migrationsRun: true };
}
