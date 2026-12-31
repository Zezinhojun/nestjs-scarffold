import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app.module.js';
import { RedisConnection } from '../../src/modules/auth/infrastructure/redis/redis.connection.js';

/** A aplicação inteira, com os bancos de teste vazios. */
export async function startCleanApp(): Promise<INestApplication<App>> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  await app.init();
  await app.get(DataSource).query('TRUNCATE users');
  await app.get(RedisConnection).run((client) => client.flushDb());
  return app;
}
