# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Objetivo

Scaffold base para todos os projetos NestJS do autor. Deve se manter atualizado e pronto para produção.

## Regras

- Nada específico de um domínio de negócio.
- Dependência nova só com justificativa.
- Toda funcionalidade base precisa de teste.
- O README acompanha as mudanças.
- Swagger é o padrão de documentação da API.

## Comandos

npm e Node 24.15 ou mais novo (`engine-strict` recusa versões antigas).

```bash
npm ci
npm run start:dev      # watch
npm run build          # apaga dist/ e compila
npm run check          # typecheck + lint:check + format:check + testes unitários
npm run test           # unitários: src/**/*.spec.ts
npm run test:e2e       # e2e: test/**/*.e2e-spec.ts

npm run test -- request-log             # um arquivo
npm run test -- -t "Hello World"        # um teste pelo nome
npm run test:e2e -- -t "404"            # um teste e2e
```

`npm run lint` e `npm run format` alteram arquivos; para só verificar, use `lint:check` e `format:check`.

## Arquitetura

NestJS 12 sobre Express, em **ESM**: imports relativos terminam em `.js`.

O `CoreModule` (`src/core/`), importado pelo `AppModule`, concentra o que vale para toda requisição:

- Middleware de log: `X-Request-Id` e um registro por requisição, sem corpo, headers ou query string.
- `ProblemDetailsFilter`: todo erro vira `application/problem+json`. `trackRequest` é chamado também pelo filtro, porque erros do parser de corpo acontecem antes do middleware.
- `ValidationPipe` global, que recusa campos não declarados.

Como fica num módulo, o e2e testa a mesma configuração da aplicação. O que é feito no `main.ts` não passa pelo e2e: por isso o Swagger está em `setupSwagger()` (`src/core/swagger.ts`), chamado pelo `main.ts` e pelo teste. Ele serve `/docs` e `/docs-json`, exceto com `NODE_ENV=production` (padrão do `start:prod`; a sintaxe do script exige shell POSIX).

O `AppController` é só um exemplo.

## Cuidados

- DTOs ficam em arquivos `*.dto.ts`. O plugin do Swagger (`nest-cli.json`) só documenta os campos deles, e só no `nest build`/`nest start`; o Vitest não roda o plugin.
- `.env.example` lista variáveis que ninguém lê: nada carrega `.env`, e só `PORT` e `NODE_ENV` são usadas.
- Com `transform: true`, `@Param('id') id: number` recebe `NaN` para texto inválido. Use `ParseIntPipe`.
- DTO dentro de DTO só é validado com `@ValidateNested()` e `@Type()`.
- O Vitest não confere tipos; quem confere é o `npm run typecheck`.
- O `eslint` não é o linter. Ele só é instalado como exigência do `eslint-plugin-simple-import-sort`, que o oxlint roda via `jsPlugins` (`.oxlintrc.json`).
- TypeScript 7 ainda não é usado.

## Convenções e verificações

- Conventional Commits, validados no hook `commit-msg`. Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`, `build`.
- O hook `pre-commit` roda lint-staged (oxlint com `--fix` e Prettier).
- `any` e operações inseguras são erro fora dos testes.
- A CI roda em pull requests: `check`, `test:e2e` e `build`.
