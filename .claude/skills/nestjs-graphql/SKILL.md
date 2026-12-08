---
name: nestjs-graphql
description: GraphQL conventions for this project (NestJS, Apollo, code-first). Use when configuring GraphQLModule, writing resolvers, object types, inputs, or anything that changes the GraphQL schema.
---

# GraphQL

## Setup

Use the code-first NestJS/Apollo setup. Money fields use the `Money` scalar,
IDs are nullable or non-null as declared, and timestamps use
`GraphQLISODateTime`.

## Loading nested data

The selected GraphQL fields decide which reads run. A request for the user name
alone performs one query. A request with balances and stats uses SQL aggregates
and three reads. A request with history adds one batched history read for all
accounts.

- Parse the selection in `wallet.selection.ts`, including aliases, fragments and
  `@skip`/`@include`.
- Keep balance and monthly stats in PostgreSQL aggregate queries. Do not load
  the whole history just to calculate them in TypeScript.
- Load history for all requested accounts in one query, then split it by
  account. This avoids one query per account.
- When any nested wallet field is requested, read the user, accounts, history
  and stats inside one `REPEATABLE READ` transaction so all fields in the
  response describe one snapshot.
- Do not add per-field resolvers or DataLoader for these relations. The
  selection parser and the batched repository already avoid N+1.
