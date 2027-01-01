import { DataSource } from 'typeorm';

import { validateEnv } from '../../src/core/config/env.js';
import { databaseOptions } from '../../src/core/database/database.options.js';
import { testEnv } from './test-env.js';

/** Recria o esquema do banco de teste pelas migrations. */
export default async function setup(): Promise<void> {
  const dataSource = await new DataSource(databaseOptions(validateEnv(testEnv))).initialize();
  await dataSource.dropDatabase();
  await dataSource.runMigrations();
  await dataSource.destroy();
}
