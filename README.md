# chat

Chat em tempo real por salas, só de API, em NestJS 12. Só entra quem tem login na `api-de-login`. Várias instâncias repassam as mensagens entre si pelo Redis; o histórico fica no PostgreSQL.

## Rodar

Precisa de Node 24.15 ou mais novo (`nvm use`), Docker e a `api-de-login` no ar em `http://127.0.0.1:3000`.

```bash
npm ci
cp .env.example .env
docker compose up -d --wait postgres redis
npm run migration:run
npm run build
PORT=3001 npm run start:prod
PORT=3002 npm run start:prod   # em outro terminal: a segunda instância
```

A aplicação roda na máquina, não no compose: a API de login só atende em `127.0.0.1`.

| Variável | Valor |
|---|---|
| `AUTH_URL` | endereço da API de login, obrigatória |
| `REDIS_URL` | obrigatória |
| `DB_TYPE` | tem de ser `postgres` |
| `POSTGRES_*` | veja o `.env.example` |
| `PORT` | padrão 3000; aqui, 3001 |

A aplicação não sobe sem essas variáveis. Se o Redis estiver fora, ela sobe, mas recusa conexões (1013) até ele voltar.

## Protocolo

Um WebSocket em `/ws`. Cada quadro é `{"event": "...", "data": {...}}`.

```js
const socket = new WebSocket('ws://127.0.0.1:3001/ws');
const send = (event, data) => socket.send(JSON.stringify({ event, data }));
socket.onmessage = ({ data }) => console.log(data);
socket.onopen = () => {
  send('auth', { token }); // o accessToken da API de login
  send('nickname', { nickname: 'ana' }); // só na primeira vez
  send('join', { room: 'geral' });
  send('message', { room: 'geral', text: 'oi' });
};
```

| Você manda | `data` | Recebe |
|---|---|---|
| `auth` | `{token}` | `ready {nickname \| null}` |
| `nickname` | `{nickname}` | `ready {nickname}` |
| `join` | `{room}` | `history {room, messages}` (as últimas 50) |
| `leave` | `{room}` | `left {room}` |
| `message` | `{room, text}` | `message {id, room, nickname, text, sentAt}`, para a sala toda |

Regras:

- `auth` é o primeiro quadro, em até 5 s. O token nunca vai na URL.
- O token vale 15 minutos: mande `auth` de novo com o token novo antes disso. A cada minuto o servidor o confere na API de login.
- Apelido: 3 a 20 entre `a-z`, `0-9` e `_`; único e fixo.
- Sala: 1 a 30 entre `a-z`, `0-9`, `_` e `-`; passa a existir quando alguém entra, e é aberta a todos. Até 10 por conexão.
- Mensagem: 1 a 1000 caracteres.
- Limites: 10 mensagens a cada 10 s por usuário; 30 quadros a cada 10 s por conexão; quadro de 8 KiB; 5 conexões por usuário em cada instância.

Erros chegam como `error {code, detail}`: `invalid`, `nickname_required`, `nickname_taken`, `nickname_fixed`, `not_in_room`, `too_many_rooms`, `rate_limited`, `unavailable`. A conexão continua.

| Fechamento | Motivo |
|---|---|
| 1001 | a instância está encerrando |
| 1008 | quadros demais |
| 1009 | quadro grande demais |
| 1013 | Redis, banco ou API de login indisponível; tente de novo |
| 4401 | sem autenticação válida, ou sessão encerrada |
| 4429 | conexões demais deste usuário |

Ao reconectar, use o `history` para recuperar o que perdeu e o `id` para descartar repetidas. Se `message` responder `unavailable`, a mensagem pode ter sido gravada: reenviar pode duplicar.

## Testar

```bash
npm run check                                                  # tipos, lint, formatação e unitários
docker compose --profile test up -d --wait postgres-test redis-test
npm run test:e2e                                               # duas instâncias, PostgreSQL e Redis de verdade
```

## Organização

`src/modules/chat/`: `domain/` (portas), `application/` (`ChatService`, as regras e o protocolo, sem saber de WebSocket, ORM ou Redis), `infrastructure/` (PostgreSQL, Redis, API de login) e `ws/` (o gateway).

O que vem do scaffold (log, erros, Swagger em `/docs`) continua em `src/core/`.

## Exemplo do scaffold

`src/modules/example/` ainda está aqui. Ele não tem autenticação e não é carregado com `NODE_ENV=production`. Para apagar:

1. Apague `src/modules/example/`, `src/migrations/1798679000000-create-items.ts`, `test/items.e2e-spec.ts` e `test/example-module.e2e-spec.ts`.
2. Em `src/app.module.ts`, tire o `ConditionalModule` e o `ExampleModule`.
3. Em `src/migrations/index.ts`, tire `CreateItems1798679000000`.
