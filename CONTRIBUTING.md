# Como contribuir

## O que entra no scaffold

A base (tudo fora de `examples/`) serve a qualquer projeto NestJS:

- nada específico de um domínio de negócio;
- dependência nova só com justificativa;
- outra tecnologia (banco, cache, mensageria) entra documentada em `docs/tecnologias/`, sem ser obrigatória;
- persistência atrás de uma porta: `domain/` e `application/` não importam ORM;
- toda funcionalidade tem teste, e o README acompanha.

## Preparar

Node 24.15 ou mais novo (`nvm use`), npm e um shell POSIX.

```bash
git clone git@github.com:Zezinhojun/nestjs-scarffold.git
cd nestjs-scarffold
npm ci
```

## Fluxo

1. Crie a branch a partir da `develop`: `feat/…`, `fix/…`, `docs/…` ou `chore/…`.
2. Escreva o teste, veja-o falhar e então implemente.
3. Antes de enviar:

   ```bash
   npm run check
   npm run test:e2e
   npm run build
   ```

4. Abra o pull request para a `develop`. A `main` só recebe a `develop`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/pt-br/), conferidos no hook `commit-msg`. Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`, `build`. O hook `pre-commit` roda lint e formatação.

## Projetos de exemplo

Cada pasta de `examples/` é um projeto independente. Rode os comandos dele numa cópia fora do repositório.

Para adicionar um, traga-o com o histórico, a partir de um repositório local sem alterações pendentes:

```bash
git subtree add --prefix=examples/<nome> <caminho-do-repositorio> <branch> -m "chore: adiciona o exemplo <nome>"
```

Depois acrescente a linha dele na tabela do README. No pull request, use "Create a merge commit": squash ou rebase perdem o histórico do projeto.

Antes de enviar, confira que não há `.env`, chave, token ou dado pessoal no histórico que vai junto: este repositório é público.

## Segurança

Nunca grave segredo no repositório. Achou uma falha na base? Não abra issue pública com o passo a passo: fale direto com o autor pelo GitHub.
