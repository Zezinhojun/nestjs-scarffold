# API de login, etapa 3 (dispositivos e sessões): plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Execução nativa, revisor no final.

**Goal:** código por e-mail em dispositivo novo, e ver e encerrar as próprias sessões.

**Architecture:** portas novas `DeviceStore` e `ChallengeStore` no Redis; `SessionStore` ganha dados da sessão e listagem. `SessionService` separa o que é sessão do `AuthService`.

**Spec:** `docs/superpowers/specs/2026-12-30-api-de-login-design.md` (Etapa 3 e Regras).

## Global Constraints

- Branch `feat/etapa-3`, a partir de `feat/etapa-2`. Commits sem coautoria. Sem merge nem push. Sem dependência nova.
- Código: 6 dígitos, 10 minutos, uso único; 5 erros anulam o desafio. Criar desafio: 5 por IP e 5 por usuário em 15 minutos.
- `deviceToken`: aleatório, só o hash guardado, por usuário, 90 dias sem uso. Não dispensa a senha.
- `lastUsedAt` muda no login e na renovação.
- `DELETE /auth/sessions/:id` só as próprias (outra, 404) e esquece o dispositivo; `DELETE /auth/sessions` encerra todas e esquece todos.
- Trocar a senha encerra as sessões e esquece os dispositivos.

## Review Focus

- O mesmo código certo enviado duas vezes ao mesmo tempo: uma sessão só.
- Muitos códigos errados em paralelo: no máximo 5 são conferidos.
- Reset entre o desafio e a verificação: o desafio não vale.
- `deviceToken` de outro usuário: pede código.
- Id de sessão de outro usuário no `DELETE`: 404 e nada apagado.

---

### Task 1: portas e adapters

**Produces:**
- `Session { id; userId; createdAt: number; lastUsedAt: number; userAgent: string; ip: string; deviceHash: string }`
- `SessionStore.listByUser(userId): Promise<Session[]>` (só as vivas; limpa ids mortos do índice); `rotate` atualiza `lastUsedAt`
- `DeviceStore { remember(userId, hash, ttl); touch(userId, hash, ttl): Promise<boolean>; forget(userId, hash); forgetAll(userId) }`
- `Challenge { userId: string; passwordHash: string }`; `ChallengeStore { create(id, challenge, codeHash, ttl); answer(id, codeHash): Promise<Challenge | null> }` (atômico: certo consome; 5º erro apaga)

- [ ] Testes de contrato (falham primeiro), memória e Redis: listagem só do usuário e sem as apagadas; `rotate` muda `lastUsedAt`; dispositivo conhecido só para o dono, esquecido por `forget`/`forgetAll`, expira; desafio certo uma vez (também em paralelo), 4 erros ainda aceitam, 5 não, expira.
- [ ] Implementar. Commit `feat: dispositivos, desafios e dados da sessão`.

### Task 2: login com dispositivo e rotas de sessão

**Produces:** `login(email, password, ip, userAgent, deviceToken?): Promise<Tokens | { challengeId: string }>` (202 no segundo caso); `verifyDevice(challengeId, code, ip, userAgent): Promise<Tokens & { deviceToken: string }>` (400); `SessionService.{start, refresh, logout, authenticate, list, revoke, revokeAll}`; `Mail` ganha `{ to; kind: 'device-code'; code: string }`.

- [ ] Testes (falham primeiro): novo dispositivo 202 e código por e-mail; verificar 200 com `deviceToken`; com ele o próximo login é 200; senha errada com `deviceToken` 401; token de outro usuário 202; código reusado 400; 5 erros anulam; sexto desafio 429; reset entre desafio e verificação 400; após reset o dispositivo é pedido de novo; listagem com `current`, sem campo de hash; revogar outra 204 e o token dela 401 e o dispositivo esquecido; sessão alheia 404 e intacta; revogar todas 204, inclusive a atual.
- [ ] Implementar. Depois de criar a sessão, reler o usuário: hash mudou, encerrar tudo.
- [ ] Commit `feat: código em dispositivo novo e gestão de sessões`.

### Task 3: CI e documentos

- [ ] CI lê o código do log e chama `verify-device`. README e CLAUDE.md.
- [ ] `npm run check && npm run test:e2e && npm run build`; fluxo completo no Docker.
- [ ] Commit `docs: etapa 3 no readme e na ci`.
