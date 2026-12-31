# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Objetivo

Chat em tempo real por salas, com login pela `api-de-login`. Desenho em `docs/superpowers/specs/`.

## Regras

- Token nunca em URL nem em log.
- `domain/` e `application/` não importam WebSocket, ORM nem Redis.
- Toda mensagem passa pelo banco e depois pelo `Broadcast`: nunca entregue direto aos sockets da instância.
- Dependência nova só com justificativa.
- O README acompanha as mudanças no protocolo.
- Os e2e usam PostgreSQL e Redis: `docker compose --profile test up -d --wait postgres-test redis-test`.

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

`src/modules/chat/`: o `ChatService` (`application/`) concentra regras e protocolo e fala com um `ChatClient`; `ws/chat.gateway.ts` só liga o socket a ele. Portas em `domain/`; os adapters em memória ficam em `test/support/in-memory-chat.ts` e passam pelos mesmos contratos dos reais.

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
- O e2e usa os serviços de teste (`test/support/test-env.ts`) e roda um arquivo por vez.
- Todo teste que monta o `AppModule` precisa de `app.useWebSocketAdapter(new WsAdapter(app))`; sem ele o Nest encerra o processo.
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
