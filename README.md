# nestjs-scarffold

Base para novos projetos NestJS 12 (ESM): log por requisição, erros padronizados, validação de entrada e Swagger.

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

A porta vem de `PORT` (padrão 3000). O arquivo `.env` ainda não é carregado.

## O que já vem pronto

Tudo fica em `src/core/`. O projeto usa ESM: imports relativos terminam em `.js`.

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
