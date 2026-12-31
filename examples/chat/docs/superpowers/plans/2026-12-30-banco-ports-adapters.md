# Banco com Ports e Adapters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persistência com SQLite por padrão, atrás de uma porta genérica de repositório, com TypeORM como adapter.

**Architecture:** A porta vive em `src/core/database/` e não importa ORM. Cada módulo declara sua porta (classe abstrata, usada como token) e escolhe o adapter numa linha. A regra de negócio depende só da porta.

**Tech Stack:** NestJS 12 (ESM), TypeORM 1.x, `@nestjs/typeorm` 12, `better-sqlite3`, `@nestjs/config`, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-30-banco-ports-adapters-design.md`

## Global Constraints

- Node `^24.15.0 || >=26`; imports relativos com `.js`; DTOs em `*.dto.ts`.
- `DB_TYPE`: `sqlite` (padrão) ou `postgres`. `DB_SQLITE_PATH`: padrão `data/app.sqlite`.
- `pg` não é instalado. Testes só com SQLite.
- `synchronize` sempre desligado. Nenhuma senha com valor padrão.
- Nada de domínio de negócio. Sem Redis, `@dataui/crud` ou módulo `teste`.
- Portão de cada tarefa: `npm run check && npm run test:e2e && npm run build`.
- Depois de cada mudança de código: `ponytail-review`. Push só quando o autor pedir.

## Review Focus

- Clone novo, sem `.env` e sem a pasta `data/`: a aplicação sobe e cria o banco (Tarefa 5).
- `limit` enorme, negativo ou não numérico: 400, nunca a tabela inteira (Tarefa 5).
- `PUT` em id inexistente: 404, sem criar registro (Tarefa 5).
- Reiniciar: os dados continuam e a migration não roda de novo (Tarefa 4).
- `DB_TYPE=` vazio no `.env`: vale o padrão `sqlite` (Tarefa 2).

---

### Task 1: Trazer a develop

**Files:** nenhum muda; só o histórico.

- [ ] `git fetch origin && git merge -s ours origin/develop -m "Merge branch 'develop' (substituída pela base em NestJS 12)"`. O banco e o Docker da `develop` são reescritos nas tarefas seguintes.
- [ ] Verificar: `git diff HEAD^1 HEAD` vazio; `git merge-base --is-ancestor origin/develop HEAD` sai com 0.

### Task 2: Configuração validada

**Files:** Create `src/core/config/env.ts`, `src/core/config/env.spec.ts`; Modify `src/core/core.module.ts`, `package.json`, `.gitignore` (`data/`), `.env.example`

**Interfaces:** Produces `validateEnv(raw: Record<string, unknown>): Env`, com `Env = { DB_TYPE: 'sqlite' | 'postgres'; DB_SQLITE_PATH: string; POSTGRES_HOST?: string; POSTGRES_PORT?: number; POSTGRES_USER?: string; POSTGRES_PASSWORD?: string; POSTGRES_DB?: string }`.

- [ ] `npm install typeorm@^1 @nestjs/typeorm@^12 better-sqlite3@^13 @nestjs/config@^12`; Expected: `node -e "new (require('better-sqlite3'))(':memory:')"` sai sem erro.
- [ ] Testes que falham em `env.spec.ts`:
  - `validateEnv({})` → `DB_TYPE: 'sqlite'`, `DB_SQLITE_PATH: 'data/app.sqlite'`
  - `validateEnv({ DB_TYPE: '' })` → `DB_TYPE: 'sqlite'`
  - `validateEnv({ DB_TYPE: 'mysql' })` lança, citando `DB_TYPE`
  - `validateEnv({ DB_TYPE: 'postgres' })` lança, citando `POSTGRES_HOST` e `POSTGRES_PASSWORD`
  - com as cinco `POSTGRES_*` e `POSTGRES_PORT: '5432'` → `POSTGRES_PORT === 5432`
- [ ] Implementar com `class-validator`/`class-transformer`; ligar `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })` no `CoreModule`.
- [ ] `.env.example` lista só `PORT`, `NODE_ENV`, `DB_TYPE`, `DB_SQLITE_PATH` e, comentadas, as `POSTGRES_*` sem senha.
- [ ] Portão; `git commit -m "feat: valida a configuração do ambiente"`

### Task 3: Porta genérica e base TypeORM

**Files:** Create `src/core/database/repository.ts`, `src/core/database/typeorm.repository.ts`, `test/support/in-memory.repository.ts`, `test/support/repository-contract.ts`, `src/core/database/typeorm.repository.spec.ts`

**Interfaces:** Produces
- `interface Page { limit: number; offset: number }`
- `abstract class Repository<T extends { id: string }>`: `save(entity: T): Promise<T>`, `findById(id: string): Promise<T | null>`, `findAll(page: Page): Promise<T[]>`, `delete(id: string): Promise<boolean>`
- `interface Mapper<T, M> { toDomain(model: M): T; toModel(entity: T): M }`
- `class TypeOrmRepository<T extends { id: string }, M extends { id: string }> implements Repository<T>`, `constructor(orm: import('typeorm').Repository<M>, mapper: Mapper<T, M>)`
- `class InMemoryRepository<T extends { id: string }> implements Repository<T>`
- `repositoryContract(name: string, create: () => Promise<Repository<{ id: string; name: string }>>): void`

- [ ] Teste de contrato que falha, rodado contra os dois adapters (TypeORM em SQLite `:memory:`, com `EntitySchema` de teste e `synchronize` só no teste):
  - `save` e `findById` devolvem o mesmo objeto
  - `save` com id existente substitui, sem duplicar
  - `findById` ausente → `null`
  - `findAll({ limit: 2, offset: 1 })` sobre ids `a,b,c,d` → `b,c` (ordem por `id`)
  - `delete` → `true`; de novo → `false`
- [ ] Implementar. `repository.ts` não importa nada.
- [ ] Portão; `git commit -m "feat: adiciona a porta de repositório e a base typeorm"`

### Task 4: Conexão e migrations

**Files:** Create `src/core/database/database.options.ts`, `database.module.ts`, `data-source.ts`, `database.spec.ts`, `src/migrations/index.ts`; Modify `src/core/core.module.ts`, `vitest.config.e2e.ts` (`env: { DB_SQLITE_PATH: ':memory:' }`), `package.json`

**Interfaces:**
- Consumes: `validateEnv`, `Env` (Tarefa 2).
- Produces: `databaseOptions(env: Env): DataSourceOptions`; `DatabaseModule` (`TypeOrmModule.forRootAsync` com `autoLoadEntities`); `migrations: Function[]` em `src/migrations/index.ts`.

- [ ] Testes que falham:
  - `sqlite` → `type: 'better-sqlite3'`, `synchronize: false`, `migrationsRun: true`
  - `postgres` → `type: 'postgres'`, `synchronize: false`, `migrationsRun: false`
  - num arquivo em pasta temporária inexistente: gravar com uma migration de teste, fechar, reabrir → o dado continua e a tabela `migrations` tem uma linha
- [ ] Implementar; script `"migration:run": "nest build && node --env-file-if-exists=.env node_modules/typeorm/cli.js -d dist/core/database/data-source.js migration:run"`.
- [ ] Portão; `git commit -m "feat: conecta ao banco com sqlite por padrão"`

### Task 5: Módulo de exemplo

**Files:** Create em `src/modules/example/`: `domain/item.ts`, `domain/item.repository.ts`, `application/items.service.ts`, `application/items.service.spec.ts`, `infrastructure/typeorm/item.model.ts`, `infrastructure/typeorm/typeorm-item.repository.ts`, `http/item.dto.ts`, `http/items.controller.ts`, `example.module.ts`; Create `src/migrations/<timestamp>-create-items.ts`, `test/items.e2e-spec.ts`; Modify `src/app.module.ts`, `src/migrations/index.ts`

**Interfaces:**
- Consumes: `Repository`, `Page`, `TypeOrmRepository`, `InMemoryRepository`, `migrations`.
- Produces: `class Item { id: string; name: string }`; `abstract class ItemRepository extends Repository<Item>`; `ItemsService` com `create(name)`, `list(page)`, `get(id)`, `replace(id, name)`, `remove(id)`; rotas `POST|GET /items`, `GET|PUT|DELETE /items/:id`.

- [ ] Teste do serviço que falha, com `InMemoryRepository`: `create` gera UUID; `get`, `replace` e `remove` de id ausente lançam `NotFoundException`; `replace` de id ausente não grava.
- [ ] e2e que falha:
  - `POST /items {name:'a'}` → 201 com `id`; `GET /items/:id` → 200; `PUT` → 200; `DELETE` → 204; `GET` → 404 `application/problem+json`
  - `POST {}` e `POST {name:''}` → 400; `name` com 256 caracteres → 400
  - `PUT /items/<uuid ausente>` → 404 e a lista não muda
  - `GET /items?limit=101`, `?limit=-1`, `?limit=abc`, `?offset=-1` → 400; sem query → `limit` 20, `offset` 0
- [ ] Implementar. Domínio e aplicação não importam TypeORM. O módulo liga a porta numa linha: `{ provide: ItemRepository, useClass: TypeOrmItemRepository }`. Migration com a API `Table`, colunas `varchar`.
- [ ] Portão; fumaça sem `.env` e sem `data/`: `npm run start:prod` → `POST /items` 201 e `data/app.sqlite` existe.
- [ ] `git commit -m "feat: adiciona módulo de exemplo com ports e adapters"`

### Task 6: Documentação e diagrama

**Files:** Create `docs/tecnologias/README.md`, `docs/tecnologias/postgresql.md`; Modify `README.md`, `CLAUDE.md`

- [ ] `tecnologias/README.md`: o que está ativo (SQLite), o que está documentado, e como acrescentar um guia.
- [ ] `postgresql.md`: `npm install pg`, variáveis, `npm run migration:run`, serviço do Compose, como testar; avisar que não é testado no scaffold.
- [ ] `README.md` e `CLAUDE.md`: estrutura do módulo, como criar um, como trocar de adapter.
- [ ] Diagrama das portas e adapters com a skill `archify`.
- [ ] Conferir cada comando citado; `git commit -m "docs: documenta o banco e o guia de postgresql"`

### Task 7: Docker

**Files:** Create `Dockerfile`, `.dockerignore`, `docker-compose.yml`; Modify `.github/workflows/ci.yml`, `docs/tecnologias/postgresql.md`

- [ ] `Dockerfile` em dois estágios, `node:24-slim`, `USER node`, `CMD ["node","dist/main"]`, `NODE_ENV=production`, volume em `/app/data` com dono `node`; no estágio final, `npm pkg delete scripts.prepare` antes de `npm ci --omit=dev`.
- [ ] `.dockerignore`: `node_modules`, `dist`, `data`, `.env*`, `.git`.
- [ ] Compose: `app` com volume; `postgres` no profile `postgres`, senha vinda do `.env`, sem padrão.
- [ ] CI: `docker build`, subir o contêiner e conferir `POST /items` → 201.
- [ ] Sem Docker local, nada disto é verificado antes do push; registrar no relatório. `git commit -m "build: adiciona docker"`

### Task 8: Segurança e PR

- [ ] Skill `security-audit` sobre a diferença desde `528539b`; corrigir o que o autor aprovar.
- [ ] Revisão final da branch por revisor independente.
- [ ] Com o ok do autor: push, reescrever título e descrição do PR #6, conferir a CI.
