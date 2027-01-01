# Catálogo de produtos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API `/products` sobre MongoDB, com atributos livres e filtro por categoria.

**Architecture:** O TypeORM sai; um `DatabaseModule` e um `MongooseRepository<T, D>` entram no `core`, cumprindo a mesma porta. O módulo `products` segue o formato do `example`.

**Tech Stack:** NestJS 12 (ESM), Mongoose 9, `@nestjs/mongoose` 12, MongoDB 8, Vitest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-30-catalogo-de-produtos-design.md`

## Global Constraints

- Branch `feat/catalogo`, criada a partir da `main`. **Docker e Compose são pré-requisito; sem eles, parar.**
- Antes de qualquer comando: `source ~/.nvm/nvm.sh && nvm use 24.24.0`.
- Imports relativos terminam em `.js`. Dependências novas, só: `mongoose`, `@nestjs/mongoose`.
- `domain/` e `application/` não importam Mongoose.
- `name` até 255; `category` até 100, minúscula; `description` até 2000 ou `null`; `price` inteiro de 0 a 100000000000; `attributes` até 50 chaves `^[A-Za-z][A-Za-z0-9_]{0,63}$`, valores texto (até 255), número finito ou booleano.
- Lista: `limit` padrão 20, máximo 100; ordem por `id`.
- O e2e usa **sempre** `mongodb://127.0.0.1:27018/catalogo_test`, nunca o `.env`.
- Commits em Conventional Commits, **sem coautoria**.

## Review Focus

- `attributes: {}` gravado e devolvido como `{}` (o Mongoose apaga objetos vazios por padrão) (Task 2).
- Chave de atributo `$gt`, `a.b`, `__proto__` ou `constructor`: 400, nunca gravada ou descartada em silêncio (Task 2).
- `?category=` vazio, repetido ou `category[$ne]=x`: 400, nunca a lista inteira (Task 2).
- `limit` zero no adapter: lista vazia, não "sem limite" (Task 1).
- MongoDB fora do ar durante o uso: 503 rápido (Task 1).

---

### Task 1: Trocar o banco no `core`

**Files:**
- Create: `src/core/database/{mongoose.repository.ts,page.dto.ts}`, `test/repository.e2e-spec.ts`
- Modify: `src/core/database/{database.module.ts,repository.ts}`, `src/core/config/{env.ts,env.spec.ts}`, `test/support/{in-memory.repository.ts,repository-contract.ts}`, `test/config.e2e-spec.ts`, `vitest.config.e2e.ts`, `docker-compose.yml`, `.env.example`, `src/app.module.ts`, `package.json`
- Delete: `src/modules/example/`, `src/migrations/`, `src/core/database/{data-source.ts,database.options.ts,database.spec.ts,typeorm.repository.ts,typeorm.repository.spec.ts}`, `test/items.e2e-spec.ts`, `test/example-module.e2e-spec.ts`

**Interfaces:**

```ts
// repository.ts
export type Filter<T> = { [K in keyof T]?: NonNullable<T[K]> };
export interface ListOptions<T> extends Page { where?: Filter<T>; }
abstract findAll(options: ListOptions<T>): Promise<T[]>;

// mongoose.repository.ts
export interface Mapper<T, D extends { _id: string }> { toDomain(document: D): T; toDocument(entity: T): D; }
export class MongooseRepository<T extends { id: string }, D extends { _id: string }> implements Repository<T> {
  constructor(model: Model<D>, mapper: Mapper<T, D>);
}
```

- `save`: `replaceOne` com `upsert`; `update`: `replaceOne` sem `upsert`, `true` se `matchedCount > 0`.
- `findAll`: `limit` 0 devolve `[]`; chaves `undefined` descartadas; `id` vira `_id`; cada valor vai como `{ $eq: valor }`.
- Falha de conexão ou de seleção de servidor vira `ServiceUnavailableException`; outro erro sobe.
- `PageDto` sai do exemplo para `page.dto.ts`, sem mudar.
- `MONGODB_URI`: obrigatória, começa com `mongodb://` ou `mongodb+srv://`. Saem `DB_*` e `POSTGRES_*`.
- `DatabaseModule`: `MongooseModule.forRootAsync` com `bufferCommands: false` e `serverSelectionTimeoutMS: 2000`.
- Compose: `mongo` (`mongo:8`, usuário e senha `MONGO_USER`/`MONGO_PASSWORD` com padrão `catalogo`, `127.0.0.1:27017`, healthcheck com `mongosh`) e `mongo-test` (profile `test`, `127.0.0.1:27018`, `tmpfs` em `/data/db`, sem usuário). Sai o `postgres`. `app` publica só em `127.0.0.1:${PORT:-3000}:3000`.
- `vitest.config.e2e.ts`: `env` com a URI de teste; `fileParallelism: false`.

- [ ] **Step 1:** `npm install mongoose @nestjs/mongoose` e `npm uninstall typeorm @nestjs/typeorm better-sqlite3`; tirar o script `migration:run`.
- [ ] **Step 2: Testes.** No contrato, os casos de filtro:

```ts
it('filtra por igualdade antes de paginar', async () => {
  for (const [id, name] of [['a','x'],['b','y'],['c','x'],['d','x']] as const)
    await repository.save({ id, name });
  await expect(filtered({ name: 'x' })).resolves.toEqual(['a','c','d']);
  await expect(filtered({ name: 'x' }, 2, 1)).resolves.toEqual(['c','d']);
  await expect(filtered({ name: 'x', id: 'c' })).resolves.toEqual(['c']);
  await expect(filtered({ name: undefined })).resolves.toEqual(['a','b','c','d']);
});
```

`test/repository.e2e-spec.ts` roda o contrato no `MongooseRepository` contra o `mongo-test`, limpando a coleção a cada teste, mais:

```ts
it('responde indisponível quando a conexão caiu', async () => {
  await connection.close();
  await expect(repository.findById('a')).rejects.toBeInstanceOf(ServiceUnavailableException);
});
```

`env.spec.ts`: recusa `MONGODB_URI` ausente, vazia e `postgres://x`, citando o campo. `config.e2e-spec.ts`: `MONGODB_URI=postgres://x` impede a subida.

- [ ] **Step 3:** `docker compose --profile test up -d --wait mongo-test`; `npm run test && npm run test:e2e` → FAIL.
- [ ] **Step 4:** Implementar e apagar os arquivos.
- [ ] **Step 5:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 6:** `git commit -m "feat: troca o typeorm pelo mongoose"`

---

### Task 2: Módulo de produtos

**Files:** em `src/modules/products/`: `products.module.ts`, `domain/{product.ts,product.repository.ts}`, `application/{products.service.ts,products.service.spec.ts}`, `http/{product.dto.ts,attributes.validator.ts,products.controller.ts}`, `infrastructure/mongoose/{product.schema.ts,mongoose-product.repository.ts}`; Modify: `src/app.module.ts`; Test: `test/products.e2e-spec.ts`

**Interfaces:**

```ts
export type Attributes = Record<string, string | number | boolean>;
export class Product { id!: string; name!: string; price!: number; category!: string; description!: string | null; attributes!: Attributes; }
export abstract class ProductRepository extends Repository<Product> {}
// ProductsService
create(data: Omit<Product, 'id'>): Promise<Product>;
list(options: ListOptions<Product>): Promise<Product[]>;
get(id: string): Promise<Product>;                              // 404 'Produto não encontrado'
replace(id: string, data: Omit<Product, 'id'>): Promise<Product>;
remove(id: string): Promise<void>;
```

- Schema: `_id` texto, `versionKey: false`, `minimize: false`, índice `{ category: 1, _id: 1 }`.
- `name` e `category`: `@Transform` apara (e `category` em minúsculas) só se for texto.
- `attributes`: `@Transform(({ obj }) => obj.attributes)` para validar o valor original; o validador recusa não-objeto, array, chaves fora do padrão, `constructor`, `prototype` e valores aninhados.
- `description` e `attributes` ausentes no `POST` e no `PUT` viram `null` e `{}`.
- Query `category` e `attributes` levam `@ApiPropertyOptional`, porque o Vitest não roda o plugin do Swagger.
- `ProductsModule` entra direto no `AppModule`, sem `ConditionalModule`.

- [ ] **Step 1: e2e** (limpa o banco a cada teste)

```ts
const product = { name: 'Livro', price: 4990, category: 'Livros', attributes: { paginas: 320, capa: 'dura', novo: true } };

it('cria, busca, substitui e apaga', ...)  // category 'livros'; PUT sem description e attributes → null e {}
it('devolve {} para attributes vazio', ...) // POST com {} e sem o campo; GET → {}
it.each([
  {}, { ...product, name: '   ' }, { ...product, category: '' }, { ...product, price: -1 },
  { ...product, price: 1.5 }, { ...product, price: '10' }, { ...product, price: 100000000001 },
  { ...product, extra: 1 }, { ...product, attributes: [] }, { ...product, attributes: { a: { b: 1 } } },
  { ...product, attributes: { a: null } }, { ...product, attributes: { $gt: 1 } },
  { ...product, attributes: { 'a.b': 1 } }, { ...product, attributes: { constructor: 'x' } },
  { ...product, attributes: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`k${i}`, i])) },
])('recusa %o', ...)                                              // 400
it('recusa a chave __proto__', ...)        // corpo enviado como texto JSON → 400
it('não cria pelo PUT', ...)               // 404 e lista vazia
it('filtra por categoria antes de paginar', ...) // 3 livros e 3 jogos; ?category=LIVROS&limit=2&offset=1
it.each(['category=', 'category=a&category=b', 'category[$ne]=x', 'limit=101', 'name=x'])(
  'recusa a consulta %s', ...)             // 400
it('documenta category, limit e offset como opcionais', ...)
```

`products.service.spec.ts`, com `InMemoryRepository`: cria com `id` e devolve pelo `get`; `get` e `remove` de id ausente lançam `NotFoundException`.

- [ ] **Step 2:** Rodar → FAIL (404 em `/products`).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 5:** `git commit -m "feat: catálogo de produtos"`

---

### Task 3: Docker, CI e documentos

**Files:** Modify: `Dockerfile`, `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`, `docs/tecnologias/README.md`; Create: `docs/tecnologias/mongodb.md`; Delete: `docs/tecnologias/postgresql.md`

- [ ] **Step 1:** Dockerfile: tirar a pasta `data` e o comentário do SQLite; manter `--ignore-scripts`.
- [ ] **Step 2:** CI: subir `mongo-test` antes do `test:e2e`. Passo Docker: `docker compose up -d --build`, esperar `GET /products`, `POST` → 201, `?category=ci` devolve 1, `/docs-json` com `NODE_ENV=development` mostra `ProductResponseDto`.
- [ ] **Step 3:** README: rotas, variáveis, como subir o MongoDB, rodar e testar; **sem autenticação, e `start:dev`/`start:prod` são acessíveis pela rede local**. `CLAUDE.md`: objetivo, `products` como modelo, e2e precisa do `mongo-test`. Guia `mongodb.md`: os passos para trocar o banco do scaffold, escritos a partir do que este projeto fez.
- [ ] **Step 4:** `docker compose up -d --build` → `POST /products` responde 201; `ss -ltn` mostra a porta só em `127.0.0.1`.
- [ ] **Step 5:** `npm run check && npm run test:e2e && npm run build` → PASS. `grep -rniE "typeorm|sqlite|postgres|example" src test docker-compose.yml Dockerfile .github README.md CLAUDE.md package.json` → nada além de `.env.example`.
- [ ] **Step 6:** `git commit -m "docs: documenta o catálogo e ajusta docker e ci"`

## Depois da execução

Revisor independente, `ponytail-review` e `security-audit` da branch.
