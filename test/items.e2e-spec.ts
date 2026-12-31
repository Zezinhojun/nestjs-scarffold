import { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { setupSwagger } from './../src/core/swagger.js';
import { ItemRepository } from './../src/modules/example/domain/item.repository.js';

const absent = '00000000-0000-4000-8000-000000000000';

describe('Items (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useWebSocketAdapter(new WsAdapter(app));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const create = async (name: string): Promise<string> => {
    const res = await http().post('/items').send({ name }).expect(201);
    return (res.body as { id: string }).id;
  };

  it('cria, busca, substitui e apaga', async () => {
    const id = await create('a');

    await http().get(`/items/${id}`).expect(200, { id, name: 'a' });
    await http().put(`/items/${id}`).send({ name: 'b' }).expect(200, { id, name: 'b' });
    await http().delete(`/items/${id}`).expect(204);
    await http()
      .get(`/items/${id}`)
      .expect(404)
      .expect('content-type', /application\/problem\+json/);
  });

  it.each([{}, { name: '' }, { name: 'a'.repeat(256) }, { name: 'a', extra: 1 }])(
    'recusa o corpo %o',
    async (body) => {
      await http().post('/items').send(body).expect(400);
    },
  );

  it('não cria um item pelo PUT', async () => {
    await http().put(`/items/${absent}`).send({ name: 'b' }).expect(404);
    await http().get('/items').expect(200, []);
  });

  it.each(['limit=101', 'limit=0', 'limit=-1', 'limit=abc', 'offset=-1', 'offset=1e20'])(
    'recusa a página %s',
    async (query) => {
      await http().get(`/items?${query}`).expect(400);
    },
  );

  it('devolve no máximo 20 itens por padrão', async () => {
    for (let i = 0; i < 21; i++) await create(`n${i}`);

    const res = await http().get('/items').expect(200);
    expect(res.body).toHaveLength(20);
    const rest = await http().get('/items?offset=20').expect(200);
    expect(rest.body).toHaveLength(1);
  });

  it('marca a paginação como opcional no Swagger', async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const documented = moduleFixture.createNestApplication<INestApplication<App>>();
    documented.useWebSocketAdapter(new WsAdapter(documented));
    setupSwagger(documented);
    await documented.init();

    const res = await request(documented.getHttpServer()).get('/docs-json').expect(200);
    const { paths } = res.body as { paths: Record<string, { get: { parameters: unknown } }> };
    expect(paths['/items']?.get.parameters).toEqual([
      expect.objectContaining({ name: 'limit', required: false }),
      expect.objectContaining({ name: 'offset', required: false }),
    ]);
    await documented.close();
  });

  it('usa o adapter que o teste colocar na porta', async () => {
    const fake = { findAll: () => Promise.resolve([{ id: 'x', name: 'falso' }]) };
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ItemRepository)
      .useValue(fake)
      .compile();
    const other = moduleFixture.createNestApplication<INestApplication<App>>();
    other.useWebSocketAdapter(new WsAdapter(other));
    await other.init();

    await request(other.getHttpServer())
      .get('/items')
      .expect(200, [{ id: 'x', name: 'falso' }]);
    await other.close();
  });
});
