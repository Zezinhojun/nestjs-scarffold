# Lista de tarefas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API de tarefas em `/tasks`, com prazo, status e filtro por status.

**Architecture:** A porta genérica `Repository<T>` ganha um filtro por igualdade, cumprido pelos dois adapters. O módulo `tasks` segue o formato do `example`, que é apagado no fim.

**Tech Stack:** NestJS 12 (ESM), TypeORM 1.x com SQLite, class-validator, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-30-lista-de-tarefas-design.md`

## Global Constraints

- Branch `feat/tarefas`, criada a partir da `main`.
- Antes de qualquer comando: `source ~/.nvm/nvm.sh && nvm use 24.24.0`.
- Imports relativos terminam em `.js`. Nenhuma dependência nova.
- `domain/` e `application/` não importam ORM.
- Status: `pendente`, `em_andamento`, `concluida`. Prazo: `dueDate: string | null`, `AAAA-MM-DD`. `title` até 255.
- Commits em Conventional Commits, **sem coautoria**.

## Review Focus

- `?status=` vazio, repetido (`status=pendente&status=concluida`) ou desconhecido: 400, nunca a lista inteira (Task 2).
- Filtro com paginação: filtra antes de cortar a página (Tasks 1 e 2).
- Filtro com valor `undefined`: ignorado, igual nos dois adapters (Task 1).
- `dueDate` com data inexistente ou com hora: 400 (Task 2).
- `PUT` sem `status` ou com `title: null`: 400, sem alterar a tarefa (Task 2).

---

### Task 1: Filtro na porta genérica

**Files:**
- Modify: `src/core/database/repository.ts`, `src/core/database/typeorm.repository.ts`, `test/support/in-memory.repository.ts`
- Test: `test/support/repository-contract.ts`

**Interfaces:**
- Produces, em `repository.ts`:

```ts
/** Igualdade, campos combinados com E. */
export type Filter<T> = { [K in keyof T]?: NonNullable<T[K]> };
export interface ListOptions<T> extends Page {
  where?: Filter<T>;
}
abstract findAll(options: ListOptions<T>): Promise<T[]>;
```

- [ ] **Step 1: Casos novos no contrato**

```ts
const filtered = async (where: Filter<Thing>, limit = 10, offset = 0) =>
  (await repository.findAll({ limit, offset, where })).map((thing) => thing.id);

it('filtra por igualdade antes de paginar', async () => {
  for (const [id, name] of [['a', 'x'], ['b', 'y'], ['c', 'x'], ['d', 'x']] as const)
    await repository.save({ id, name });

  await expect(filtered({ name: 'x' })).resolves.toEqual(['a', 'c', 'd']);
  await expect(filtered({ name: 'x' }, 2, 1)).resolves.toEqual(['c', 'd']);
  await expect(filtered({ name: 'x', id: 'c' })).resolves.toEqual(['c']);
  await expect(filtered({ name: 'z' })).resolves.toEqual([]);
});

it('ignora filtro vazio ou com undefined', async () => {
  await repository.save({ id: 'a', name: 'um' });

  await expect(filtered({})).resolves.toEqual(['a']);
  await expect(filtered({ name: undefined })).resolves.toEqual(['a']);
});
```

- [ ] **Step 2:** `npm run test -- repository` → FAIL nos casos de filtro, nos dois adapters. `npm run typecheck` → erro: `where` não existe em `Page`.
- [ ] **Step 3:** Implementar `findAll({ limit, offset, where }: ListOptions<T>)` nos dois adapters. Os dois descartam as chaves `undefined` antes de filtrar. No TypeORM, os nomes dos campos do domínio e do modelo são os mesmos; registrar isso em comentário na porta.
- [ ] **Step 4:** `npm run check` → PASS.
- [ ] **Step 5:** `git commit -m "feat: filtro por igualdade na porta de repositório"`

---

### Task 2: Módulo de tarefas

**Files:**
- Create: `src/core/database/page.dto.ts`; `src/modules/tasks/tasks.module.ts`; em `src/modules/tasks/`: `domain/task.ts`, `domain/task.repository.ts`, `application/tasks.service.ts`, `http/task.dto.ts`, `http/tasks.controller.ts`, `infrastructure/typeorm/task.model.ts`, `infrastructure/typeorm/typeorm-task.repository.ts`; `src/migrations/1798700000000-create-tasks.ts`
- Modify: `src/migrations/index.ts`, `src/app.module.ts`, `src/modules/example/http/item.dto.ts`, `src/modules/example/http/items.controller.ts`
- Test: `test/tasks.e2e-spec.ts`, `src/modules/tasks/application/tasks.service.spec.ts`

**Interfaces:**
- Consumes: `Filter<T>`, `ListOptions<T>`, `TypeOrmRepository<T, M>`.
- Produces:

```ts
export const taskStatuses = ['pendente', 'em_andamento', 'concluida'] as const;
export type TaskStatus = (typeof taskStatuses)[number];
export class Task { id!: string; title!: string; status!: TaskStatus; dueDate!: string | null; }
export abstract class TaskRepository extends Repository<Task> {}

// TasksService
create(title: string, dueDate: string | null): Promise<Task>;
list(options: ListOptions<Task>): Promise<Task[]>;
get(id: string): Promise<Task>;                          // 404 'Tarefa não encontrada'
replace(id: string, data: Omit<Task, 'id'>): Promise<Task>;
remove(id: string): Promise<void>;
```

- `PageDto` sai de `item.dto.ts` para `core/database/page.dto.ts`, sem mudar, porque o exemplo será apagado.
- DTOs: `CreateTaskDto { title; dueDate?: string | null }`, `ReplaceTaskDto extends CreateTaskDto { status }`, `ListTasksDto extends PageDto { status?: TaskStatus }`, `TaskResponseDto`.
- `dueDate`: `@IsOptional()`, `@Matches(/^\d{4}-\d{2}-\d{2}$/)` e `@IsISO8601({ strict: true })`. `status`: `@IsIn(taskStatuses)`.
- `AppModule`: `TasksModule` direto nos `imports`, sem `ConditionalModule`.
- Migration pela API de tabelas: `tasks` (`id`, `title`, `status` `varchar`; `dueDate` `varchar` nulo), classe `CreateTasks1798700000000`.

- [ ] **Step 1: Teste do serviço** (com `InMemoryRepository<Task>`)

```ts
it('cria a tarefa como pendente', async () => {
  const service = new TasksService(new InMemoryRepository<Task>());

  const task = await service.create('a', null);

  expect(task).toMatchObject({ title: 'a', status: 'pendente', dueDate: null });
  await expect(service.get(task.id)).resolves.toEqual(task);
});
```

- [ ] **Step 2: Teste e2e** (mesma montagem de `test/items.e2e-spec.ts`)

```ts
const create = async (body: object = { title: 'a' }) =>
  (await http().post('/tasks').send(body).expect(201)).body as { id: string };

it('cria, busca, substitui e apaga', async () => {
  const { id } = await create({ title: 'a', dueDate: '2027-01-15' });
  await http().get(`/tasks/${id}`)
    .expect(200, { id, title: 'a', status: 'pendente', dueDate: '2027-01-15' });
  await http().put(`/tasks/${id}`).send({ title: 'b', status: 'concluida' })
    .expect(200, { id, title: 'b', status: 'concluida', dueDate: null });
  await http().delete(`/tasks/${id}`).expect(204);
  await http().get(`/tasks/${id}`).expect(404).expect('content-type', /application\/problem\+json/);
});

it.each([
  {}, { title: '' }, { title: 'a'.repeat(256) }, { title: 'a', status: 'concluida' },
  { title: 'a', dueDate: '2027-02-30' }, { title: 'a', dueDate: '2027-01-15T10:00:00Z' },
  { title: 'a', dueDate: '15/01/2027' },
])('recusa o POST %o', async (body) => {
  await http().post('/tasks').send(body).expect(400);
});

it.each([{ title: 'b' }, { title: null, status: 'pendente' }, { title: 'b', status: 'feita' }])(
  'recusa o PUT %o sem alterar a tarefa',
  async (body) => {
    const { id } = await create();
    await http().put(`/tasks/${id}`).send(body).expect(400);
    await http().get(`/tasks/${id}`)
      .expect(200, { id, title: 'a', status: 'pendente', dueDate: null });
  },
);

it('não cria pelo PUT', async () => {
  await http().put('/tasks/00000000-0000-4000-8000-000000000000')
    .send({ title: 'b', status: 'pendente' }).expect(404);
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
```

Levar de `items.e2e-spec.ts` o caso do Swagger: em `/docs-json`, os parâmetros de `GET /tasks` são `limit`, `offset` e `status`, todos com `required: false`.

- [ ] **Step 3:** `npm run test -- tasks` e `npm run test:e2e -- tasks` → FAIL (módulo não existe; 404 em `/tasks`).
- [ ] **Step 4:** Implementar os arquivos acima, seguindo o módulo `example`.
- [ ] **Step 5:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 6:** Subir a aplicação compilada com `DB_SQLITE_PATH=:memory:` e conferir que `/docs-json` mostra `title`, `dueDate` e os três valores de `status`.
- [ ] **Step 7:** `git commit -m "feat: módulo de tarefas com filtro por status"`

---

### Task 3: Apagar o exemplo e ajustar os documentos

**Files:**
- Delete: `src/modules/example/`, `src/migrations/1798679000000-create-items.ts`, `test/items.e2e-spec.ts`, `test/example-module.e2e-spec.ts`
- Modify: `src/app.module.ts`, `src/migrations/index.ts`, `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`

- [ ] **Step 1:** Seguir a seção "Apagar o exemplo" do README, à letra. Anotar no ledger o que faltar ou estiver errado nela.
- [ ] **Step 2:** No passo "Docker image" da CI: esperar em `/tasks`, criar com `{"title":"ci"}` (201) e conferir `.components.schemas.TaskResponseDto.properties.title`.
- [ ] **Step 3:** README: trocar as seções do scaffold sobre começar um projeto e o exemplo pela descrição das rotas de `/tasks` e o aviso de que não há autenticação. `CLAUDE.md`: trocar o objetivo de scaffold pelo da lista de tarefas, apontar `tasks` como modelo de módulo e tirar o que fala do `example`.
- [ ] **Step 4:** `npm run check && npm run test:e2e && npm run build` → PASS. `grep -rniE "example|items" src test .github README.md CLAUDE.md` → sem referência ao módulo apagado (`.env.example` é esperado).
- [ ] **Step 5:** `git commit -m "chore: remove o módulo de exemplo"`

## Não verificado por este plano

O passo "Docker image" só roda na CI, e o projeto ainda não tem repositório remoto.
