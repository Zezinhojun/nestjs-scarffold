# PostgreSQL

A configuração já existe no código. **Ela nunca foi executada contra um servidor PostgreSQL no scaffold.**

## Ligar

1. `npm install pg`
2. No `.env`:

   ```
   DB_TYPE=postgres
   POSTGRES_HOST=localhost
   POSTGRES_PORT=5432
   POSTGRES_USER=...
   POSTGRES_PASSWORD=...
   POSTGRES_DB=...
   POSTGRES_SSL=false
   ```

   As cinco primeiras `POSTGRES_*` são obrigatórias; sem elas a aplicação não sobe.

   **Banco em outra máquina: use `POSTGRES_SSL=true`**, senão senha e dados podem trafegar sem cifra. O certificado do servidor é verificado.

3. `npm run migration:run`. No PostgreSQL as migrations não rodam sozinhas, para várias instâncias não disputarem a mesma.
4. `npm run start:dev`

## Com Docker Compose

Preencha `POSTGRES_USER`, `POSTGRES_PASSWORD` e `POSTGRES_DB` no `.env`, faça o passo 1 e rode:

```bash
DB_TYPE=postgres POSTGRES_HOST=postgres docker compose --profile postgres up -d --wait postgres
DB_TYPE=postgres POSTGRES_HOST=postgres docker compose --profile postgres run --build --rm app node node_modules/typeorm/cli.js -d dist/core/database/data-source.js migration:run
DB_TYPE=postgres POSTGRES_HOST=postgres docker compose --profile postgres up --build
```

## Testar

Os testes do scaffold usam SQLite em memória. Para o PostgreSQL, o projeto precisa de testes próprios, com o banco migrado antes e limpo entre um teste e outro. O contrato em `test/support/repository-contract.ts` serve de base: rode-o contra um `DataSource` PostgreSQL.

## Migrations

Uma migration escrita com a API `Table` (como as de `src/migrations/`) vale nos dois bancos. SQL escrito à mão pode valer em um só.
