# API de login, etapa 2 (e-mail): plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Execução nativa, revisor no final.

**Goal:** confirmação de e-mail, reenvio, recuperação de senha e login só com e-mail confirmado.

**Architecture:** duas portas novas em `domain/` (tokens de uso único, envio de e-mail). `SessionStore` e `UserRepository` ganham operações. Tokens no Redis; e-mail no log, só fora de produção.

**Tech Stack:** o mesmo da etapa 1, sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-30-api-de-login-design.md` (Etapa 2 e Regras).

## Global Constraints

- Branch `feat/etapa-2`, a partir de `feat/etapa-1`. Commits Conventional, sem coautoria. Sem merge nem push.
- `domain/` e `application/` não importam ORM nem Redis. Cada porta do Redis tem adapter em memória com o mesmo contrato.
- Tokens: 32 bytes aleatórios em base64url, guardados só como SHA-256, uso único; confirmação 24 h, recuperação 30 min; pedido novo invalida o anterior.
- `resend-confirmation` e `forgot-password`: 202 sempre; 5 pedidos por IP em 15 minutos.
- Senha de 12 a 128. Token, senha e hash nunca em resposta.
- Com `NODE_ENV=production` a aplicação não sobe com o adapter de e-mail de desenvolvimento.

## Review Focus

- Login com a senha antiga ao mesmo tempo que o `reset-password`: não sobra sessão viva.
- O mesmo token usado duas vezes ao mesmo tempo: uma só vale.
- Token de confirmação usado no `reset-password`, e o contrário: 400.
- Confirmar e redefinir ao mesmo tempo: a senha antiga não volta.
- Token de confirmação certo com senha errada, muitas vezes: o token deixa de aceitar.

---

### Task 1: portas e adapters

**Files:** Create `domain/token.store.ts`, `domain/mailer.ts`, `infrastructure/redis/redis-token.store.ts`, `infrastructure/dev.mailer.ts`, `test/support/in-memory-token.store.ts`, `test/support/in-memory.mailer.ts`, `src/migrations/1798800000000-add-email-confirmed.ts`. Modify `domain/{user.ts,user.repository.ts,session.store.ts}`, adapters de usuário e sessão, contratos.

**Produces:**
- `type TokenPurpose = 'confirm' | 'reset'`
- `TokenStore { issue(purpose, userId, hash, ttlSeconds): Promise<void>; find(purpose, hash): Promise<string | null>; consume(purpose, hash): Promise<string | null> }` (`consume` atômico; `issue` apaga o anterior do mesmo usuário e propósito)
- `type Mail = { to: string; kind: 'confirm' | 'reset'; token: string } | { to: string; kind: 'already-registered' }`; `Mailer { send(mail: Mail): Promise<void> }`
- `User.emailConfirmed: boolean`; `UserRepository.confirmEmail(id): Promise<void>`; `UserRepository.setPassword(id, passwordHash): Promise<void>` (grava o hash e confirma; atualizações parciais, sem `save`)
- `SessionStore.deleteByUser(userId): Promise<void>`

- [ ] Testes de contrato (falham primeiro): `issue` novo invalida o anterior; propósito diferente não encontra; dois `consume` simultâneos, um só; expira; `confirmEmail` e `setPassword` mudam só o que dizem; `deleteByUser` apaga as sessões do usuário e não as de outro.
- [ ] Implementar; `npm run check && npm run test:e2e`.
- [ ] Commit `feat: tokens de uso único, e-mail e campos de confirmação`.

### Task 2: cadastro, confirmação, reenvio e login

**Files:** Modify `application/auth.service.ts`, `http/{auth.controller,auth.dto}.ts`, `auth.module.ts`, e2e e testes de serviço.

**Produces:** `confirmEmail(token, password): Promise<void>` (400), `resendConfirmation(email, ip): Promise<void>`; `login` responde 403 com senha certa e e-mail não confirmado.

- [ ] Testes (falham primeiro): cadastro novo envia `confirm`; repetido envia `already-registered` e não muda a senha; login antes de confirmar 403, com senha errada 401; confirmar com token e senha certos 204 e o login passa; token reusado 400; senha errada 400 sem gastar o token, e na sexta o token é recusado mesmo com a senha certa; reenvio invalida o token anterior; reenvio de e-mail inexistente ou já confirmado 202 sem e-mail; sexto reenvio do IP 429.
- [ ] Implementar; adaptar os testes da etapa 1 (confirmar antes do login).
- [ ] Commit `feat: confirmação de e-mail`.

### Task 3: recuperação de senha

**Produces:** `forgotPassword(email, ip): Promise<void>`, `resetPassword(token, password): Promise<void>` (400). O login relê o usuário depois de criar a sessão: se o hash mudou, apaga a sessão e responde 401.

- [ ] Testes (falham primeiro): e-mail existente recebe `reset`, inexistente 202 sem e-mail; redefinir 204, senha antiga 401, nova 200; sessões antigas 401; e-mail não confirmado fica confirmado; token de confirmação no reset 400; dois resets simultâneos com o mesmo token, um 204; reset entre a conferência da senha e a criação da sessão não deixa sessão viva.
- [ ] Implementar: conferir o token antes de calcular o hash, consumir, `setPassword`, depois `deleteByUser`.
- [ ] Commit `feat: recuperação de senha`.

### Task 4: produção, Docker, CI e documentos

- [ ] Teste (falha primeiro): `DevMailer` lança no construtor com `NODE_ENV=production`.
- [ ] `docker-compose.yml`: o serviço `app` fixa `NODE_ENV: development` (não interpolar do `.env`). CI: ler o token do log do app e confirmar antes do login. README e CLAUDE.md.
- [ ] `npm run check && npm run test:e2e && npm run build`; conferir os comandos do README no Docker.
- [ ] Commit `docs: etapa 2 no readme, compose e ci`.
