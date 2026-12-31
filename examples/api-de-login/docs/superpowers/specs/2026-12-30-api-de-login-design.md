# API de login: desenho

## Intenção

API de cadastro e login com confirmação de e-mail e recuperação de senha. Serve para praticar as skills e testar o scaffold num caso que exige segurança, PostgreSQL e Redis.

## Objetivos

- Cadastro, login, renovação, logout e rota protegida.
- Confirmação de e-mail e recuperação de senha.
- Limite de tentativas.
- Sessão longa no dispositivo conhecido; código por e-mail em dispositivo novo.
- Ver e encerrar as próprias sessões.
- Logout e troca de senha invalidam o acesso na hora.

## Fora do escopo

Envio real de e-mail, login social, segundo fator, papéis e permissões, front-end, troca de e-mail, exclusão de conta e configuração atrás de proxy reverso.

## O que seria um fracasso

Senha, token ou hash em resposta ou em log de produção; descobrir pela resposta se um e-mail está cadastrado; token que continua valendo depois do logout.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **Próprio, com peças do Nest (escolhido)** | Segue ports e adapters e testa o scaffold | A segurança é nossa |
| Próprio, com Passport | Comum em exemplos | Camada a mais para um só tipo de login |
| Biblioteca pronta (better-auth) | Menos código, partes sensíveis resolvidas | Dita tabelas e rotas; quase não testa o scaffold |

## Desenho

### Etapa 1: cadastro, sessão e limite

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /auth/register` | `email`, `password` | 202, igual para e-mail novo ou já cadastrado |
| `POST /auth/login` | `email`, `password` | 200 `accessToken`, `refreshToken`, `expiresIn`; 401 genérico |
| `POST /auth/refresh` | `refreshToken` | 200 com par novo; 401 |
| `POST /auth/logout` | `Authorization: Bearer` | 204 |
| `GET /me` | `Authorization: Bearer` | 200 `id`, `email`; 401 |

### Etapa 2: e-mail

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /auth/confirm-email` | `token`, `password` | 204; 400 |
| `POST /auth/resend-confirmation` | `email` | 202 sempre |
| `POST /auth/forgot-password` | `email` | 202 sempre |
| `POST /auth/reset-password` | `token`, `password` | 204 e encerra todas as sessões; 400 |

Na etapa 2 o login exige e-mail confirmado: sem confirmar, responde 401 igual a senha errada e conta para o limite, para não revelar quais e-mails têm conta. O cadastro de um e-mail que já existe envia um aviso ao dono e não muda a senha.

**Confirmar exige a senha** escolhida no cadastro: quem cadastrar o e-mail de outra pessoa não consegue fazê-la ativar a conta. O dono usa "esqueci a senha", e o `reset-password` define a senha dele **e confirma o e-mail**.

### Etapa 3: dispositivos e sessões

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /auth/login` | `email`, `password`, `deviceToken?` | dispositivo conhecido: 200 como antes; novo: 401 com `challengeId` e código por e-mail |
| `POST /auth/verify-device` | `challengeId`, `code` | 200 com os tokens e um `deviceToken`; 400 |
| `GET /auth/sessions` | Bearer | 200: `id`, `createdAt`, `lastUsedAt`, `userAgent`, `ip`, `current` |
| `DELETE /auth/sessions/:id` | Bearer | 204 (só as próprias; outra, 404) e esquece o dispositivo dela |
| `DELETE /auth/sessions` | Bearer | 204: encerra todas, inclusive a atual, e esquece todos os dispositivos |

- **Código:** 6 dígitos, vale 10 minutos, uso único; 5 erros anulam o desafio. Pedidos de código seguem o limite por IP.
- **Dispositivo:** o `deviceToken` é aleatório, guardado só como hash, ligado a um usuário e válido por 90 dias sem uso. O cliente o guarda e envia no login. Ele não dispensa a senha.
- Trocar a senha encerra as sessões e esquece os dispositivos.

### Regras

- **E-mail:** guardado em minúsculas e sem espaços nas pontas; único no banco, inclusive em cadastros simultâneos.
- **Senha:** de 12 a 128 caracteres; argon2id do `node:crypto` (19456 KiB, 2 passadas, paralelismo 1), com sal por usuário e parâmetros guardados junto do hash.
- **Login com e-mail inexistente** calcula um hash mesmo assim, para o tempo de resposta não revelar o cadastro.
- **Sessão:** access token JWT de 15 minutos, com id do usuário e da sessão. Refresh token aleatório, guardado só como hash no Redis e trocado a cada renovação; a sessão expira após 30 dias sem renovar e, no máximo, 90 dias depois do login. Reusar um refresh token antigo encerra a sessão.
- **Rota protegida** confere o JWT e se a sessão ainda existe no Redis.
- **Limite:** 5 falhas de login por e-mail e IP em 15 minutos, depois 429. Cadastro, reenvio e recuperação: 5 pedidos por IP em 15 minutos.
- **Tokens de e-mail:** aleatórios, de uso único, guardados só como hash; confirmação vale 24 h, recuperação 30 min. Um pedido novo invalida o anterior.
- **Redis fora do ar:** login e rotas protegidas falham (503); nunca liberam.
- **E-mail em desenvolvimento:** o adapter escreve o token no log. Com `NODE_ENV=production` a aplicação não sobe com esse adapter; como não há envio real, depois da etapa 2 este projeto não roda em produção.

### Estrutura

Segue o scaffold: `domain/` e `application/` sem ORM nem Redis. Portas: repositório de usuários (com busca por e-mail), sessões, dispositivos, contador de tentativas, tokens de uso único e envio de e-mail. Cada porta do Redis tem um adapter Redis e um em memória, cobertos pelo mesmo teste de contrato.

- **PostgreSQL:** tabela `users`, criada por migration.
- **Dependências novas:** `pg`, `redis`, `@nestjs/jwt`.
- **Configuração:** `JWT_SECRET` (mínimo 32 caracteres) e `REDIS_URL`; sem eles a aplicação não sobe.
- **Docker Compose:** ganha o Redis.
- **Exemplo:** apagado conforme o README.

### Testes

Unitários com os adapters em memória. E2E e contratos contra PostgreSQL e Redis reais, pelo Docker Compose na máquina e por serviços na CI. A implementação segue em três etapas, cada uma funcionando sozinha. No fim de cada uma, `security-audit` da mudança.

## Decisões minhas (corrija se quiser)

- Os tamanhos, limites e prazos curtos acima (tokens, código, senha, tentativas). Os 30 e 90 dias da sessão você aprovou.
- Confirmar o e-mail não torna o dispositivo conhecido: o primeiro login pede o código.
- "Encerrar todas" inclui a sessão atual.
- O código de SQLite do `core` fica como está; este projeto usa `DB_TYPE=postgres`.
- Os e-mails trazem o token, não um link, porque não há front-end.

## Fica para quem implementa

Nomes de arquivos e classes, seguindo o scaffold.
