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
- SQLite é o banco padrão. Outra tecnologia só entra quando o projeto pedir: leia o guia em `docs/tecnologias/` antes, instale só o que foi pedido e escreva os testes.
- Persistência sempre atrás de uma porta. `domain/` e `application/` não importam ORM.

`examples/` guarda projetos prontos, independentes do scaffold: consulte como referência; `check`, `build`, Docker e CI os ignoram.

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

O `DatabaseModule` (`src/core/database/`) conecta o TypeORM. `Repository<T>` é a porta genérica e `TypeOrmRepository` a base do adapter. Migrations ficam em `src/migrations/` e entram na lista do `index.ts`.

`src/modules/example/` é o modelo de módulo (`domain`, `application`, `infrastructure`, `http`); o adapter é escolhido no `useClass` do módulo. `AppController` e `example` são exemplos; o `example` não tem autenticação e não é carregado em produção.

## Cuidados

- Em entidade de domínio, campo que pode ficar vazio é `campo: T | null`, não `campo?: T`: o TypeORM ignora `undefined` ao gravar e os adapters passariam a divergir.
- DTOs ficam em arquivos `*.dto.ts`. O plugin do Swagger (`nest-cli.json`) só documenta os campos deles, e só no `nest build`/`nest start`; o Vitest não roda o plugin.
- O `.env` é carregado pelo `ConfigModule` e validado em `src/core/config/env.ts`: variável nova entra lá e no `.env.example`.
- O e2e usa SQLite em memória (`vitest.config.e2e.ts`).
- O Vitest não roda o plugin do Swagger: confira campos de DTO no `/docs-json` da aplicação compilada.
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
