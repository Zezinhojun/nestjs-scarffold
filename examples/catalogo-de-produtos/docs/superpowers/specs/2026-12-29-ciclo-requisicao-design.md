# Ciclo de requisição: log, validação e erros

## Intenção

Todo projeto criado a partir do scaffold deve nascer com log de requisições, validação de entrada e erros em um formato único, com testes.

## Escopo

Dentro: log por requisição, `ValidationPipe` global, filtro global de erros.
Fora: autenticação/guard, carregamento de `.env`, Swagger, atualização de dependências.

## Abordagens consideradas

1. **Recursos do Nest (escolhida):** nenhuma dependência nova para log. O ID da requisição não aparece sozinho nos logs dos services.
2. **`nestjs-pino`:** ID propagado e mascaramento prontos, ao custo de várias dependências.

Uma biblioteca de Problem Details foi descartada: muita dependência para pouco código.

## Desenho

Um `CoreModule` em `src/core/`, importado pelo `AppModule`, registra tudo. Assim o e2e testa a mesma configuração da aplicação.

**Log (middleware, todas as rotas)**
- Usa o `X-Request-Id` recebido ou gera um UUID, e devolve no mesmo header.
- Ao terminar a resposta, registra método, caminho sem query string, status, duração e ID.
- Não registra corpo nem headers.
- Saída em JSON quando `NODE_ENV=production` (opção `json` do `ConsoleLogger`, definida no `main.ts`).

**Validação (`APP_PIPE`)**
- `whitelist`, `forbidNonWhitelisted` e `transform`.
- Dependências novas: `class-validator` e `class-transformer`, exigidas pelo `ValidationPipe`.

**Erros (`APP_FILTER`)**
- Resposta `application/problem+json` (RFC 9457): `type` (`about:blank`), `title`, `status`, `detail`, `instance` (caminho), `requestId`.
- Erros de validação trazem também `errors`, uma lista de mensagens.
- Erro inesperado vira 500 com mensagem genérica; a exceção e o stack vão só para o log.

## Testes

- Unitários para o middleware e o filtro.
- e2e para: corpo inválido (400 com `errors`), campo não declarado (400), rota inexistente (404), erro inesperado (500 sem detalhes internos) e header `X-Request-Id`.
- As rotas de apoio a esses testes existem só em `test/`.

## A critério de quem implementar

Nomes de arquivos e classes, e o texto das mensagens.
