import { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { setupSwagger } from './../src/core/swagger.js';

describe('Swagger (e2e)', () => {
  let app: INestApplication<App>;

  const start = async (nodeEnv: string) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useWebSocketAdapter(new WsAdapter(app));
    setupSwagger(app);
    await app.init();
  };

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  it('serve a documentação fora de produção', async () => {
    await start('development');

    await request(app.getHttpServer()).get('/docs').expect(200);
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    expect(res.body).toHaveProperty('openapi');
    expect(res.body).toHaveProperty(['paths', '/']);
  });

  it.each(['/docs', '/docs-json', '/docs-yaml'])('não expõe %s em produção', async (url) => {
    await start('production');

    await request(app.getHttpServer()).get(url).expect(404);
  });
});
