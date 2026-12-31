import { DataSource, EntitySchema } from 'typeorm';

import { InMemoryRepository } from '../../../test/support/in-memory.repository.js';
import { repositoryContract, Thing } from '../../../test/support/repository-contract.js';
import { TypeOrmRepository } from './typeorm.repository.js';

const ThingSchema = new EntitySchema<Thing>({
  name: 'thing',
  columns: { id: { type: 'varchar', primary: true }, name: { type: 'varchar', nullable: true } },
});

let dataSource: DataSource | undefined;

afterEach(async () => {
  await dataSource?.destroy();
  dataSource = undefined;
});

repositoryContract('em memória', () => Promise.resolve(new InMemoryRepository<Thing>()));

repositoryContract('TypeORM com SQLite', async () => {
  dataSource = new DataSource({
    type: 'better-sqlite3',
    database: ':memory:',
    entities: [ThingSchema],
    synchronize: true,
  });
  await dataSource.initialize();

  return new TypeOrmRepository<Thing, Thing>(dataSource.getRepository(ThingSchema), {
    toDomain: (model) => ({ id: model.id, name: model.name }),
    toModel: (thing) => ({ id: thing.id, name: thing.name }),
  });
});
