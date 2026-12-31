import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DataSource, EntitySchema, MigrationInterface, QueryRunner, Table } from 'typeorm';

import { validateEnv } from '../config/env.js';
import { databaseOptions } from './database.options.js';

type Thing = { id: string };

const ThingSchema = new EntitySchema<Thing>({
  name: 'thing',
  columns: { id: { type: 'varchar', primary: true } },
});

class CreateThing1000000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({ name: 'thing', columns: [{ name: 'id', type: 'varchar', isPrimary: true }] }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('thing');
  }
}

describe('databaseOptions', () => {
  it('usa sqlite e roda as migrations ao subir', () => {
    expect(databaseOptions(validateEnv({}))).toMatchObject({
      type: 'better-sqlite3',
      database: 'data/app.sqlite',
      synchronize: false,
      migrationsRun: true,
    });
  });

  it('no postgres não roda migrations sozinho', () => {
    const env = validateEnv({
      DB_TYPE: 'postgres',
      POSTGRES_HOST: 'h',
      POSTGRES_PORT: '5432',
      POSTGRES_USER: 'u',
      POSTGRES_PASSWORD: 'p',
      POSTGRES_DB: 'd',
    });

    expect(databaseOptions(env)).toMatchObject({
      type: 'postgres',
      host: 'h',
      port: 5432,
      username: 'u',
      password: 'p',
      database: 'd',
      synchronize: false,
      migrationsRun: false,
    });
  });

  it.each([
    ['true', { rejectUnauthorized: true }],
    ['false', undefined],
  ])('com POSTGRES_SSL=%s, configura o ssl do postgres', (value, ssl) => {
    const env = validateEnv({
      DB_TYPE: 'postgres',
      POSTGRES_HOST: 'h',
      POSTGRES_PORT: '5432',
      POSTGRES_USER: 'u',
      POSTGRES_PASSWORD: 'p',
      POSTGRES_DB: 'd',
      POSTGRES_SSL: value,
    });

    expect(databaseOptions(env)).toHaveProperty('ssl', ssl);
  });

  it('cria a pasta, mantém os dados e não repete a migration ao reiniciar', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'db-'));
    const env = validateEnv({ DB_SQLITE_PATH: join(dir, 'nova', 'app.sqlite') });
    const open = () =>
      new DataSource({
        ...databaseOptions(env),
        entities: [ThingSchema],
        migrations: [CreateThing1000000000000],
      }).initialize();

    try {
      const first = await open();
      await first.getRepository(ThingSchema).save({ id: 'a' });
      await first.destroy();

      const second = await open();
      await expect(second.getRepository(ThingSchema).findOneBy({ id: 'a' })).resolves.toEqual({
        id: 'a',
      });
      await expect(second.query('SELECT * FROM migrations')).resolves.toHaveLength(1);
      await second.destroy();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
