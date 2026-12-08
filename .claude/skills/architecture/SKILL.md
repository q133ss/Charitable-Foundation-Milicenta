---
name: architecture
description: Target architecture of this project. Use when planning or scaffolding the application, choosing the project structure, splitting code into modules, or implementing a feature end to end.
---

# Architecture

- This repository is one NestJS application, not a microservice monorepo. The
  GraphQL API and the wallet domain live in the same process under `src/`.
- `src/wallet` contains the GraphQL types and resolvers, the read service, the
  SQL read repository, the movement service and the shared selection parser.
  `PrismaModule` is global and owns the database client.
- Read and write providers are separate inside the application:
  `WalletReadService` owns balance and history rules, `WalletMovementService`
  owns deposit, withdrawal, transfer, idempotency and retries.
- The application is stateless. Two replicas share PostgreSQL, so consistency
  comes from database transactions and row locks, not from process memory.
- Do not add microservice transports, CQRS buses or in-memory caches for this
  task. Direct service calls are intentional and keep the wallet rules in one
  place.
