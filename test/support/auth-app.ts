import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app.module.js';
import { Mailer } from '../../src/modules/auth/domain/mailer.js';
import { RedisConnection } from '../../src/modules/auth/infrastructure/redis/redis.connection.js';
import { InMemoryMailer } from './in-memory.mailer.js';

/** A aplicação inteira, com os bancos de teste vazios. */
export async function startCleanApp(): Promise<INestApplication<App>> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Mailer)
    .useClass(InMemoryMailer)
    .compile();
  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  await app.init();
  await app.get(DataSource).query('TRUNCATE users');
  await app.get(RedisConnection).run((client) => client.flushDb());
  return app;
}

/** O mailer da aplicação de teste: guarda o que seria enviado. */
export const mailerOf = (app: INestApplication) => app.get<InMemoryMailer>(Mailer);

/** Cadastra e confirma o e-mail. */
export async function signUp(
  app: INestApplication<App>,
  user: { email: string; password: string },
): Promise<void> {
  await request(app.getHttpServer()).post('/auth/register').send(user).expect(202);
  const token = mailerOf(app).token(user.email, 'confirm');
  await request(app.getHttpServer())
    .post('/auth/confirm-email')
    .send({ token, password: user.password })
    .expect(204);
}
