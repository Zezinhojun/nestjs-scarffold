# API de login, etapa 1: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cadastro, login, renovação, logout e `GET /me`, com limite de tentativas, sobre PostgreSQL e Redis.

**Architecture:** Módulo `auth` com portas para usuários, sessões e contador de tentativas. PostgreSQL via TypeORM; Redis com adapter próprio e adapter em memória, cobertos pelo mesmo contrato. O `core` do scaffold não muda.

**Tech Stack:** NestJS 12 (ESM), TypeORM 1.x, `pg`, `redis`, `@nestjs/jwt`, `node:crypto` (argon2id), Vitest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-30-api-de-login-design.md` (só a etapa 1)

## Global Constraints

- Branch `feat/etapa-1`, criada a partir da `main`. **Docker e Compose instalados são pré-requisito; sem eles, parar.**
- Antes de qualquer comando: `source ~/.nvm/nvm.sh && nvm use 24.24.0`.
- Imports relativos terminam em `.js`. Dependências novas, só: `pg`, `redis`, `@nestjs/jwt`.
- `domain/` e `application/` não importam TypeORM nem Redis.
- Senha: 12 a 128 caracteres; argon2id com 19456 KiB, 2 passadas, paralelismo 1.
- Access token: 900 s. Sessão: 30 dias sem renovar, 90 dias no máximo.
- Limite: 5 em 15 minutos.
- `JWT_SECRET` (mínimo 32) e `REDIS_URL` obrigatórios; sem eles a aplicação não sobe.
- Commits em Conventional Commits, **sem coautoria**.

## Review Focus

- Muitas tentativas de login **ao mesmo tempo**: no máximo 5 chegam a conferir a senha (Task 4).
- Dois cadastros simultâneos do mesmo e-mail: 202 nos dois, uma linha só (Task 4).
- JWT expirado, assinado com outro segredo ou `alg: none`: 401 (Task 5).
- Refresh token malformado, ou de sessão encerrada: 401, nunca 500 (Task 5).
- Redis fora do ar: 503, nunca acesso liberado (Task 5).

---

### Task 1: PostgreSQL, Redis e remoção do exemplo

**Files:**
- Modify: `docker-compose.yml`, `.env.example`, `vitest.config.e2e.ts`, `package.json`, `src/app.module.ts`, `src/migrations/index.ts`
- Create: `test/support/global-setup.ts`
- Delete: os arquivos da seção "Apagar o exemplo" do README

**Interfaces:**
- Produces: serviços de teste em `127.0.0.1:5433` (usuário, senha e banco `test`) e `127.0.0.1:6380`; e2e com `DB_TYPE=postgres`, esquema recriado pelas migrations antes da suíte.

- [ ] **Step 1:** `npm install pg redis @nestjs/jwt`.
- [ ] **Step 2:** Compose: `postgres` e `redis` (`redis:8`, `--appendonly yes`, healthcheck `redis-cli ping`) sem profile, publicados só em `127.0.0.1`; `postgres-test` e `redis-test` no profile `test`, dados em `tmpfs`; `app` com `DB_TYPE=postgres`, `REDIS_URL`, `JWT_SECRET` e `depends_on` dos dois.
- [ ] **Step 3:** `vitest.config.e2e.ts`: `env` fixa `DB_TYPE`, as `POSTGRES_*` de teste, `REDIS_URL=redis://127.0.0.1:6380`, `JWT_SECRET` de teste com 32+ caracteres; `fileParallelism: false`; `globalSetup` que faz `dropDatabase()` e `runMigrations()` usando `databaseOptions(validateEnv(env))` com esses mesmos valores, **nunca os do `.env`**.
- [ ] **Step 4:** Apagar o exemplo seguindo o README.
- [ ] **Step 5:** `docker compose --profile test up -d --wait postgres-test redis-test`, depois `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 6:** `git commit -m "chore: usa postgres e redis e remove o exemplo"`

---

### Task 2: Usuários e senha

**Files:** em `src/modules/auth/`: `domain/user.ts`, `domain/user.repository.ts`, `application/password.ts`, `application/password.spec.ts`, `infrastructure/typeorm/{user.model.ts,typeorm-user.repository.ts}`; `test/support/in-memory-user.repository.ts`, `test/support/user-repository-contract.ts`, `test/users.e2e-spec.ts`; `src/migrations/1798700000000-create-users.ts`

**Interfaces:**

```ts
export class User { id!: string; email!: string; passwordHash!: string; }
export abstract class UserRepository extends Repository<User> {
  abstract findByEmail(email: string): Promise<User | null>;
  /** false se o e-mail já existe. */
  abstract insert(user: User): Promise<boolean>;
}
export function hashPassword(password: string): Promise<string>; // argon2id$19456$2$1$<sal>$<hash>, base64url
export function verifyPassword(password: string, stored: string): Promise<boolean>; // timingSafeEqual
```

Tabela `users`: `id` varchar primária, `email` varchar único, `passwordHash` varchar. `insert` devolve `false` só na violação de unicidade (código `23505`); outro erro sobe.

- [ ] **Step 1: Testes**

```ts
it('confere a senha certa e recusa a errada', async () => {
  const stored = await hashPassword('uma senha longa');
  expect(stored).toMatch(/^argon2id\$19456\$2\$1\$/);
  expect(stored).not.toContain('uma senha longa');
  await expect(verifyPassword('uma senha longa', stored)).resolves.toBe(true);
  await expect(verifyPassword('outra senha longa', stored)).resolves.toBe(false);
});
it('usa um sal diferente a cada vez', async () => {
  expect(await hashPassword('a'.repeat(12))).not.toBe(await hashPassword('a'.repeat(12)));
});

// contrato de usuários, rodado em memória e no PostgreSQL
it('não insere o mesmo e-mail duas vezes, nem ao mesmo tempo', async () => {
  const results = await Promise.all(
    ['1', '2'].map((id) => repository.insert({ id, email: 'a@b.com', passwordHash: 'h' })),
  );
  expect(results.sort()).toEqual([false, true]);
  await expect(repository.findByEmail('a@b.com')).resolves.toMatchObject({ email: 'a@b.com' });
  await expect(repository.findByEmail('x@b.com')).resolves.toBeNull();
});
```

- [ ] **Step 2:** Rodar → FAIL (módulos não existem).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run check && npm run test:e2e` → PASS.
- [ ] **Step 5:** `git commit -m "feat: usuários e hash de senha"`

---

### Task 3: Sessões e contador no Redis

**Files:** em `src/modules/auth/`: `domain/session.store.ts`, `domain/attempt.counter.ts`, `infrastructure/redis/{redis.client.ts,redis-session.store.ts,redis-attempt.counter.ts}`, `infrastructure/auth.config.ts`; `test/support/{in-memory-session.store.ts,in-memory-attempt.counter.ts,store-contracts.ts}`; `test/stores.e2e-spec.ts`

**Interfaces:**

```ts
export interface Session { id: string; userId: string; createdAt: number; }
export abstract class SessionStore {
  abstract create(session: Session, refreshHash: string, ttlSeconds: number): Promise<void>;
  abstract find(id: string): Promise<Session | null>;
  /** Atômico. Hash diferente do atual apaga a sessão e devolve false. */
  abstract rotate(id: string, oldHash: string, newHash: string, ttlSeconds: number): Promise<boolean>;
  abstract delete(id: string): Promise<void>;
}
export abstract class AttemptCounter {
  /** Soma um e devolve o total da janela, que começa na primeira soma. Atômico. */
  abstract hit(key: string, windowSeconds: number): Promise<number>;
  abstract reset(key: string): Promise<void>;
}
export class AuthConfig { JWT_SECRET!: string; REDIS_URL!: string; } // validado no módulo auth
```

`rotate` e `hit` usam script Lua. O cliente Redis usa `disableOfflineQueue: true`, escuta `error` e fecha no `onModuleDestroy`; qualquer falha de comando vira `ServiceUnavailableException`.

- [ ] **Step 1: Contratos** (memória e Redis)

```ts
it('troca o hash uma vez; reusar o antigo apaga a sessão', async () => {
  await store.create(session, 'h1', 60);
  await expect(store.rotate(session.id, 'h1', 'h2', 60)).resolves.toBe(true);
  await expect(store.find(session.id)).resolves.toEqual(session);
  await expect(store.rotate(session.id, 'h1', 'h3', 60)).resolves.toBe(false);
  await expect(store.find(session.id)).resolves.toBeNull();
});
it('duas trocas simultâneas: só uma vale', ...)   // Promise.all, um true no máximo
it('não cria sessão ao trocar um id ausente', ...) // rotate false, find null
it('expira', ...)                                  // ttl 1, esperar 1100 ms, find null
it('conta somas simultâneas sem perder nenhuma', async () => {
  const totals = await Promise.all(Array.from({ length: 20 }, () => counter.hit('k', 60)));
  expect(totals.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
});
it('reset zera; a janela expira', ...)
```

Mais um teste: `AuthConfig` recusa `JWT_SECRET` ausente ou com 31 caracteres e `REDIS_URL` ausente, citando o campo.

- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run check && npm run test:e2e` → PASS.
- [ ] **Step 5:** `git commit -m "feat: sessões e contador de tentativas no redis"`

---

### Task 4: Cadastro e login

**Files:** em `src/modules/auth/`: `application/auth.service.ts`, `application/auth.service.spec.ts`, `http/auth.controller.ts`, `http/auth.dto.ts`, `auth.module.ts`; Modify: `src/app.module.ts`; Test: `test/auth.e2e-spec.ts`

**Interfaces:**
- Consumes: `UserRepository`, `SessionStore`, `AttemptCounter`, `hashPassword`, `verifyPassword`.
- Produces:

```ts
export interface Tokens { accessToken: string; refreshToken: string; expiresIn: number; }
register(email: string, password: string, ip: string): Promise<void>;
login(email: string, password: string, ip: string): Promise<Tokens>;
```

- `email`: `@Transform` apara e põe em minúsculas (só se for string), `@IsEmail()`, `@MaxLength(254)`.
- `password` no cadastro: 12 a 128. No login: não vazia, máximo 128.
- `register`: conta por IP, calcula o hash **antes** de inserir, ignora o `false` do `insert`; 202 sem corpo.
- `login`: chave `login:<email>:<ip>`; soma **antes** de conferir; acima de 5, 429; e-mail inexistente confere contra um hash fixo; 401 `Credenciais inválidas`; sucesso zera a chave.
- JWT HS256, `{ sub, sid }`, 900 s. `refreshToken` = `<sessionId>.<32 bytes base64url>`; guarda-se o SHA-256.

- [ ] **Step 1: e2e** (antes de cada teste: `TRUNCATE users` e `FLUSHDB`, só nos serviços de teste)

```ts
const user = { email: 'a@b.com', password: 'uma senha longa' };

it('cadastra e responde igual para e-mail repetido', async () => {
  await http().post('/auth/register').send(user).expect(202, {});
  await http().post('/auth/register').send({ ...user, password: 'outra senha longa' }).expect(202, {});
  await http().post('/auth/login').send(user).expect(200); // a senha original vale
});
it('dois cadastros simultâneos do mesmo e-mail', ...) // 202 e 202; SELECT count(*) = 1
it('entra com o e-mail em outra caixa e com espaços', ...)
it('senha errada e e-mail inexistente dão a mesma resposta', ...) // corpo igual, fora requestId
it.each([{}, { ...user, password: 'curta' }, { ...user, password: 'a'.repeat(129) },
  { ...user, email: 'x' }, { ...user, email: ['a@b.com'] }, { ...user, admin: true }])(
  'recusa o cadastro %o', ...)                        // 400
it('bloqueia a sexta falha, mesmo com a senha certa', ...) // 5×401, depois 429
it('o sucesso zera a contagem', ...)
it('em 20 tentativas simultâneas, no máximo 5 conferem a senha', ...) // 5×401, 15×429
it('limita o cadastro por IP', ...)                   // 6º → 429
```

Unitário do serviço (adapters em memória): a senha nunca é gravada em texto; o refresh token guardado é o hash.

- [ ] **Step 2:** Rodar → FAIL (404).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 5:** `git commit -m "feat: cadastro e login"`

---

### Task 5: Renovação, logout e rota protegida

**Files:** `src/modules/auth/http/auth.guard.ts`, `http/me.controller.ts`; Modify: `auth.service.ts`, `auth.controller.ts`, `auth.dto.ts`, `auth.module.ts`; Test: `test/session.e2e-spec.ts`, `auth.service.spec.ts`

**Interfaces:**

```ts
refresh(refreshToken: string): Promise<Tokens>;      // 401
logout(sessionId: string): Promise<void>;
authenticate(accessToken: string): Promise<{ userId: string; sessionId: string }>; // 401
```

TTL da sessão: `min(30 dias, criada + 90 dias - agora)`; se não sobrar, 401 e apaga. O guard aceita só `Authorization: Bearer`, só HS256, e exige a sessão viva com o mesmo `userId`.

- [ ] **Step 1: Testes**

```ts
it('GET /me devolve id e email, sem o hash', ...)
it.each(['', 'Bearer', 'Basic abc', 'Bearer x.y.z'])('401 para %o', ...)
it('401 para token expirado, de outro segredo e alg none', ...)
it('renova e troca o refresh token; reusar o antigo encerra a sessão', ...) // o /me do token novo dá 401
it.each(['', 'sem-ponto', 'a.b', 'x'.repeat(10000)])('refresh %o → 400 ou 401, nunca 500', ...)
it('logout invalida o access token e o refresh na hora', ...)
it('com o Redis fora, /me e login respondem 503', ...) // app com REDIS_URL numa porta fechada

// unitário, com vi.useFakeTimers
it('expira após 30 dias sem renovar', ...)
it('renovando sempre, expira 90 dias depois do login', ...)
```

- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 5:** `git commit -m "feat: renovação, logout e rota protegida"`

---

### Task 6: CI e documentos

**Files:** Modify: `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`, `test/swagger.e2e-spec.ts` (se preciso)

- [ ] **Step 1:** CI: subir `postgres-test` e `redis-test` antes do `test:e2e`. Passo "Docker image": `docker compose up -d --wait postgres redis`, migration pelo contêiner do app, subir o app, `POST /auth/register` → 202, login → 200, `GET /me` → 200.
- [ ] **Step 2:** README: rotas, variáveis, como subir os serviços, rodar a migration e os testes. Trocar o que fala de scaffold e do exemplo. `CLAUDE.md`: objetivo do projeto, módulo `auth` como modelo, como rodar o e2e.
- [ ] **Step 3:** Rodar no terminal os comandos do README, num `.env` novo → aplicação de pé, cadastro e `GET /me` funcionando.
- [ ] **Step 4:** `npm run check && npm run test:e2e && npm run build` → PASS.
- [ ] **Step 5:** `git commit -m "docs: documenta a api e ajusta a ci"`

## Depois da execução

Revisor independente, `security-audit` da branch e `ponytail-review`. As etapas 2 e 3 têm plano próprio.
