# Atualização para NestJS 12 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar o scaffold ao NestJS 12 no padrão atual do `nest new` (ESM, Vitest, oxlint).

**Architecture:** Migração em passos, um commit cada, sem mudar o comportamento. Os testes existentes são a prova.

**Tech Stack:** Node 24, NestJS 12, TypeScript 6, Vitest 5, Vite 8, oxlint, Prettier 3.

**Spec:** `docs/superpowers/specs/2026-12-30-atualizacao-nest12-design.md`

**Referência de configuração:** modelo `ts-esm` dentro do pacote `@nestjs/schematics@12` (`dist/lib/application/files/ts-esm`).

## Global Constraints

- Branch `chore/nest-12`, criada a partir de `feat/ciclo-requisicao`.
- Log, erros e validação não mudam; nos testes muda só a sintaxe.
- `any` e operações inseguras seguem como erro fora dos testes.
- Manter Husky, commitlint e Conventional Commits.
- Sem `npm audit fix --force`; TypeScript 7 fora.
- Fora: funcionalidades novas, `.env`, `@nestjs/mau`, `@nestjs/observe`.

**Portão** (todo commit a partir da tarefa 2): `npm run check && npm run test:e2e && npm run build` passam, com os mesmos 12 unitários e 10 e2e.

**Fumaça** (tarefas 4 e 5): `NODE_ENV=production PORT=3999 npm run start:prod` e `curl localhost:3999/` → 200, e o log traz `"message":{"method":"GET","path":"/"`.

## Review Focus

1. O NestJS 12 muda o formato do objeto no log: a Fumaça da tarefa 4 precisa mostrar o mesmo formato de hoje.
2. Import sem `.js` passa nos testes e quebra em produção: Fumaça na tarefa 5.
3. `commitlint.config.js` deixa de carregar com `"type": "module"`, e o hook para de validar: teste na tarefa 5.
4. O Vitest não checa tipos como o ts-jest: `check` passa a rodar `tsc --noEmit` (tarefa 6).
5. `start:prod` apontando para um caminho que o build deixou de gerar: Fumaça nas tarefas 4 e 5.

---

### Task 1: Documentos pendentes

- [ ] `git checkout -b chore/nest-12 feat/ciclo-requisicao`
- [ ] `git add CLAUDE.md docs && git commit -m "docs: adiciona CLAUDE.md, desenhos e planos"`

### Task 2: Atualizações dentro das versões atuais

**Files:** `package.json`, `package-lock.json`

- [ ] `npm update && npm audit fix`
- [ ] Portão; `npm audit --omit=dev` → `found 0 vulnerabilities`; `npm audit` sem críticas ou altas.
- [ ] `git commit -am "build: atualiza dependências nas versões atuais"`

### Task 3: Node 24

**Files:** Create `.nvmrc` (`24`); Modify `package.json` (`"engines": {"node": ">=24.9"}`, `@types/node@^24`), `.github/workflows/ci.yml` (`node-version-file: .nvmrc`)

- [ ] Aplicar; Portão.
- [ ] `git add .nvmrc .github package.json package-lock.json && git commit -m "build: exige node 24"`

### Task 4: NestJS 12 e TypeScript 6

**Files:** `package.json`, `package-lock.json`, o que o compilador exigir em `src/` e `test/`

- [ ] Ler https://docs.nestjs.com/migration-guide e anotar no registro o que se aplica.
- [ ] `npm install @nestjs/{common,core,platform-express,swagger}@^12` e `npm install -D @nestjs/{cli,schematics,testing}@^12 typescript@^6`
- [ ] Portão e Fumaça. Se o Jest não carregar os pacotes ESM, não fazer commit: juntar com as tarefas 5 e 6 (previsto no desenho) e registrar.
- [ ] `git commit -am "build: atualiza para nestjs 12"`

### Task 5: ESM

**Files:** `package.json` (`"type": "module"`), `tsconfig.json`, `tsconfig.build.json`, `src/**/*.ts`, `test/**/*.ts`, `commitlint.config.js`

- [ ] `module`/`moduleResolution: nodenext`, como no modelo; manter as opções de rigor atuais.
- [ ] Imports relativos com `.js`; `import request from 'supertest'`; `export default` no commitlint.
- [ ] Portão e Fumaça.
- [ ] `echo "errado" | npx commitlint` falha; `echo "feat: ok" | npx commitlint` passa.
- [ ] `git commit -am "build!: migra o projeto para esm"`

### Task 6: Vitest

**Files:** Create `vitest.config.ts`, `vitest.config.e2e.ts` (como no modelo); Delete `test/jest-e2e.json`; Modify `package.json`, `tsconfig.json` (`types: ["vitest/globals", "node"]`), `*.spec.ts`, `test/*.e2e-spec.ts`

**Interfaces:** Produces os scripts `test`, `test:e2e`, `test:cov`, `typecheck` (`tsc --noEmit`), e `check` incluindo `typecheck`.

- [ ] Instalar `vitest@^5 @vitest/coverage-v8@^5 vite@^8`; remover `jest ts-jest @types/jest ts-loader ts-node`.
- [ ] Trocar `jest.` por `vi.`; `jest.SpyInstance` por `MockInstance`; `mockImplementation()` por `mockImplementation(() => undefined)`.
- [ ] Portão.
- [ ] Prova: remover `forbidNonWhitelisted` do `CoreModule` → o e2e "recusa" falha; restaurar.
- [ ] `git add -A vitest.config*.ts test src package.json package-lock.json tsconfig.json && git commit -m "test: migra de jest para vitest"`

### Task 7: oxlint

**Files:** Create `.oxlintrc.json`; Delete `eslint.config.mjs`; Modify `package.json`, `.lintstagedrc.json`

- [ ] Instalar `oxlint oxlint-tsgolint`; portar `no-explicit-any`, as cinco `no-unsafe-*`, `prefer-nullish-coalescing`, `prefer-optional-chain`, `no-unused-vars` (`^_`), e o relaxamento para testes.
- [ ] Scripts: `lint` = `oxlint --type-aware --fix src/ test/`; `lint:check` = o mesmo sem `--fix`.
- [ ] Prova: um `const x: any = 1;` em `src/` faz `lint:check` falhar; remover.
- [ ] **Parar e listar ao usuário** as regras sem equivalente (em especial a ordenação de imports). Só seguir com o ok.
- [ ] Remover `eslint`, `@eslint/*`, `typescript-eslint`, `eslint-*`, `globals`; Portão.
- [ ] `git add -A .oxlintrc.json eslint.config.mjs .lintstagedrc.json package.json package-lock.json src test && git commit -m "build: troca eslint por oxlint"`

### Task 8: Demais ferramentas

**Files:** `package.json`, `package-lock.json`

- [ ] Remover o que não é usado: `@swc/cli @swc/core tsconfig-paths source-map-support` (conferir com `grep` antes) e o script `test:debug` antigo (usar o do modelo).
- [ ] Atualizar para a versão mais nova o que `npm outdated` ainda listar, exceto `typescript` e `@types/node`.
- [ ] Portão; `npm audit --omit=dev` → 0; anotar o que sobrar em desenvolvimento.
- [ ] `git commit -am "build: atualiza ferramentas e remove as não usadas"`

### Task 9: Swagger

**Files:** Create `src/core/swagger.ts`; Modify `src/main.ts`; Test: `test/swagger.e2e-spec.ts`

**Interfaces:** Produces `setupSwagger(app: INestApplication): void`, chamada no `main.ts`; o e2e chama a mesma função.

- [ ] Teste que falha: fora de produção, `GET /docs` → 200 e `GET /docs-json` → 200 com `openapi`; com `NODE_ENV=production`, os dois → 404.
- [ ] Implementar com `SwaggerModule.setup('docs', ...)`; título e versão vêm do `package.json` ou de um valor genérico, sem nada de negócio.
- [ ] Portão; abrir `http://localhost:3000/docs` com `npm run start:dev`.
- [ ] `git add src test && git commit -m "feat: adiciona documentação da api com swagger"`

### Task 10: CI e documentação

**Files:** `.github/workflows/ci.yml`, `CLAUDE.md`, `README.md`

- [ ] CI: `npm ci`, `npm run check`, `npm run test:e2e`, `npm run build` (sem `lint` com `--fix`).
- [ ] `CLAUDE.md`: Swagger é o padrão de documentação da API (`/docs`, desligado em produção); o `eslint` fica instalado só pelo plugin de ordenação. Comandos, arquitetura (`CoreModule`, ESM, `.js` nos imports) e verificações atuais. README: requisitos e comandos.
- [ ] Portão.
- [ ] `git commit -am "ci: roda as verificações completas e atualiza a documentação"`
