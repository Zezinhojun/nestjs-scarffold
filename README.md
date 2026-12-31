# nestjs-scarffold

Base para novos projetos NestJS 12 (ESM): log por requisição, erros padronizados, validação de entrada, Swagger e banco de dados com ports e adapters.

## Requisitos

Node 24.15 ou mais novo e npm.

## Comandos

```bash
npm ci
npm run start:dev   # desenvolvimento
npm run check       # tipos, lint, formatação e testes unitários
npm run test:e2e
npm run build && npm run start:prod
```

Funciona sem `.env`. Para mudar algo, copie `.env.example` para `.env`. A porta vem de `PORT` (padrão 3000).

## O que já vem pronto

O que vale para todo o projeto fica em `src/core/`. O projeto usa ESM: imports relativos terminam em `.js`.

### Documentação da API

Swagger em `http://localhost:3000/docs` (JSON em `/docs-json`). Fica desligado com `NODE_ENV=production`, que o `npm run start:prod` já define quando a variável não existe. Se iniciar de outra forma, defina-a.

### Log por requisição

Registra método, caminho sem query string, status, `aborted`, duração e ID. Não registra corpo nem headers.
`aborted: true` indica que a conexão fechou antes de a resposta ser enviada.

O ID vem do header `X-Request-Id` (até 128 letras, números, `.`, `_` ou `-`) ou é gerado, e volta no mesmo header.
Com `NODE_ENV=production`, o log sai em JSON.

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

### Banco de dados

SQLite por padrão, em `data/app.sqlite`, criado ao subir. Outras tecnologias: [`docs/tecnologias/`](docs/tecnologias/README.md).

| Variável | Valor |
|---|---|
| `DB_TYPE` | `sqlite` (padrão) ou `postgres` |
| `DB_SQLITE_PATH` | padrão `data/app.sqlite` |

`synchronize` fica sempre desligado: toda mudança de tabela é uma migration em `src/migrations/`, registrada em `src/migrations/index.ts`. No SQLite as pendentes rodam ao subir.

## Ports e adapters

`src/modules/example/` é o modelo de módulo. Ele não tem autenticação, por isso **não é carregado com `NODE_ENV=production`** (o padrão da imagem Docker e do `start:prod`):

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

**Criar um módulo:** copie a pasta `example`, renomeie, crie a migration e importe o módulo no `AppModule`.

**Trocar de adapter:** escreva outra classe que cumpra a porta e mude uma linha do módulo:

```ts
{ provide: ItemRepository, useClass: TypeOrmItemRepository }
```

Outro ORM precisa de uma base própria (como `src/core/database/typeorm.repository.ts`), dos modelos e da troca do `DatabaseModule` e das migrations. O serviço e o controller não mudam. Rode o contrato de `test/support/repository-contract.ts` contra o adapter novo.

Depois que o projeto tiver os seus módulos, apague `example`, o teste `test/items.e2e-spec.ts` e a migration de `items` e o passo da CI que chama `/items`.

### Docker

```bash
docker compose up --build
```

Sobe a aplicação com SQLite num volume.
