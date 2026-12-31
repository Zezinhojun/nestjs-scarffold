# Catálogo de produtos: desenho

## Intenção

API de catálogo de produtos sobre MongoDB. Serve para praticar as skills e para testar se o scaffold troca de banco só na infraestrutura.

## Objetivos

- Criar, listar, buscar, substituir e apagar produtos em `/products`.
- Atributos livres por produto e filtro por categoria.
- MongoDB no lugar de TypeORM e SQLite.
- Domínio, serviço e controller sem saber qual é o banco.

## Fora do escopo

Autenticação, usuários, Redis, estoque, busca por texto, ordenação, filtro por atributo, cadastro de categorias, imagens.

**Atenção:** sem autenticação, qualquer um altera o catálogo. Não exponha este projeto.

## O que seria um fracasso

Trocar de banco exigir mudança nas regras do serviço; uma entrada virar operador de consulta do MongoDB; o filtro ou o limite devolver mais do que foi pedido.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **Mongoose (escolhido)** | Oficial no Nest, compatível com o 12, bom com atributos livres | Adapter genérico e módulo de banco novos |
| TypeORM com MongoDB | Reaproveita parte do código | Suporte mais limitado; exige o driver 7 |
| Driver `mongodb` | Uma dependência, controle total | Esquema, índices e conversões à mão |

## Desenho

**Produto**

| Campo | Regra |
|---|---|
| `id` | UUID em texto, também o `_id` no banco |
| `name` | obrigatório, até 255 |
| `price` | inteiro em centavos, de 0 a 100000000000 |
| `category` | obrigatória, até 100 |
| `description` | `string | null`, até 2000 |
| `attributes` | objeto de um nível, até 50 chaves; chave `^[A-Za-z][A-Za-z0-9_]{0,63}$`; valor texto (até 255), número finito ou sim/não; vazio é `{}` |

Textos obrigatórios só com espaços são recusados. `name` e `category` perdem espaços nas pontas; `category` vira minúscula, também no filtro.

**Rotas**

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /products` | `name`, `price`, `category`, `description?`, `attributes?` | 201 |
| `GET /products` | `category?`, `limit?` (padrão 20, máximo 100), `offset?` | 200, ordenado por `id` |
| `GET /products/:id` | | 200; 404 |
| `PUT /products/:id` | os campos do `POST` | 200; 404; substitui tudo, o que faltar é removido |
| `DELETE /products/:id` | | 204; 404 |

**Porta:** `findAll` ganha `where` opcional, por igualdade, aplicado antes da paginação; `undefined` é ignorado. O contrato em `test/support/repository-contract.ts` cobre o adapter em memória e o do Mongoose, inclusive limite zero (no MongoDB, `limit(0)` significa sem limite).

**Banco**

- Saem `typeorm`, `@nestjs/typeorm`, `better-sqlite3`, as migrations e as variáveis `DB_*` e `POSTGRES_*`.
- Entram `mongoose` e `@nestjs/mongoose`, com um `DatabaseModule` e um adapter genérico em `src/core/database/`.
- `MONGODB_URI` obrigatória; sem ela a aplicação não sobe.
- Índice `{ category, _id }`, criado ao subir.
- Banco fora do ar durante o uso: 503, sem fila de espera.

**Exposição:** o módulo de produtos é carregado sempre, inclusive com `NODE_ENV=production`, sem `ConditionalModule`. O Compose publica a aplicação só em `127.0.0.1`. A proteção vale só para o Docker: `npm run start:dev` e `start:prod` continuam acessíveis pela rede local, e o README diz isso.

**Docker e testes:** o Compose ganha o MongoDB, publicado só em `127.0.0.1`, e um segundo para testes, em memória. Unitários usam o adapter em memória; e2e e contrato usam o MongoDB real, na máquina e na CI.

**Documentos:** guia `docs/tecnologias/mongodb.md`, para voltar ao scaffold; README e `CLAUDE.md` do projeto. O módulo de exemplo é apagado.

## Decisões minhas (corrija se quiser)

- Os tamanhos e limites acima.
- Categoria em minúsculas.
- 503 sem espera quando o banco cai.

## Fica para quem implementa

Nomes de arquivos e classes, seguindo o scaffold.
