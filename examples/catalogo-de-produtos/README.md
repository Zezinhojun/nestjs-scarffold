# catalogo-de-produtos

API de catálogo de produtos, em NestJS 12 (ESM) e MongoDB.

**Não há autenticação:** quem alcançar a aplicação altera o catálogo. O Docker Compose a publica só nesta máquina, mas `npm run start:dev` e `start:prod` são acessíveis pela rede local.

## Rodar

Precisa de Node 24.15 ou mais novo (`nvm use`), npm, Docker com Compose e um shell POSIX.

```bash
npm ci
cp .env.example .env
docker compose up -d --wait mongo
npm run start:dev                  # http://localhost:3000, Swagger em /docs
```

| Variável | Valor |
|---|---|
| `MONGODB_URI` | obrigatória; use TLS (`mongodb+srv://` ou `tls=true`) com banco remoto |
| `PORT` | padrão 3000 |
| `NODE_ENV` | `production` desliga o Swagger e liga o log em JSON |
| `MONGO_USER`, `MONGO_PASSWORD` | usuário do MongoDB do Compose (padrão `catalogo`; troque) |

A senha entra na URI: caracteres como `@` e `:` precisam de codificação (`%40`, `%3A`).

## Testar

```bash
docker compose --profile test up -d --wait mongo-test
npm run check       # tipos, lint, formatação e testes unitários
npm run test:e2e    # sempre no MongoDB de teste (porta 27018), nunca no do .env
```

## Rotas

| Rota | Corpo ou consulta |
|---|---|
| `POST /products` | `name`, `price` (centavos), `category`, `description?`, `attributes?` |
| `GET /products` | `category?`, `limit?` (padrão 20, máximo 100), `offset?` |
| `GET /products/:id` | |
| `PUT /products/:id` | os campos do `POST`; o que faltar é removido |
| `DELETE /products/:id` | |

`attributes` é um objeto de um nível, com até 50 chaves (letras, números e `_`) e valores texto, número ou booleano.

## O que vale para toda rota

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

## Módulos e adapters

```
HTTP → ProductsController → ProductsService → ProductRepository (porta)
                                                    ▲
                           MongooseProductRepository ┤  adapter → MongoDB
                                  InMemoryRepository ┘  adapter de teste
```

`domain/` e `application/` não importam Mongoose. Um adapter novo precisa passar no contrato de `test/support/repository-contract.ts`.

## Docker

```bash
docker compose up --build
```

Sobe a aplicação em `http://127.0.0.1:3000`, com `NODE_ENV=production` (sem `/docs`). Os dados ficam num volume.
