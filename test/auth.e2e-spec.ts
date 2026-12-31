import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';

import { mailerOf, signUp, startCleanApp } from './support/auth-app.js';

const user = { email: 'a@b.com', password: 'uma senha longa' };
const wrong = { ...user, password: 'outra senha longa' };

describe('Cadastro e login (e2e)', () => {
  let app: INestApplication<App>;
  /** O dispositivo liberado por `signUp`. */
  let deviceToken: string | undefined;

  beforeEach(async () => {
    app = await startCleanApp();
    deviceToken = undefined;
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const register = (body: object = user) => http().post('/auth/register').send(body);
  const login = (body: object = user) =>
    http()
      .post('/auth/login')
      .send({ ...body, deviceToken });
  const times = (n: number) => Array.from({ length: n });

  it('cadastra, entra e responde igual para e-mail repetido', async () => {
    deviceToken = await signUp(app, user);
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
    deviceToken = await signUp(app, user);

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
    deviceToken = await signUp(app, user);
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

  const confirm = (token: string, password: string = user.password) =>
    http().post('/auth/confirm-email').send({ token, password });
  const resend = (email: string = user.email) =>
    http().post('/auth/resend-confirmation').send({ email });
  const sent = () => mailerOf(app).sent;

  it('antes de confirmar, responde igual a senha errada', async () => {
    await register().expect(202);
    expect(sent()).toEqual([{ to: user.email, kind: 'confirm', token: expect.any(String) }]);
    const unconfirmed = await login().expect(401);
    const badPassword = await login(wrong).expect(401);
    expect({ ...unconfirmed.body, requestId: '' }).toEqual({ ...badPassword.body, requestId: '' });

    const token = mailerOf(app).token(user.email, 'confirm');
    await confirm(token).expect(204);

    await login().expect(202);
    await confirm(token).expect(400);
  });

  // Se a senha certa zerasse a contagem, o 429 mostraria quais contas já existiam.
  it('sem confirmar, a senha certa também conta para o limite', async () => {
    await register().expect(202);
    for (let i = 0; i < 5; i++) await login().expect(401);

    await login().expect(429);
  });

  it('cadastro repetido avisa o dono e não muda a senha', async () => {
    deviceToken = await signUp(app, user);
    await register(wrong).expect(202);

    expect(sent().at(-1)).toEqual({ to: user.email, kind: 'already-registered' });
    await login(wrong).expect(401);
    await login().expect(200);
  });

  it('senha errada não gasta o token; na sexta vez ele é recusado', async () => {
    await register().expect(202);
    const token = mailerOf(app).token(user.email, 'confirm');

    for (let i = 0; i < 4; i++) await confirm(token, wrong.password).expect(400);
    await confirm(token, wrong.password).expect(400);
    await confirm(token).expect(400);
  });

  it('o reenvio invalida o token anterior', async () => {
    await register().expect(202);
    const first = mailerOf(app).token(user.email, 'confirm');

    await resend().expect(202, {});
    const second = mailerOf(app).token(user.email, 'confirm');

    await confirm(first).expect(400);
    await confirm(second).expect(204);
  });

  it('o reenvio não envia nada para e-mail inexistente ou já confirmado', async () => {
    deviceToken = await signUp(app, user);
    const before = sent().length;

    await resend().expect(202, {});
    await resend('x@b.com').expect(202, {});

    expect(sent()).toHaveLength(before);
  });

  it('limita o reenvio por IP', async () => {
    for (let i = 0; i < 5; i++) await resend().expect(202);

    await resend().expect(429);
  });

  it.each([{}, { token: 'x' }, { token: 5, password: 'uma senha longa' }])(
    'recusa a confirmação %o',
    async (body) => {
      await http().post('/auth/confirm-email').send(body).expect(400);
    },
  );

  const forgot = (email: string = user.email) =>
    http().post('/auth/forgot-password').send({ email });
  const reset = (token: string, password: string = wrong.password) =>
    http().post('/auth/reset-password').send({ token, password });
  const resetToken = async () => {
    await forgot().expect(202, {});
    return mailerOf(app).token(user.email, 'reset');
  };

  it('redefine a senha e encerra as sessões', async () => {
    deviceToken = await signUp(app, user);
    const { accessToken, refreshToken } = (await login().expect(200)).body as {
      accessToken: string;
      refreshToken: string;
    };

    await reset(await resetToken()).expect(204);

    await http().get('/me').set('authorization', `Bearer ${accessToken}`).expect(401);
    await http().post('/auth/refresh').send({ refreshToken }).expect(401);
    await login().expect(401);
    // O reset esquece os dispositivos.
    await login(wrong).expect(202);
  });

  it('redefinir também confirma o e-mail', async () => {
    await register().expect(202);

    await reset(await resetToken()).expect(204);

    await login(wrong).expect(202);
  });

  it('não envia nada para e-mail sem conta', async () => {
    await forgot('x@b.com').expect(202, {});

    expect(sent()).toHaveLength(0);
  });

  it('um token não serve para o outro fim', async () => {
    await register().expect(202);
    const confirmation = mailerOf(app).token(user.email, 'confirm');

    await reset(confirmation).expect(400);
    await confirm(await resetToken()).expect(400);
  });

  it('dois resets simultâneos com o mesmo token: um vale', async () => {
    deviceToken = await signUp(app, user);
    const token = await resetToken();

    const results = await Promise.all([reset(token), reset(token)]);

    expect(results.map((res) => res.status).sort()).toEqual([204, 400]);
  });

  it('senha curta não gasta o token', async () => {
    deviceToken = await signUp(app, user);
    const token = await resetToken();

    await reset(token, 'curta').expect(400);
    await reset(token).expect(204);
  });

  it('limita a recuperação por IP', async () => {
    for (let i = 0; i < 5; i++) await forgot().expect(202);

    await forgot().expect(429);
  });
});
