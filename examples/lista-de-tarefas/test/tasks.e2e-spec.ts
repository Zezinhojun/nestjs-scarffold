import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from './../src/app.module.js';
import { setupSwagger } from './../src/core/swagger.js';

const absent = '00000000-0000-4000-8000-000000000000';

describe('Tasks (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const create = async (body: object = { title: 'a' }) =>
    (await http().post('/tasks').send(body).expect(201)).body as { id: string };

  it('cria, busca, substitui e apaga', async () => {
    const { id } = await create({ title: 'a', dueDate: '2027-01-15' });

    await http()
      .get(`/tasks/${id}`)
      .expect(200, { id, title: 'a', status: 'pendente', dueDate: '2027-01-15' });
    await http()
      .put(`/tasks/${id}`)
      .send({ title: 'b', status: 'concluida' })
      .expect(200, { id, title: 'b', status: 'concluida', dueDate: null });
    await http().delete(`/tasks/${id}`).expect(204);
    await http()
      .get(`/tasks/${id}`)
      .expect(404)
      .expect('content-type', /application\/problem\+json/);
  });

  it.each([
    {},
    { title: '' },
    { title: 'a'.repeat(256) },
    { title: 'a', status: 'concluida' },
    { title: 'a', dueDate: '2027-02-30' },
    { title: 'a', dueDate: '2027-01-15T10:00:00Z' },
    { title: 'a', dueDate: '15/01/2027' },
  ])('recusa o POST %o', async (body) => {
    await http().post('/tasks').send(body).expect(400);
  });

  it.each([{ title: 'b' }, { title: null, status: 'pendente' }, { title: 'b', status: 'feita' }])(
    'recusa o PUT %o sem alterar a tarefa',
    async (body) => {
      const { id } = await create();

      await http().put(`/tasks/${id}`).send(body).expect(400);
      await http()
        .get(`/tasks/${id}`)
        .expect(200, { id, title: 'a', status: 'pendente', dueDate: null });
    },
  );

  it('não cria pelo PUT', async () => {
    await http().put(`/tasks/${absent}`).send({ title: 'b', status: 'pendente' }).expect(404);
    await http().get('/tasks').expect(200, []);
  });

  it('filtra por status antes de paginar', async () => {
    const done: string[] = [];
    for (let i = 0; i < 3; i++) {
      await create();
      const { id } = await create();
      await http().put(`/tasks/${id}`).send({ title: 'a', status: 'concluida' }).expect(200);
      done.push(id);
    }

    const res = await http().get('/tasks?status=concluida&limit=2&offset=1').expect(200);
    expect((res.body as { id: string }[]).map((task) => task.id)).toEqual(done.sort().slice(1));
    expect((await http().get('/tasks').expect(200)).body).toHaveLength(6);
  });

  it.each(['status=', 'status=feita', 'status=pendente&status=concluida', 'title=a', 'limit=101'])(
    'recusa a consulta %s',
    async (query) => {
      await http().get(`/tasks?${query}`).expect(400);
    },
  );

  it('marca os parâmetros da lista como opcionais no Swagger', async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const documented = moduleFixture.createNestApplication<INestApplication<App>>();
    setupSwagger(documented);
    await documented.init();

    const res = await request(documented.getHttpServer()).get('/docs-json').expect(200);
    const { paths } = res.body as {
      paths: Record<string, { get: { parameters: { name: string; required: boolean }[] } }>;
    };
    const parameters = paths['/tasks']?.get.parameters ?? [];
    expect(parameters.map(({ name, required }) => [name, required]).sort()).toEqual([
      ['limit', false],
      ['offset', false],
      ['status', false],
    ]);
    await documented.close();
  });
});
