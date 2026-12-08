---
name: docker
description: Docker conventions for this project. Use when writing or changing the Dockerfile, .dockerignore, docker-compose.yml, nginx.conf, healthchecks, or container start-up.
---

# Docker

- The Dockerfile is multi-stage. The dependency stage runs `npm ci` and
  generates Prisma Client. The build stage compiles NestJS. The migrate target
  keeps Prisma CLI and migrations. The runtime target keeps compiled code and
  production dependencies only.
- Run the application as the `node` user and keep `init: true` in Compose so
  `SIGTERM` reaches NestJS. `enableShutdownHooks()` closes the Prisma client.
- Migrations run in a separate one-shot `migrate` service. The app replicas
  wait for it with `service_completed_successfully`. Do not run migrations on
  every app start.
- Start two app replicas by default. nginx waits for `service_healthy`, keeps
  app ports internal and publishes only its own port. The instances are
  stateless and share PostgreSQL.
- Add a readiness endpoint that checks the database. Use pinned image tags and
  `.dockerignore`.
- Keep `make` targets on the host, not inside the runtime image. `make up`
  builds and starts the stack, `make down` keeps the database volume and
  `make reset` removes it explicitly.
