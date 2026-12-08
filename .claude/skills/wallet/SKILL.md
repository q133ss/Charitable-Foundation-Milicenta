---
name: wallet
description: Wallet domain conventions: amounts, balance checks, locking and idempotency. Use when implementing deposit, withdrawal or transfer mutations, computing balance or available, or touching anything that reads or writes money.
---

# Wallet

## Amounts

- Store money as PostgreSQL `NUMERIC(18,2)`, in Prisma as `Decimal`, and in
  GraphQL as strings through the `Money` scalar. Never use JavaScript `number`
  for money.
- Operation amounts must be positive and have at most 16 integer digits and
  two fractional digits. Reject anything else before the database.
- The database check constraint and the `NUMERIC(18,2)` column are the final
  guard. The migration refuses to convert legacy values that would need
  rounding.

## Balance and available

- `balance` is the sum of completed incoming movements minus completed
  outgoing movements for one account.
- `available` is `balance` minus the outstanding outgoing holds. A hold
  reserves `max(0, hold.amount - sum(direct completed children with the same
  account pair and direction))`. An incoming hold does not increase the
  recipient's available balance.
- A partial capture leaves the rest reserved. A failed child does not release
  the hold. A refund to an already completed movement changes the balance as a
  separate movement and does not restore the hold.
- Read queries aggregate in PostgreSQL. Do not load all transactions into
  Node.js just to sum them.

## Mutations

- A mutation starts a short `READ COMMITTED` transaction, locks the affected
  accounts with `SELECT ... FOR UPDATE` in ascending ID order, reads the
  current available balance after the locks and inserts the movement in the
  same transaction.
- Transfers always lock both accounts in ID order, regardless of direction.
  This avoids deadlocks between opposing transfers.
- Idempotency keys live in `idempotency_keys`. Reserve the key and insert the
  movement in one transaction. A replay with the same normalized request
  returns the stored receipt. A replay with different operation details
  returns `IDEMPOTENCY_CONFLICT`.
- Business rejections roll back both the key and the movement, so a retry after
  funding the account can succeed.
- Retry `40001`, `40P01`, `P2028` and `P2024` up to three times with jitter.
  Do not use in-memory mutexes or caches. nginx does not pin a client to one
  replica, and the same account can be touched by requests from different
  clients.
