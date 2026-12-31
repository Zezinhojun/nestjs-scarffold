# MongoDB

Passos para trocar o TypeORM do scaffold pelo MongoDB. Foram feitos e testados no projeto `catalogo-de-produtos`.

## 1. O que instalar

```bash
npm install mongoose @nestjs/mongoose
npm uninstall typeorm @nestjs/typeorm better-sqlite3
```

## 2. Configuração

- `src/core/config/env.ts`: sai `DB_*` e `POSTGRES_*`; entra `MONGODB_URI`, obrigatória.
- `src/core/database/database.module.ts`: `MongooseModule.forRootAsync` com `bufferCommands: false` e `serverSelectionTimeoutMS`, para o banco fora do ar virar erro rápido.
- Apague `data-source.ts`, `database.options.ts`, `typeorm.repository.ts`, `src/migrations/`, os testes deles e o script `migration:run`.
- `docker-compose.yml`: um MongoDB para desenvolvimento e outro, em `tmpfs`, para testes.
- `Dockerfile`: a pasta `data` não é mais necessária.

## 3. Porta e adapter

A porta `Repository<T>` não muda para a troca de banco. Crie `src/core/database/mongoose.repository.ts` com `MongooseRepository<T, D>`, e em cada módulo:

- `infrastructure/mongoose/<nome>.schema.ts`, com `_id` texto e `versionKey: false`;
- `infrastructure/mongoose/mongoose-<nome>.repository.ts`, com o mapeamento;
- no módulo, `MongooseModule.forFeature` e o `useClass` do adapter.

Cuidados que os testes pegaram ou evitam:

- `limit(0)` no MongoDB significa "sem limite": o adapter devolve lista vazia.
- Mande cada valor do filtro como `{ $eq: valor }`, para não virar operador.
- Objeto vazio só é gravado com `minimize: false`.

## 4. Como testar

Rode o contrato de `test/support/repository-contract.ts` no adapter, contra um MongoDB real (`test/repository.e2e-spec.ts`). O e2e fixa a URI em `vitest.config.e2e.ts` e usa `fileParallelism: false`.

## 5. Verificado

Contrato, e2e, imagem Docker e Compose locais, com `mongo:8`. Não verificados: banco remoto, TLS, autenticação nos testes e réplica (não há transações).
