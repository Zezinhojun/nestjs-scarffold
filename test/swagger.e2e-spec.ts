import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { setupSwagger } from './../src/core/swagger.js';
import { Mailer } from './../src/modules/auth/domain/mailer.js';
import { InMemoryMailer } from './support/in-memory.mailer.js';

describe('Swagger (e2e)', () => {
  let app: INestApplication<App>;

  const start = async (nodeEnv: string) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    // O mailer de desenvolvimento não sobe em produção.
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Mailer)
      .useClass(InMemoryMailer)
      .compile();
    app = moduleFixture.createNestApplication();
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
