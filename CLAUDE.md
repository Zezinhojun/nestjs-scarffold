# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Objetivo

Scaffold base para todos os projetos NestJS do autor. Deve se manter atualizado e pronto para produção.

## Regras

- Nada específico de um domínio de negócio.
- Dependência nova só com justificativa.
- Toda funcionalidade base precisa de teste.
- O README acompanha as mudanças. Hoje ele ainda é o texto padrão do Nest.

## Comandos

CI e workflow usam npm e Node 22.

```bash
npm ci
npm run start:dev      # watch
npm run build          # apaga dist/ e compila
npm run check          # lint:check + format:check + testes unitários
npm run test           # unitários: src/**/*.spec.ts
npm run test:e2e       # e2e: test/*.e2e-spec.ts

npm run test -- app.controller          # um arquivo
npm run test -- -t "Hello World"        # um teste pelo nome
npm run test:e2e -- -t "/ (GET)"        # um teste e2e
```

`npm run lint` e `npm run format` alteram arquivos; para só verificar, use `lint:check` e `format:check`.

## Arquitetura

NestJS 11 sobre Express. Por enquanto há só o esqueleto: `main.ts` sobe o `AppModule` na porta `PORT` (padrão 3000), com um `AppController` e um `AppService` de exemplo.

Lacunas que o código não mostra por si só:

- `.env.example` lista `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET` e `LOG_LEVEL`, mas nada carrega arquivos `.env` e só `PORT` é lida. Não há banco, autenticação nem logger configurados.
- `@nestjs/swagger` e `swagger-ui-express` estão instalados, mas não são usados.
- O e2e cria a aplicação a partir do `AppModule`, sem passar pelo `main.ts`. Configuração global (pipes, filtros, interceptors) feita só no `main.ts` não é testada.

## Convenções e verificações

- Commits seguem Conventional Commits, validados pelo commitlint no hook `commit-msg`. Tipos aceitos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`, `build`.
- O hook `pre-commit` roda lint-staged (ESLint com `--fix` e Prettier).
- O ESLint usa regras com tipos: `any` e operações inseguras são erro fora dos testes; imports e exports são ordenados. O `tsconfig.json` mantém `noImplicitAny: false`.
- A CI (`.github/workflows/ci.yml`) roda só em pull requests: `lint`, `test` e `build`. Ela não roda `format:check` nem `test:e2e`, e usa o `lint` com `--fix`. Rode `check` e `test:e2e` localmente antes do PR.
