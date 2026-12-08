# Decisions

## Money type

Chosen: PostgreSQL `NUMERIC(18,2)`, Prisma `Decimal`, GraphQL `Money` scalar.

Floating-point arithmetic is not suitable for financial calculations. The simplest example is `0.1 + 0.2`, which does not produce exactly `0.3` in JavaScript.

`NUMERIC(18,2)` stores decimal values with up to 16 digits before the decimal point and two after it. Amounts with more than two decimal places are rejected by the application before reaching PostgreSQL.

GraphQL returns amounts as strings to preserve decimal precision. For example, two deposits of `"0.10"` and `"0.20"` produce `"0.30"`.

## Primary keys and seed data

Chosen: keep `SERIAL` IDs.

The seed inserts records with explicit IDs, so the sequences need to be updated separately. Otherwise, new records may eventually conflict with existing primary keys.

The migration updates each sequence without moving it backwards if it is already ahead of the highest existing ID.

After migration, the first generated IDs were `11`, `1002` and `71` for users, accounts and transactions respectively.

## Balance and available

Only completed transactions affect the balance. Failed transactions are ignored.

Available balance is the actual balance minus outstanding outgoing holds. Incoming holds do not increase the recipient's available funds because the money has not been transferred yet.

For example, hold `23` reserves `80.00`. Its completed child transaction captures `64.50`, leaving `15.50` reserved. A failed child transaction does not release the hold.

Alice's account `101` has a balance of `5723.68`, of which `5383.18` is available.

## Monthly stats

Statistics are grouped by user, calendar month and currency.

UTC is used to keep the results consistent regardless of the client's location or the server's time zone.

Transfers between accounts belonging to the same user are excluded from income and expenses. Moving money between personal accounts does not change the user's overall financial position.

Refunds and chargebacks are counted according to their direction and completion date.

Different currencies are kept separate. Adding USD and EUR together without an exchange rate would produce a meaningless result.

## Mutations and concurrency

Chosen: PostgreSQL transactions with row-level locking.

An application-level mutex would only protect a single replica. Since the application runs in two replicas, synchronization must happen at the database level.

Account rows are locked using `SELECT ... FOR UPDATE`. Available funds are checked after acquiring the locks, and the movement is created within the same transaction.

Accounts are locked in ascending ID order to reduce the risk of deadlocks during transfers.

Idempotency keys are stored in PostgreSQL so that retrying a request after a lost response does not create another movement.

Rejected operations roll back their idempotency keys, allowing the client to retry after resolving the original problem.

## Nested data in GraphQL

Database queries depend on the requested GraphQL fields. There is no reason to load transaction history when the client only requests the user's name or balance.

Balances and monthly statistics are calculated using SQL aggregates. Transaction history is loaded in a single batch instead of making a separate query for every account.

Query counts:

- User name only: 1.
- User and balances: 2.
- Wallet without history: 3.
- Full wallet with history: 4.

Related reads run within a `REPEATABLE READ` transaction to prevent inconsistent results caused by concurrent balance changes.

## Database initialization

Migrations run in a separate Docker Compose service before the application starts.

Running migrations during every application startup creates unnecessary coordination problems between replicas.

Both replicas wait until the migration service finishes successfully. Nginx starts after both replicas pass their health checks.

Restarting the application with an existing database does not reapply completed migrations.

## Dockerfile

The Dockerfile uses a multi-stage build with separate application and migration targets.

The runtime image contains compiled NestJS code and production dependencies. Development dependencies and the Prisma CLI are not required there.

Both containers run as a non-root user.

Measured results:

- Application image: approximately 97.5 MB.
- Migration image: approximately 185 MB.
- Startup with an empty database volume: 16.32 seconds in the recorded run.

Graceful shutdown is handled through Docker's init process and NestJS shutdown hooks.

## Template conventions

The existing NestJS, Prisma and GraphQL stack was retained.

Several template recommendations were changed:

- Decimal values instead of JavaScript numbers.
- Database locks instead of an in-memory mutex.
- A separate migration service instead of migrations during application startup.
- Generated Prisma Client excluded from version control.
- Batched database queries instead of loading the entire wallet regardless of the requested fields.

The application remains a single NestJS service with separate read and write providers. Splitting a project of this size into microservices would introduce unnecessary complexity.

## What I delegated

I used Codex to analyze the seed data, implement parts of the wallet API and Prisma migrations, configure Docker Compose, and prepare the documentation. Codex also ran the build, lint, and 25 tests, including concurrent withdrawals across two application replicas and a restart check that confirmed the data persisted.