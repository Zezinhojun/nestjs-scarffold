import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { mailerOf, signUp, startCleanApp } from './support/auth-app.js';

const user = { email: 'a@b.com', password: 'uma senha longa' };
const other = { email: 'c@d.com', password: 'outra senha longa' };
type Tokens = { accessToken: string; refreshToken: string; deviceToken: string };
type Listed = { id: string; current: boolean; userAgent: string };

describe('Dispositivos e sessões (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    app = await startCleanApp();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = (body: object = user) => http().post('/auth/login').send(body);
  const verify = (challengeId: string, code: string) =>
    http().post('/auth/verify-device').set('user-agent', 'navegador').send({ challengeId, code });
  const confirmed = async () => {
    await http().post('/auth/register').send(user).expect(202);
    const token = mailerOf(app).token(user.email, 'confirm');
    await http().post('/auth/confirm-email').send({ token, password: user.password }).expect(204);
  };
  const challenge = async () =>
    ((await login().expect(401)).body as { challengeId: string }).challengeId;
  const code = () => mailerOf(app).code(user.email);
  const wrongCode = () => (code() === '000000' ? '111111' : '000000');
  const newDevice = async () =>
    (await verify(await challenge(), code()).expect(200)).body as Tokens;
  const bearer = (tokens: Tokens) => ({ authorization: `Bearer ${tokens.accessToken}` });
  const list = async (tokens: Tokens) =>
    (await http().get('/auth/sessions').set(bearer(tokens)).expect(200)).body as Listed[];

  it('dispositivo novo pede o código; o conhecido entra direto', async () => {
    await confirmed();
    const id = await challenge();
    expect(code()).toMatch(/^\d{6}$/);

    const tokens = (await verify(id, code()).expect(200)).body as Tokens;
    expect(tokens.deviceToken).toEqual(expect.any(String));
    await verify(id, code()).expect(400);

    await login({ ...user, deviceToken: tokens.deviceToken }).expect(200);
    await login({ ...user, password: 'senha errada aqui', deviceToken: tokens.deviceToken }).expect(
      401,
    );
    await login({ ...user, deviceToken: 'inventado' }).expect(401);
  });

  it('só o 401 de dispositivo novo traz o challengeId', async () => {
    await confirmed();

    const unknown = await login().expect(401);
    expect(unknown.body).toMatchObject({ status: 401, challengeId: expect.any(String) });
    const wrong = await login({ ...user, password: 'senha errada aqui' }).expect(401);
    expect(wrong.body).not.toHaveProperty('challengeId');
  });

  it('o deviceToken de outro usuário não vale', async () => {
    const stolen = await signUp(app, other);
    await confirmed();

    await login({ ...user, deviceToken: stolen }).expect(401);
  });

  it('o mesmo código em paralelo cria uma sessão só', async () => {
    await confirmed();
    const id = await challenge();

    const results = await Promise.all([verify(id, code()), verify(id, code())]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
  });

  it('cinco erros, mesmo em paralelo, anulam o desafio', async () => {
    await confirmed();
    const id = await challenge();

    await Promise.all(Array.from({ length: 5 }, () => verify(id, wrongCode()).expect(400)));

    await verify(id, code()).expect(400);
  });

  it('limita os pedidos de código', async () => {
    await confirmed();
    for (let i = 0; i < 5; i++) await login().expect(401);

    await login().expect(429);
  });

  it('um reset entre o desafio e o código anula o desafio', async () => {
    await confirmed();
    const id = await challenge();
    const sent = code();
    await http().post('/auth/forgot-password').send({ email: user.email }).expect(202);
    await http()
      .post('/auth/reset-password')
      .send({ token: mailerOf(app).token(user.email, 'reset'), password: other.password })
      .expect(204);

    await verify(id, sent).expect(400);
  });

  it('lista as sessões e marca a atual', async () => {
    await confirmed();
    const first = await newDevice();
    const second = await newDevice();

    const sessions = await list(second);

    expect(sessions).toEqual(
      [false, true].map((current) => ({
        id: expect.any(String),
        createdAt: expect.any(String),
        lastUsedAt: expect.any(String),
        userAgent: 'navegador',
        ip: expect.any(String),
        current,
      })),
    );
    await expect(list(first)).resolves.toHaveLength(2);
  });

  it('encerrar outra sessão derruba o token e esquece o dispositivo', async () => {
    await confirmed();
    const first = await newDevice();
    const second = await newDevice();
    const [{ id } = { id: '' }] = await list(second);

    await http().delete(`/auth/sessions/${id}`).set(bearer(second)).expect(204);

    await http().get('/me').set(bearer(first)).expect(401);
    await login({ ...user, deviceToken: first.deviceToken }).expect(401);
    await login({ ...user, deviceToken: second.deviceToken }).expect(200);
  });

  it('a sessão de outro usuário responde 404 e continua viva', async () => {
    await confirmed();
    const mine = await newDevice();
    const theirs = await signUp(app, other);
    const tokens = (await login({ ...other, deviceToken: theirs }).expect(200)).body as Tokens;
    const [{ id } = { id: '' }] = await list(tokens);

    await http().delete(`/auth/sessions/${id}`).set(bearer(mine)).expect(404);
    await http().delete('/auth/sessions/nao-existe').set(bearer(mine)).expect(404);

    await http().get('/me').set(bearer(tokens)).expect(200);
  });

  it('encerrar todas derruba inclusive a atual e esquece os dispositivos', async () => {
    await confirmed();
    const first = await newDevice();
    const second = await newDevice();

    await http().delete('/auth/sessions').set(bearer(second)).expect(204);

    await http().get('/me').set(bearer(first)).expect(401);
    await http().get('/me').set(bearer(second)).expect(401);
    await login({ ...user, deviceToken: first.deviceToken }).expect(401);
  });

  it.each(['/auth/sessions', '/auth/sessions/x'])('%s exige o Bearer', async (url) => {
    await http().delete(url).expect(401);
  });
});
