# nestjs-scarffold

Base para novos projetos NestJS 11: log por requisição, erros padronizados e validação de entrada.

## Requisitos

Node 22 e npm.

## Comandos

```bash
npm ci
npm run start:dev   # desenvolvimento
npm run check       # lint, formatação e testes unitários
npm run test:e2e
npm run build && npm run start:prod
```

A porta vem de `PORT` (padrão 3000). O arquivo `.env` ainda não é carregado.

## O que já vem pronto

Tudo fica no `CoreModule` (`src/core/`).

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

Declare um DTO com decorators do `class-validator`. Campos não declarados são recusados com 400.

```ts
class CreateUserDto {
  @IsEmail()
  email!: string;
}
```
