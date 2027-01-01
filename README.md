# nestjs-scaffold

Base para novos projetos NestJS 12 (ESM): log por requisição, erros padronizados, validação de entrada, Swagger e banco de dados com ports e adapters.

## Começar um projeto

Precisa de Node 24.15 ou mais novo (`nvm use`), npm e um shell POSIX. Docker é opcional.

```bash
git clone git@github.com:Zezinhojun/nestjs-scarffold.git meu-projeto
cd meu-projeto
rm -rf examples            # os projetos de exemplo não fazem parte da base
rm -rf .git && git init   # histórico novo; os hooks de commit precisam do git
npm ci
```

Depois:

1. Troque o nome em `package.json` (`npm pkg set name=meu-projeto && npm install --package-lock-only`) e o título deste README.
2. Escreva os seus módulos a partir do [exemplo](#módulos-e-adapters).
3. [Apague o exemplo](#apagar-o-exemplo).

## Exemplos

[`examples/`](examples/) guarda projetos completos feitos a partir deste scaffold. Cada um é independente, com `package.json`, testes e README próprios.

| Projeto | O que é | Usa |
|---|---|---|
| [`lista-de-tarefas`](examples/lista-de-tarefas/README.md) | tarefas com prazo, status e filtro | SQLite |
| [`catalogo-de-produtos`](examples/catalogo-de-produtos/README.md) | catálogo com busca e categorias | MongoDB |
| [`api-de-login`](examples/api-de-login/README.md) | cadastro, confirmação de e-mail, sessões e dispositivos | PostgreSQL, Redis |
| [`chat`](examples/chat/README.md) | chat por salas em tempo real, com várias instâncias | WebSocket, PostgreSQL, Redis |

Para rodar um, copie a pasta para fora do repositório e siga o README dela:

```bash
cp -r examples/chat ~/chat && cd ~/chat
git init && npm ci
```

Antes de usar um deles:

- São retratos do momento em que foram feitos: mudanças na base não chegam a eles, e a CI deste repositório não os testa.
- Foram feitos para praticar. `lista-de-tarefas` e `catalogo-de-produtos` não têm autenticação.
- O `chat` precisa da `api-de-login` rodando.

## Contribuir

Veja o [CONTRIBUTING.md](CONTRIBUTING.md).

## Rodar

```bash
npm run start:dev                  # desenvolvimento, http://localhost:3000
npm run build && npm run start:prod
```

Funciona sem `.env`. Para mudar algo, copie `.env.example` para `.env`.

| Variável | Valor |
|---|---|
| `PORT` | padrão 3000 |
| `NODE_ENV` | `production` desliga o Swagger e o exemplo, e liga o log em JSON |
| `DB_TYPE` | `sqlite` (padrão) ou `postgres` |
| `DB_SQLITE_PATH` | padrão `data/app.sqlite` |
| `POSTGRES_*` | só com `postgres`: veja o [guia](docs/tecnologias/postgresql.md) |
| `POSTGRES_SSL` | `true` cifra a conexão; use com banco remoto |

| Comando | Faz |
|---|---|
| `npm run check` | tipos, lint, formatação e testes unitários |
| `npm run test` | testes unitários |
| `npm run test:e2e` | testes e2e, sempre em SQLite na memória |
| `npm run migration:run` | roda as migrations pendentes (necessário no PostgreSQL) |

## O que vem pronto

O que vale para todo o projeto fica em `src/core/`. O projeto usa ESM: imports relativos terminam em `.js`.

### Documentação da API

Swagger em `/docs` (JSON em `/docs-json`). Fica desligado com `NODE_ENV=production`, que o `start:prod` e a imagem Docker já definem. Se iniciar de outra forma, defina-a.

### Log por requisição

Registra método, caminho sem query string, status, `aborted`, duração e ID. Não registra corpo nem headers. `aborted: true` indica que a conexão fechou antes de a resposta ser enviada.

O ID vem do header `X-Request-Id` (até 128 letras, números, `.`, `_` ou `-`) ou é gerado, e volta no mesmo header.

### Erros

Respostas `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)):

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Dados inválidos",
  "errors": ["email must be an email"],
  "instance": "/users",
  "requestId": "3f1c…"
}
```

Erros 5xx respondem `"detail": "Erro interno"`; o motivo fica só no log.

### Validação

Declare um DTO com decorators do `class-validator`, num arquivo `*.dto.ts`: só assim os campos aparecem no Swagger. Campos não declarados são recusados com 400.

```ts
class CreateUserDto {
  @IsEmail()
  email!: string;
}
```

Dois cuidados: um parâmetro numérico inválido vira `NaN` (use `ParseIntPipe`), e um DTO dentro de outro só é validado com `@ValidateNested()` e `@Type()`.

## O que não vem pronto

Acrescente conforme o projeto, antes de expor a aplicação:

- autenticação e autorização;
- limite de requisições;
- CORS e headers de segurança.

## Banco de dados

SQLite por padrão, criado ao subir. Outras tecnologias: [`docs/tecnologias/`](docs/tecnologias/README.md).

`synchronize` fica sempre desligado: toda mudança de tabela é uma migration em `src/migrations/`, registrada em `src/migrations/index.ts`. No SQLite as pendentes rodam ao subir.

## Módulos e adapters

`src/modules/example/` é o modelo de módulo, com ports e adapters:

```
HTTP → ItemsController → ItemsService → ItemRepository (porta)
                                              ▲
                        TypeOrmItemRepository ┤  adapter padrão → SQLite
                           InMemoryRepository ┘  adapter de teste
```

| Pasta | Contém | Pode importar ORM? |
|---|---|---|
| `domain/` | entidade e porta (classe abstrata) | não |
| `application/` | regra de negócio, depende só da porta | não |
| `infrastructure/typeorm/` | modelo, mapeamento e adapter | sim |
| `http/` | controller e DTOs | não |

**Criar um módulo:** copie a pasta `example`, renomeie, crie a migration e coloque o módulo direto nos `imports` do `AppModule`. Não use o `ConditionalModule`: ele serve só para manter o exemplo fora de produção.

**Trocar de adapter:** escreva outra classe que cumpra a porta e mude uma linha do módulo:

```ts
{ provide: ItemRepository, useClass: TypeOrmItemRepository }
```

Outro ORM precisa de uma base própria (como `src/core/database/typeorm.repository.ts`), dos modelos e da troca do `DatabaseModule` e das migrations. O serviço e o controller não mudam. Rode o contrato de `test/support/repository-contract.ts` contra o adapter novo.

### Apagar o exemplo

O exemplo não tem autenticação, por isso não é carregado em produção.

1. Apague `src/modules/example/`, `src/migrations/1798679000000-create-items.ts`, `test/items.e2e-spec.ts` e `test/example-module.e2e-spec.ts`.
2. Em `src/app.module.ts`, tire o `ConditionalModule` e o `ExampleModule`.
3. Em `src/migrations/index.ts`, tire `CreateItems1798679000000`.
4. Em `.github/workflows/ci.yml`, no passo "Docker image", troque a espera em `/items` por `/` e tire as linhas que criam um item e conferem `ItemResponseDto`.

## Docker

```bash
docker compose up --build
```

Sobe a aplicação em `http://localhost:3000`, com SQLite num volume. A imagem roda com `NODE_ENV=production`: `/docs` e `/items` respondem 404. Use `npm run start:dev` para vê-los.
