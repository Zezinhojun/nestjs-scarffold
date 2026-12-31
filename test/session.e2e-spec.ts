import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { RedisConnection } from './../src/modules/auth/infrastructure/redis/redis.connection.js';
import { signUp, startCleanApp } from './support/auth-app.js';
import { testEnv } from './support/test-env.js';

const user = { email: 'a@b.com', password: 'uma senha longa' };
type Tokens = { accessToken: string; refreshToken: string };

describe('Sessão (e2e)', () => {
  let app: INestApplication<App>;

  let deviceToken: string;

  beforeEach(async () => {
    app = await startCleanApp();
    deviceToken = await signUp(app, user);
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = async () =>
    (
      await http()
        .post('/auth/login')
        .send({ ...user, deviceToken })
        .expect(200)
    ).body as Tokens;
  const me = (token: string) => http().get('/me').set('authorization', `Bearer ${token}`);
  const refresh = (refreshToken: unknown) => http().post('/auth/refresh').send({ refreshToken });
  const claims = (token: string) =>
    JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
      sub: string;
      sid: string;
    };

  it('GET /me devolve id e email, sem o hash', async () => {
    const { accessToken } = await login();

    const res = await me(accessToken).expect(200);
    expect(res.body).toEqual({ id: claims(accessToken).sub, email: user.email });
  });

  it.each(['', 'Bearer', 'Basic abc', 'Bearer x.y.z'])('401 para %o', async (header) => {
    await http().get('/me').set('authorization', header).expect(401);
  });

  it('401 para token expirado, de outro segredo e alg none', async () => {
    const { sub, sid } = claims((await login()).accessToken);
    const jwt = new JwtService();
    const secret = testEnv.JWT_SECRET;
    const expired = jwt.sign({ sub, sid }, { secret, expiresIn: -10 });
    const forged = jwt.sign({ sub, sid }, { secret: 'y'.repeat(40) });
    const otherUser = jwt.sign({ sub: 'outro', sid }, { secret });
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub, sid })}.`;

    for (const token of [expired, forged, otherUser, unsigned]) await me(token).expect(401);
  });

  it('renova e troca o refresh token; reusar o antigo encerra a sessão', async () => {
    const first = await login();

    const second = (await refresh(first.refreshToken).expect(200)).body as Tokens;
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await me(second.accessToken).expect(200);

    await refresh(first.refreshToken).expect(401);
    await me(second.accessToken).expect(401);
    await refresh(second.refreshToken).expect(401);
  });

  it.each(['', 'sem-ponto', 'a.b', 'x'.repeat(10000), 5])(
    'recusa o refresh %o sem erro interno',
    async (token) => {
      const res = await refresh(token);

      expect([400, 401]).toContain(res.status);
    },
  );

  it('logout invalida o access token e o refresh na hora', async () => {
    const tokens = await login();

    await http()
      .post('/auth/logout')
      .set('authorization', `Bearer ${tokens.accessToken}`)
      .expect(204);
    await me(tokens.accessToken).expect(401);
    await refresh(tokens.refreshToken).expect(401);
  });

  it('com o Redis fora, /me e login respondem 503', async () => {
    const { accessToken } = await login();
    const down = await RedisConnection.open('redis://127.0.0.1:1');
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RedisConnection)
      .useValue(down)
      .compile();
    const broken = moduleFixture.createNestApplication<INestApplication<App>>();
    await broken.init();

    await request(broken.getHttpServer())
      .get('/me')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(503);
    await request(broken.getHttpServer()).post('/auth/login').send(user).expect(503);
    await broken.close();
  }, 20_000);
});
