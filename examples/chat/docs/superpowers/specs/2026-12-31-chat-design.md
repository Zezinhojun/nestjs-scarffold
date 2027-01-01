# Chat: desenho

## Intenção

Chat em tempo real por salas, só a API. Serve para praticar as skills e testar o scaffold com WebSocket e com Redis entre mais de uma instância. Só conversa quem tem login na API de login (`api-de-login`).

## Objetivos

- Entrar em salas e trocar mensagens em tempo real.
- Quem está numa instância recebe o que foi enviado por outra.
- Quem entra numa sala recebe as últimas 50 mensagens.
- Sessão encerrada na API de login derruba o chat em até 1 minuto.

## Fora do escopo

Tela, mensagem privada, lista de quem está online, editar ou apagar mensagem, administrar salas, arquivos, trocar de apelido e mudanças na API de login.

## O que seria um fracasso

Mensagem enviada ou recebida sem login válido; token em URL ou em log; mensagem de uma instância que não chega à outra; alguém falando com o apelido de outro.

## Caminhos considerados

| Caminho para conferir o token | A favor | Contra |
|---|---|---|
| **Perguntar à API de login, `GET /me` (escolhido)** | Logout vale em até 1 minuto; sem segredo compartilhado; API de login não muda | Com ela fora do ar, ninguém fica no chat |
| Conferir só a assinatura do JWT | Não depende da API no ar | Logout só vale quando o token vence; segredo em dois projetos |
| Ler o Redis da API de login | Logout na hora | Depende de como ela guarda os dados |

## Desenho

### Conexão

Um WebSocket em `/ws`. Cada mensagem é `{"event": "...", "data": {...}}`.

| Do cliente | Dados | Efeito |
|---|---|---|
| `auth` | `token` | Autentica; repetido, renova o token (tem de ser o mesmo usuário) |
| `nickname` | `nickname` | Escolhe o apelido, só na primeira vez |
| `join` | `room` | Entra e recebe o histórico |
| `leave` | `room` | Sai |
| `message` | `room`, `text` | Envia para a sala |

| Do servidor | Dados |
|---|---|
| `ready` | `nickname` (ou `null`, se ainda falta escolher) |
| `history` | `room`, `messages` |
| `message` | `id`, `room`, `nickname`, `text`, `sentAt` |
| `left` | `room` |
| `error` | `code`, `detail` |

- O token vai só no evento `auth`, nunca na URL. Sem `auth` válido em 5 segundos, a conexão é fechada.
- Antes de autenticar, qualquer outro evento fecha a conexão. Sem apelido, só `auth` e `nickname`.

### Login

- Na conexão e a cada 60 segundos, o chat chama `GET /me` com o último token recebido.
- 401: fecha com o código 4401. O token vence em 15 minutos; o cliente manda o novo por `auth` antes disso.
- API de login fora do ar ou lenta (mais de 3 s): fecha com 1013 ("tente mais tarde"). Nunca mantém a conexão sem conferir.

### Salas e mensagens

- **Apelido:** 3 a 20 caracteres, letras minúsculas, números e `_`; único; não muda.
- **Sala:** 1 a 30 caracteres, mesma regra de letras, mais `-`. Passa a existir quando alguém entra; todo usuário logado pode entrar em qualquer uma. Uma conexão fica em até 10 salas.
- **Mensagem:** 1 a 1000 caracteres depois de aparar os espaços. Só envia quem está na sala.
- A mensagem é gravada no PostgreSQL e depois repassada pelo Redis; toda instância, inclusive a de origem, entrega aos seus conectados. Quem caiu recupera pelo histórico ao voltar.
- Redis ou PostgreSQL fora: o envio responde `error`.
- Se a gravação der certo e o repasse falhar, o envio responde `error`, mas a mensagem fica no histórico; reenviar duplica.
- Instância que perde a assinatura no Redis fecha todas as suas conexões com 1013, e não aceita novas até voltar. Os clientes reconectam e recebem o histórico.

### Limites

- 10 mensagens a cada 10 segundos por usuário, somando todas as instâncias.
- Quadro de no máximo 8 KiB.
- 5 conexões por usuário em cada instância.

### Estrutura

Segue o scaffold: `domain/` e `application/` sem WebSocket, ORM nem Redis. Portas: identidade (token para id do usuário), apelidos, mensagens, repasse entre instâncias e contador de envios. As portas de repasse e contador têm adapter Redis e em memória, com o mesmo teste de contrato.

- **WebSocket:** gateway do Nest com o adapter `ws`.
- **Dependências novas:** `@nestjs/websockets`, `@nestjs/platform-ws`, `ws`, `pg`, `redis`.
- **Configuração:** `AUTH_URL` (endereço da API de login) e `REDIS_URL`; sem eles a aplicação não sobe. `DB_TYPE=postgres`.
- **Rodar:** o Compose sobe só PostgreSQL e Redis, em portas diferentes das do projeto de login (5434 e 6381; teste 5435 e 6382). A aplicação roda na máquina, uma por porta (3001, 3002), porque a API de login só escuta em `127.0.0.1`.
- **Exemplo:** apagado conforme o README.

### Testes

E2E com duas instâncias da aplicação no mesmo teste, PostgreSQL e Redis reais, e uma API de login falsa que responde `/me`. No fim, uma conferência manual contra a API de login de verdade. Depois, `security-audit` e `ponytail-review`.

## Decisões minhas (corrija se quiser)

- Todos os limites e tamanhos acima.
- Salas públicas, criadas ao entrar.
- O apelido fica guardado no chat, ligado ao id do usuário.
- O `Dockerfile` continua, mas a aplicação não entra no Compose.
- Falha do Redis: fechar as conexões em vez de perder mensagens em silêncio, e aceitar a duplicata no reenvio.

## Fica para quem implementa

Nomes de arquivos e classes, códigos de `error`, seguindo o scaffold.
