# Ciclo de requisição Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao scaffold log por requisição, erros em Problem Details e validação global, com testes.

**Architecture:** Um `CoreModule` em `src/core/`, importado pelo `AppModule`, registra o middleware de log, o filtro (`APP_FILTER`) e o pipe (`APP_PIPE`). O e2e usa o mesmo módulo.

**Tech Stack:** NestJS 11, Express 5, Jest, Supertest.

**Spec:** `docs/superpowers/specs/2026-12-29-ciclo-requisicao-design.md`

## Global Constraints

- Node 22 na CI; npm.
- Dependências novas: apenas `class-validator` e `class-transformer`.
- Nada de domínio de negócio. Rotas de apoio aos testes só em `test/`.
- Log sem corpo, sem headers e sem query string.
- Commits em Conventional Commits.
- Antes de começar: `git checkout -b feat/ciclo-requisicao main` e `npm ci`.

## Review Focus

1. **JSON malformado:** o parser falha antes do middleware; ainda assim deve haver 400, `requestId` e linha de log (tarefa 2).
2. **5xx lançado de propósito** (`ServiceUnavailableException('db host x')`): o texto interno não pode sair na resposta (tarefa 2).
3. **`X-Request-Id` hostil** (longo ou com espaços): deve ser trocado por um UUID (tarefa 1).
4. **Corpo grande demais:** 413 em Problem Details, não 500 (tarefa 2).
5. **Cliente desconecta antes da resposta:** a requisição ainda é registrada (tarefa 1).

---

### Task 1: Log por requisição

**Files:**
- Create: `src/core/request-log.ts`, `src/core/request-log.middleware.ts`, `src/core/core.module.ts`
- Modify: `src/app.module.ts` (importar `CoreModule`), `src/main.ts`
- Test: `src/core/request-log.spec.ts`

**Interfaces:**
- Produces: `trackRequest(req: Request, res: Response): string` devolve o ID; chamada duas vezes para o mesmo `req`, devolve o mesmo ID e registra uma vez só.
- Produces: `RequestLogMiddleware implements NestMiddleware`, aplicado em `forRoutes('{*path}')`.
- Produces: `CoreModule`.

- [ ] **Step 1: Escrever os testes que falham.** `req` e `res` são falsos (`res` é um `EventEmitter` com `setHeader` e `statusCode`); `Logger.prototype.log` é espionado.

```ts
it('reaproveita um X-Request-Id válido', () => {
  // header 'abc-123'
  expect(trackRequest(req, res)).toBe('abc-123');
  expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', 'abc-123');
});
it.each(['a'.repeat(129), 'com espaço'])('troca um ID inválido por UUID', (id) => {
  expect(trackRequest(reqWith(id), res)).toMatch(/^[0-9a-f-]{36}$/);
});
it('registra uma vez, sem query string', () => {
  // originalUrl '/users?token=x', statusCode 201
  trackRequest(req, res);
  trackRequest(req, res);
  res.emit('close');
  expect(log).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith(
    expect.objectContaining({ method: 'GET', path: '/users', status: 201 }),
  );
});
it('registra mesmo se o cliente desconectar', () => {
  trackRequest(req, res);
  res.emit('close'); // sem 'finish'
  expect(log).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2:** `npm run test -- request-log` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar.** ID válido: `/^[\w.-]{1,128}$/`; senão `randomUUID()`. Guardar o ID num `WeakMap` por `req`. Registrar no evento `close` o objeto `{ method, path, status, durationMs, requestId }` com `new Logger('HTTP')`. Em `main.ts`: `NestFactory.create(AppModule, { logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }) })`.
- [ ] **Step 4:** `npm run test && npm run test:e2e` → PASS.
- [ ] **Step 5:** `git add src && git commit -m "feat: adiciona log por requisição"`

### Task 2: Erros em Problem Details

**Files:**
- Create: `src/core/problem-details.filter.ts`, `test/support/probe.module.ts`
- Modify: `src/core/core.module.ts`
- Test: `src/core/problem-details.filter.spec.ts`, `test/request-cycle.e2e-spec.ts`

**Interfaces:**
- Consumes: `trackRequest(req, res): string`.
- Produces: `ProblemDetailsFilter implements ExceptionFilter`, registrado como `APP_FILTER`.
- Produces: `ProbeModule` com `GET /probe/boom` (`throw new Error('segredo')`) e `GET /probe/unavailable` (`throw new ServiceUnavailableException('db host x')`).

- [ ] **Step 1: Escrever os testes que falham.** O e2e importa `AppModule` e `ProbeModule`.

```ts
it('404 em problem+json', async () => {
  const res = await request(app.getHttpServer()).get('/nao-existe?x=1').expect(404);
  expect(res.headers['content-type']).toContain('application/problem+json');
  expect(res.body).toMatchObject({
    type: 'about:blank', title: 'Not Found', status: 404, instance: '/nao-existe',
  });
  expect(res.body.requestId).toBe(res.headers['x-request-id']);
});
it.each([['/probe/boom', 500, 'segredo'], ['/probe/unavailable', 503, 'db host x']])(
  '%s não vaza detalhe interno', async (url, status, secret) => {
    const res = await request(app.getHttpServer()).get(url).expect(status);
    expect(res.text).not.toContain(secret);
    expect(res.body.detail).toBe('Erro interno');
  },
);
it('JSON malformado: 400 com requestId e log', async () => {
  const res = await request(app.getHttpServer())
    .post('/nao-existe').set('Content-Type', 'application/json').send('{"a":').expect(400);
  expect(res.body.requestId).toBeDefined();
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
});
it('corpo grande demais: 413', () =>
  request(app.getHttpServer()).post('/nao-existe').send({ a: 'x'.repeat(200_000) }).expect(413));
```

Unitário:

```ts
it('lista as mensagens de validação em errors', () => {
  filter.catch(new BadRequestException(['email deve ser um e-mail']), host);
  expect(body).toMatchObject({
    status: 400, detail: 'Dados inválidos', errors: ['email deve ser um e-mail'],
  });
});
```

- [ ] **Step 2:** `npm run test -- problem-details; npm run test:e2e` → FAIL.
- [ ] **Step 3: Implementar** `catch(exception: unknown, host: ArgumentsHost): void`. Status: o de `HttpException`; senão `status`/`statusCode` 4xx do erro (caso do 413); senão 500. Com status ≥ 500, `detail` é `'Erro interno'` e a exceção vai para `Logger.error` com stack e `requestId`. `title` vem de `STATUS_CODES` (`node:http`).
- [ ] **Step 4:** `npm run test && npm run test:e2e` → PASS.
- [ ] **Step 5:** `git add src test && git commit -m "feat: padroniza erros em problem details"`

### Task 3: Validação global e README

**Files:**
- Modify: `package.json`, `package-lock.json`, `src/core/core.module.ts`, `test/support/probe.module.ts`, `README.md`
- Test: `test/request-cycle.e2e-spec.ts`

**Interfaces:**
- Consumes: `CoreModule`, `ProblemDetailsFilter`, `ProbeModule`.
- Produces: `ValidationPipe` como `APP_PIPE`, com `{ whitelist: true, forbidNonWhitelisted: true, transform: true }`.

- [ ] **Step 1:** `npm install class-validator class-transformer`
- [ ] **Step 2: Escrever os testes que falham.** Adicionar ao `ProbeModule` um `POST /probe` com DTO `{ @IsEmail() email: string }` que devolve o DTO.

```ts
it.each([
  [{ email: 'x' }],
  [{ email: 'a@b.com', admin: true }],
])('recusa %j com errors', async (payload) => {
  const res = await request(app.getHttpServer()).post('/probe').send(payload).expect(400);
  expect(res.body.errors.length).toBeGreaterThan(0);
});
it('aceita um corpo válido', () =>
  request(app.getHttpServer()).post('/probe').send({ email: 'a@b.com' }).expect(201));
```

- [ ] **Step 3:** `npm run test:e2e` → FAIL (corpos inválidos retornam 201).
- [ ] **Step 4: Implementar** o provider `APP_PIPE` no `CoreModule`.
- [ ] **Step 5: README.** Substituir o texto padrão do Nest por: objetivo, comandos, log (`X-Request-Id`, JSON em produção), formato de erro e regra de validação.
- [ ] **Step 6:** `npm run check && npm run test:e2e && npm run build` → tudo passa.
- [ ] **Step 7:** `git add package.json package-lock.json src test README.md && git commit -m "feat: adiciona validação global"`
