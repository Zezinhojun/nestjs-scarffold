import { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

describe('Módulo de exemplo (e2e)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['production', 404],
    ['development', 200],
  ])('com NODE_ENV=%s, GET /items responde %i', async (nodeEnv, status) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.resetModules();
    const { AppModule } = await import('./../src/app.module.js');
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleFixture.createNestApplication<INestApplication<App>>();
    app.useWebSocketAdapter(new WsAdapter(app));
    await app.init();

    await request(app.getHttpServer()).get('/items').expect(status);
    await app.close();
  });
});
