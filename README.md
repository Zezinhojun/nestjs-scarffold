# api-de-login

API de cadastro e login, em NestJS 12 (ESM), PostgreSQL e Redis.

## Rodar

Precisa de Node 24.15 ou mais novo (`nvm use`), npm, Docker com Compose e um shell POSIX.

```bash
npm ci
cp .env.example .env
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" .env
docker compose up -d --wait postgres redis
npm run migration:run
npm run start:dev                  # http://localhost:3000, Swagger em /docs
```

| Variável | Valor |
|---|---|
| `JWT_SECRET` | obrigatória, 32 caracteres ou mais |
| `REDIS_URL` | obrigatória; `rediss://` para TLS |
| `DB_TYPE` | obrigatória: `postgres` |
| `POSTGRES_*` | veja o `.env.example`; `POSTGRES_SSL=true` com banco remoto |
| `PORT` | padrão 3000 |
| `NODE_ENV` | `development`; com `production` a aplicação não sobe (veja E-mail) |

## Testar

```bash
docker compose --profile test up -d --wait postgres-test redis-test
npm run check       # tipos, lint, formatação e testes unitários
npm run test:e2e    # sempre nos serviços de teste (portas 5433 e 6380)
```

Os testes apagam os dados dos serviços de teste.

## Rotas

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /auth/register` | `email`, `password` (12 a 128) | 202, também para e-mail já cadastrado |
| `POST /auth/confirm-email` | `token`, `password` do cadastro | 204 |
| `POST /auth/resend-confirmation` | `email` | 202 sempre |
| `POST /auth/forgot-password` | `email` | 202 sempre |
| `POST /auth/reset-password` | `token`, `password` | 204; encerra as sessões e confirma o e-mail |
| `POST /auth/login` | `email`, `password`, `deviceToken?` | dispositivo conhecido: `accessToken`, `refreshToken`, `expiresIn`; novo: 401 com `challengeId` e código por e-mail; 401 genérico também sem e-mail confirmado |
| `POST /auth/verify-device` | `challengeId`, `code` | tokens e um `deviceToken`; 400 |
| `GET /auth/sessions` | `Authorization: Bearer` | `id`, `createdAt`, `lastUsedAt`, `userAgent`, `ip`, `current` |
| `DELETE /auth/sessions/:id` | `Authorization: Bearer` | 204; só as próprias, e esquece o dispositivo |
| `DELETE /auth/sessions` | `Authorization: Bearer` | 204; encerra todas e esquece os dispositivos |
| `POST /auth/refresh` | `refreshToken` | par novo; o antigo deixa de valer |
| `POST /auth/logout` | `Authorization: Bearer` | 204 |
| `GET /me` | `Authorization: Bearer` | `id`, `email` |

- O access token vale 15 minutos. A sessão expira após 30 dias sem renovar e, no máximo, 90 dias depois do login.
- Reusar um refresh token antigo encerra a sessão: o cliente não pode renovar duas vezes em paralelo.
- Cinco falhas de login por e-mail e IP, ou cinco cadastros por IP, em 15 minutos: 429. Atrás de um proxy, todos teriam o mesmo IP; isso não está configurado.
- Sem o Redis, login e rotas protegidas respondem 503.

## Dispositivos

Guarde o `deviceToken` e envie-o no login: ele evita o código, não a senha, e vale 90 dias sem uso. O código tem 6 dígitos, vale 10 minutos e é anulado no quinto erro; cada usuário e cada IP podem pedir 5 em 15 minutos. Redefinir a senha encerra as sessões e esquece os dispositivos.

## E-mail

Não há envio real. Cada e-mail vira uma linha no log, com o token: `{"to":"…","kind":"confirm","token":"…"}`. O token de confirmação vale 24 horas e o de recuperação, 30 minutos; cada um serve uma vez, e um pedido novo invalida o anterior. Reenvio e recuperação: 5 pedidos por IP em 15 minutos.

Por isso a aplicação **não sobe com `NODE_ENV=production`**.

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

`src/modules/auth/`: `domain/` (entidade e portas), `application/` (regras), `infrastructure/` (TypeORM e Redis) e `http/`. Cada porta tem um adapter em memória em `test/support/`, coberto pelo mesmo contrato do adapter real.

Mudança de tabela é uma migration em `src/migrations/`, registrada em `index.ts`. No PostgreSQL ela não roda sozinha.

## Docker

```bash
docker compose up -d --wait postgres redis
docker compose run --rm --build app node node_modules/typeorm/cli.js -d dist/core/database/data-source.js migration:run
docker compose up -d app
```

Precisa do `JWT_SECRET` no `.env`. A aplicação sobe em `http://127.0.0.1:3000`, em modo de desenvolvimento.
