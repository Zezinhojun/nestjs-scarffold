import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { setupSwagger } from './../src/core/swagger.js';

const absent = '00000000-0000-4000-8000-000000000000';
const product = {
  name: 'Livro',
  price: 4990,
  category: 'Livros',
  attributes: { paginas: 320, capa: 'dura', novo: true },
};

describe('Products (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    setupSwagger(app);
    await app.init();
    await app.get<Connection>(getConnectionToken()).models['Product'].deleteMany({});
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const create = async (body: object = product) =>
    (await http().post('/products').send(body).expect(201)).body as { id: string };

  it('cria, busca, substitui e apaga', async () => {
    const { id } = await create({ ...product, description: 'bom' });

    await http()
      .get(`/products/${id}`)
      .expect(200, { id, ...product, category: 'livros', description: 'bom' });
    await http()
      .put(`/products/${id}`)
      .send({ name: ' Outro ', price: 0, category: 'JOGOS' })
      .expect(200);
    await http().get(`/products/${id}`).expect(200, {
      id,
      name: 'Outro',
      price: 0,
      category: 'jogos',
      description: null,
      attributes: {},
    });
    await http().delete(`/products/${id}`).expect(204);
    await http().get(`/products/${id}`).expect(404);
    await http().delete(`/products/${id}`).expect(404);
  });

  it.each([{ attributes: {} }, { attributes: undefined }])(
    'devolve {} para %o',
    async (override) => {
      const { id } = await create({ ...product, ...override });

      const res = await http().get(`/products/${id}`).expect(200);
      expect(res.body).toHaveProperty('attributes', {});
    },
  );

  it.each([
    {},
    { ...product, name: '   ' },
    { ...product, category: '' },
    { ...product, price: -1 },
    { ...product, price: 1.5 },
    { ...product, price: '10' },
    { ...product, price: 100000000001 },
    { ...product, extra: 1 },
    { ...product, attributes: [] },
    { ...product, attributes: 'x' },
    { ...product, attributes: { a: { b: 1 } } },
    { ...product, attributes: { a: null } },
    { ...product, attributes: { a: 'x'.repeat(256) } },
    { ...product, attributes: { $gt: 1 } },
    { ...product, attributes: { 'a.b': 1 } },
    { ...product, attributes: { constructor: 'x' } },
    { ...product, attributes: { prototype: 'x' } },
    {
      ...product,
      attributes: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`k${i}`, i])),
    },
  ])('recusa %o', async (body) => {
    await http().post('/products').send(body).expect(400);
  });

  it('recusa a chave __proto__', async () => {
    await http()
      .post('/products')
      .set('content-type', 'application/json')
      .send('{"name":"a","price":1,"category":"b","attributes":{"__proto__":1}}')
      .expect(400);
  });

  it('não cria pelo PUT', async () => {
    await http().put(`/products/${absent}`).send(product).expect(404);
    await http().get('/products').expect(200, []);
  });

  it('filtra por categoria antes de paginar', async () => {
    const books: string[] = [];
    for (let i = 0; i < 3; i++) {
      books.push((await create()).id);
      await create({ ...product, category: 'jogos' });
    }

    const res = await http().get('/products?category=LIVROS&limit=2&offset=1').expect(200);
    expect((res.body as { id: string }[]).map(({ id }) => id)).toEqual(books.sort().slice(1));
    expect((await http().get('/products').expect(200)).body).toHaveLength(6);
  });

  it.each(['category=', 'category=a&category=b', 'category[$ne]=x', 'limit=101', 'name=x'])(
    'recusa a consulta %s',
    async (query) => {
      await http().get(`/products?${query}`).expect(400);
    },
  );

  it('documenta category, limit e offset como opcionais', async () => {
    const res = await http().get('/docs-json').expect(200);
    const { paths } = res.body as {
      paths: Record<string, { get: { parameters: { name: string; required: boolean }[] } }>;
    };
    const parameters = paths['/products']?.get.parameters ?? [];

    expect(parameters.map(({ name, required }) => [name, required]).sort()).toEqual([
      ['category', false],
      ['limit', false],
      ['offset', false],
    ]);
  });
});
