# Atualização para NestJS 12 (ESM)

## Intenção

O scaffold deve nascer com as versões mais novas e o padrão atual da equipe do Nest, sem vulnerabilidades conhecidas em produção.

## Referência

Modelo `ts-esm` do `@nestjs/schematics` (padrão do `nest new`): ESM, Vitest, oxlint, TypeScript 6, tipos do Node 24, Prettier.

## Escopo

Dentro: dependências, ESM, Vitest, oxlint, Node 24, CI, `CLAUDE.md` e README.
Fora: funcionalidades novas, `.env`, armadilhas da validação, `@nestjs/mau` e `@nestjs/observe` (serviços de fornecedor).

## Abordagens consideradas

1. **NestJS 12 mantendo CommonJS e Jest:** menos trabalho, mas fora do padrão de projetos novos.
2. **ESM e Vitest (escolhida):** segue o padrão do `nest new`; muda imports, testes e build.

## Desenho: um commit por passo, todos com testes passando

1. `CLAUDE.md` e `docs/` pendentes.
2. Atualizações dentro das versões atuais.
3. Node 24 em `engines`, `.nvmrc` e CI.
4. NestJS 12, CLI, schematics, Swagger e TypeScript 6, ainda em CommonJS e Jest.
5. ESM: `"type": "module"`, `module: nodenext`, imports relativos com `.js`.
6. Vitest no lugar de Jest e ts-jest.
7. oxlint no lugar do ESLint.
8. Demais ferramentas (commitlint, lint-staged e afins) e remoção do que não é usado.
9. CI rodando `check` e `test:e2e`, sem corrigir arquivos; `CLAUDE.md` e README revisados.

Se o passo 4 ou 5 não passar isolado (Jest com pacotes ESM), juntar 5 e 6 num commit.

## Swagger (decidido em 2026-12-30)

É o padrão de documentação da API no scaffold. Disponível em `/docs`, desligado quando `NODE_ENV=production`. O `CLAUDE.md` registra isso.

## Restrições

- O comportamento de log, erros e validação não muda; os testes atuais são a prova. Só a sintaxe deles muda.
- Manter as regras atuais de lint: `any` e operações inseguras são erro fora dos testes.
- Manter Husky, commitlint e Conventional Commits.
- Sem `npm audit fix --force`.
- TypeScript 7 fica fora.

## Riscos

- O oxlint pode não ter todas as regras atuais, em especial a ordenação de imports. O que se perder deve ser listado antes do commit 7.
- O NestJS 12 ativa parâmetros estruturados no `ConsoleLogger`; conferir o formato do log rodando a aplicação.
- O guia oficial de migração estava indisponível em 2026-12-30; relê-lo antes do passo 4.

## A critério de quem implementar

Ordem interna de cada passo e ajustes de configuração.
