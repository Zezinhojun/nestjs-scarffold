import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { startCleanApp } from './support/auth-app.js';

const user = { email: 'a@b.com', password: 'uma senha longa' };
const wrong = { ...user, password: 'outra senha longa' };

describe('Cadastro e login (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    app = await startCleanApp();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const register = (body: object = user) => http().post('/auth/register').send(body);
  const login = (body: object = user) => http().post('/auth/login').send(body);
  const times = (n: number) => Array.from({ length: n });

  it('cadastra, entra e responde igual para e-mail repetido', async () => {
    await register().expect(202, {});
    await register(wrong).expect(202, {});

    const res = await login().expect(200);
    expect(res.body).toEqual({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresIn: 900,
    });
    await login(wrong).expect(401);
  });

  it('aceita dois cadastros simultâneos e grava um', async () => {
    const results = await Promise.all([register(), register()]);

    expect(results.map((res) => res.status)).toEqual([202, 202]);
    await expect(app.get(DataSource).query('SELECT id FROM users')).resolves.toHaveLength(1);
  });

  it('entra com o e-mail em outra caixa e com espaços', async () => {
    await register({ ...user, email: ' A@B.com ' }).expect(202);

    await login({ ...user, email: 'a@B.COM' }).expect(200);
  });

  it('dá a mesma resposta para senha errada e e-mail inexistente', async () => {
    await register().expect(202);

    const badPassword = await login(wrong).expect(401);
    const unknown = await login({ ...wrong, email: 'x@b.com' }).expect(401);

    expect({ ...unknown.body, requestId: '' }).toEqual({ ...badPassword.body, requestId: '' });
  });

  it.each([
    {},
    { ...user, password: 'curta' },
    { ...user, password: 'a'.repeat(129) },
    { ...user, email: 'x' },
    { ...user, email: ['a@b.com'] },
    { ...user, admin: true },
  ])('recusa o cadastro %o', async (body) => {
    await register(body).expect(400);
  });

  it('bloqueia a sexta falha, mesmo com a senha certa', async () => {
    await register().expect(202);
    for (let i = 0; i < 5; i++) await login(wrong).expect(401);

    await login().expect(429);
  });

  it('zera a contagem quando o login dá certo', async () => {
    await register().expect(202);
    for (let i = 0; i < 4; i++) await login(wrong).expect(401);
    await login().expect(200);

    for (let i = 0; i < 5; i++) await login(wrong).expect(401);
    await login(wrong).expect(429);
  });

  it('em 20 tentativas simultâneas, no máximo 5 conferem a senha', async () => {
    await register().expect(202);

    const results = await Promise.all(times(20).map(() => login(wrong)));

    expect(results.filter((res) => res.status === 401)).toHaveLength(5);
    expect(results.filter((res) => res.status === 429)).toHaveLength(15);
  });

  it('limita o cadastro por IP', async () => {
    for (let i = 0; i < 5; i++) await register({ ...user, email: `u${i}@b.com` }).expect(202);

    await register({ ...user, email: 'u6@b.com' }).expect(429);
  });
});
