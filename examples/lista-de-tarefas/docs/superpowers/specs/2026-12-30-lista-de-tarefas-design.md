# Lista de tarefas: desenho

## Intenção

API de tarefas com prazo, status e filtro por status. Serve para praticar as skills e testar se o scaffold aguenta um projeto real; o que atrapalhar volta como correção no scaffold.

## Objetivos

- Criar, listar, buscar, substituir e apagar tarefas em `/tasks`.
- Filtrar a lista por status: `GET /tasks?status=pendente`.
- SQLite, seguindo os padrões do scaffold (porta e adapter, DTOs, Problem Details, Swagger).

## Fora do escopo

Autenticação, várias listas, filtro por prazo, escolha da ordem (a lista continua ordenada por `id`) e limite de requisições.

**Atenção:** sem autenticação, `/tasks` fica aberto também em produção. Não exponha este projeto.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| `findByStatus` só na porta de tarefas | Não mexe no `core` | Cada módulo escreve o seu filtro |
| `where` na porta genérica (**escolhido**) | Todo módulo ganha o filtro; pode voltar para o scaffold | Muda o `core` e os dois adapters; só igualdade |

Filtrar no serviço depois de paginar foi descartado: devolveria páginas incompletas.

## Desenho

**Tarefa:** `id`, `title` (obrigatório, até 255), `status` (`pendente`, `em_andamento`, `concluida`), `dueDate: string | null` (`AAAA-MM-DD`).

**Rotas**

| Rota | Corpo ou consulta | Resposta |
|---|---|---|
| `POST /tasks` | `title`, `dueDate?` | 201; nasce `pendente` |
| `GET /tasks` | `status?`, `limit?`, `offset?` | 200 |
| `GET /tasks/:id` | | 200 ou 404 |
| `PUT /tasks/:id` | `title`, `status`, `dueDate?` | 200 ou 404; sem `dueDate` ou com `null`, o prazo é removido |
| `DELETE /tasks/:id` | | 204 ou 404 |

Entrada recusada com 400: status fora da lista, data em outro formato ou inexistente (`2027-02-30`), campo não declarado (inclusive `status` no `POST`).

**Porta:** `findAll` aceita `where` opcional com campos da entidade, combinados por igualdade. Valores `null` e `undefined` não entram no tipo do filtro; sem `where` ou com `{}`, lista tudo. O filtro vale antes da paginação. O contrato em `test/support/repository-contract.ts` cobre os dois adapters.

**Banco:** tabela `tasks`, criada por migration; `dueDate` é texto, igual no SQLite e no PostgreSQL.

**Exemplo:** apagado conforme o README, inclusive o ajuste do passo "Docker image" da CI, que passa a criar uma tarefa.

## Decisões minhas (corrija se quiser)

- Nomes no código e no JSON em inglês (`title`, `dueDate`), como no scaffold; os valores de status em português.
- Prazo no passado é aceito.

## Fica para quem implementa

Nomes de arquivos e classes, seguindo o módulo `example`.
