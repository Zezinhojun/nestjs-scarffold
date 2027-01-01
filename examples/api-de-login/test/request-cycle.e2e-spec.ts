import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import type { MockInstance } from 'vitest';

import { AppModule } from './../src/app.module.js';
import { ProbeModule } from './support/probe.module.js';

describe('Ciclo de requisição (e2e)', () => {
  let app: INestApplication<App>;
  let log: MockInstance;

  beforeEach(async () => {
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule, ProbeModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it.each([[{ email: 'x' }], [{ email: 'a@b.com', admin: true }]])(
    'recusa %j com errors',
    async (payload) => {
      const res = await request(app.getHttpServer()).post('/probe').send(payload).expect(400);

      expect(res.body.errors.length).toBeGreaterThan(0);
    },
  );

  it('não devolve o corpo quando o JSON é inválido', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .set('content-type', 'application/json')
      .send('{"password": segredo-da-pessoa}')
      .expect(400);

    expect(JSON.stringify(res.body)).not.toContain('segredo');
  });

  it('aceita um corpo válido', () =>
    request(app.getHttpServer()).post('/probe').send({ email: 'a@b.com' }).expect(201));

  it('404 em problem+json', async () => {
    const res = await request(app.getHttpServer()).get('/nao-existe?x=1').expect(404);

    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      instance: '/nao-existe',
    });
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
    expect(res.body.detail).toBe('Cannot GET /nao-existe');
  });

  it('404 não devolve a query mesmo com "$&" no caminho', async () => {
    const res = await request(app.getHttpServer()).get('/a$&?token=segredo').expect(404);

    expect(res.text).not.toContain('segredo');
  });

  it.each([
    ['/probe/boom', 500, 'segredo'],
    ['/probe/unavailable', 503, 'db host x'],
  ])('%s não vaza detalhe interno', async (url, status, secret) => {
    const res = await request(app.getHttpServer()).get(url).expect(status);

    expect(res.text).not.toContain(secret);
    expect(res.body.detail).toBe('Erro interno');
  });

  it('JSON malformado: 400 com requestId e log', async () => {
    const res = await request(app.getHttpServer())
      .post('/nao-existe')
      .set('Content-Type', 'application/json')
      .send('{"a":')
      .expect(400);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(res.body.requestId).toBeDefined();
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });

  it('corpo grande demais: 413 em problem+json', async () => {
    const res = await request(app.getHttpServer())
      .post('/nao-existe')
      .send({ a: 'x'.repeat(200_000) })
      .expect(413);

    expect(res.headers['content-type']).toContain('application/problem+json');
  });
});
