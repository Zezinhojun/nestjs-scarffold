# Banco de dados com ports e adapters

## Intenção

Todo projeto novo nasce com persistência funcionando, sem servidor de banco, e pode trocar de banco ou de ORM sem mexer na regra de negócio. Também traz para a base em NestJS 12 o que ficou aberto na `develop` (TypeORM, PostgreSQL, Docker) e destrava o PR #6.

## Objetivos

- SQLite por padrão: `npm ci && npm run start:dev` funciona sem `.env`.
- PostgreSQL configurado e documentado, sem o `pg` instalado.
- TypeORM por padrão, atrás de uma porta genérica de repositório.
- Um módulo de exemplo que mostra o padrão e prova a troca de adapter.

## Fora do escopo

Adapter de Sequelize ou outro ORM, Redis, autenticação, transações entre repositórios, `pg` instalado ou testado, nada de domínio de negócio.

## Abordagens

- **A. Porta genérica `Repository<T>` + base TypeORM** (escolhida pelo autor): outro ORM = uma base nova e os modelos; consultas específicas viram métodos na porta do módulo.
- **B. Uma porta por módulo, sem base comum:** mais simples de ler, mas repete o CRUD e a troca reescreve cada adapter.

## Decisões do autor

- O banco não é obrigatório como servidor: SQLite é o padrão.
- `pg` não fica instalado. Usar PostgreSQL é `npm install pg` mais configuração.
- Porta genérica, TypeORM como adapter padrão.

## Decisões propostas (para o autor conferir)

### Porta

`Repository<T extends { id: string }>`: `save(entity)`, `findById(id)` (ou `null`), `findAll({ limit, offset })`, `delete(id)` (boolean). O `id` é um UUID gerado pela aplicação, igual em qualquer banco. A porta não importa nada de ORM. Cada módulo declara uma classe abstrata que a estende e serve de token de injeção.

### Organização

- `src/core/database/`: porta, base TypeORM, configuração e módulo de conexão.
- `src/modules/example/`: `domain/` (classe sem decorator de ORM), `application/` (serviço, depende só da porta), `infrastructure/typeorm/` (modelo, mapeamento, adapter), `http/` (controller e `*.dto.ts`).
- Rotas: criar, listar, buscar, substituir e apagar; ausente responde 404 em Problem Details.
- A escolha do adapter é uma linha no módulo.
- O serviço é testado com um adapter em memória; o adapter TypeORM é testado com SQLite `:memory:`.

### Configuração

`@nestjs/config` carrega o `.env` e a aplicação recusa subir com configuração inválida.

- `DB_TYPE`: `sqlite` (padrão) ou `postgres`.
- `DB_SQLITE_PATH`: padrão `data/app.sqlite`, fora do Git.
- Com `postgres`: `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, todos obrigatórios e sem valor padrão no código.

### Migrations

`synchronize` sempre desligado. A migration do exemplo usa a API de tabelas do TypeORM, para valer nos dois bancos. No SQLite as pendentes rodam ao subir; no PostgreSQL, por `npm run migration:run`.

### Docker

`Dockerfile` em dois estágios, `node:24-slim`, usuário sem privilégio, `.dockerignore`. O Compose sobe a aplicação com SQLite num volume; o PostgreSQL fica num profile opcional, documentado junto com o `npm install pg`. Sem Redis. O Docker não está instalado na máquina do autor: a CI passa a rodar `docker build`.

### O que sai da `develop`

Módulo `teste`, `@dataui/crud`, `@dataui/crud-typeorm`, Redis e as senhas padrão. A `develop` entra por merge na `chore/nest-12`, com os conflitos resolvidos a favor do NestJS 12.

### Dependências novas

`typeorm` 1.x, `@nestjs/typeorm` 12, `better-sqlite3`, `@nestjs/config`. O `better-sqlite3` compila ou baixa binário na instalação: conferir com `npm ci` limpo, na CI e na imagem.

## Fica a cargo de quem implementa

Nomes internos, forma do mapeamento, limites de paginação.

## Entrega e skills

- O autor pediu para praticar as skills instaladas: `writing-plans`, `executing-plans` com TDD, `ponytail-review` a cada mudança de código, `security-audit` sobre a mudança (banco, senhas, Docker) e `archify` para um diagrama das portas e adapters.
- Proposta: tudo entra no PR #6, começando pelo merge da `develop`; título e descrição do PR são reescritos.
- Proposta: `findAll` devolve só a lista, sem total.

## Catálogo de tecnologias (decidido em 2026-12-30)

O scaffold serve de base a qualquer projeto (API, monolito, microsserviços, WebSocket). O catálogo de tecnologias é aberto e cresce aos poucos.

- Só o SQLite tem código e testes no scaffold.
- As demais tecnologias ficam documentadas em `docs/tecnologias/`; o projeto que as escolher implementa e testa.
- Este ciclo entrega o guia do PostgreSQL. MongoDB, Redis, WebSocket e microsserviços vêm em ciclo próprio.
- Por último, o `CLAUDE.md` passa a mandar perguntar o tipo de projeto e as tecnologias antes de montar um projeto.
