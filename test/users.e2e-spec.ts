import { DataSource } from 'typeorm';

import { validateEnv } from './../src/core/config/env.js';
import { databaseOptions } from './../src/core/database/database.options.js';
import { TypeOrmUserRepository } from './../src/modules/auth/infrastructure/typeorm/typeorm-user.repository.js';
import { UserModel } from './../src/modules/auth/infrastructure/typeorm/user.model.js';
import { InMemoryUserRepository } from './support/in-memory-user.repository.js';
import { testEnv } from './support/test-env.js';
import { userRepositoryContract } from './support/user-repository-contract.js';

let dataSource: DataSource | undefined;

afterEach(async () => {
  await dataSource?.destroy();
  dataSource = undefined;
});

userRepositoryContract('em memória', () => Promise.resolve(new InMemoryUserRepository()));

userRepositoryContract('TypeORM com PostgreSQL', async () => {
  dataSource = await new DataSource({
    ...databaseOptions(validateEnv(testEnv)),
    entities: [UserModel],
  }).initialize();
  const orm = dataSource.getRepository(UserModel);
  await orm.clear();

  return new TypeOrmUserRepository(orm);
});
