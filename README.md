Wallet
======

Backend for a wallet: NestJS + Prisma + GraphQL + Docker.

The full task description is provided separately. You are responsible for
everything in your final repository, including what came with this template.

The design rationale is recorded in [`DECISIONS.md`](DECISIONS.md).


## Getting started

Requires Docker with the Compose plugin. GNU Make is optional.

```bash
make up
# Or: docker compose up
```

Compose applies the Prisma migrations, starts two app replicas, and serves
GraphQL through nginx at `http://localhost:3000/graphql`.

Set `WALLET_HTTP_PORT` to publish nginx on a different host port. Set
`WALLET_DB_POOL_SIZE` to change the Prisma pool size per replica; it defaults
to 10. Use `docker compose ps -a` to inspect the two healthy app replicas and
the completed migration service. GraphQL responses include an `X-Wallet-Instance`
header, and `docker compose logs nginx` shows the instance for each request.
For detached startup with a readiness wait, use `make up background=yes`.

```bash
curl -fsS http://localhost:3000/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"{ ping }"}'
```

Read a seeded wallet with the `Wallet` query.

```graphql
query Wallet($name: String!) {
  user(name: $name) {
    name
    accounts {
      currency
      balance
      available
      transactions { amount createdAt }
    }
    monthlyStats { month income expense count }
  }
}
```

Send it to `/graphql` with a `name` variable such as `{"name":"Alice"}`.

### Responses on the initial seed

These responses were recorded through nginx on a clean seed before any mutations. The query is the same for all three users, with only the name changed.

<details>
<summary>Alice</summary>

```json
{
  "data": {
    "user": {
      "name": "Alice",
      "accounts": [
        {
          "currency": "USD",
          "balance": "5723.68",
          "available": "5383.18",
          "transactions": [
            {
              "amount": "-9.97",
              "createdAt": "2026-12-01T08:00:00.000Z"
            },
            {
              "amount": "200.00",
              "createdAt": "2026-04-01T12:00:00.000Z"
            },
            {
              "amount": "500.00",
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": "2500.10",
              "createdAt": "2026-03-12T09:00:00.000Z"
            },
            {
              "amount": "1000.00",
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": "-25.00",
              "createdAt": "2026-03-09T10:00:00.000Z"
            },
            {
              "amount": "-25.00",
              "createdAt": "2026-03-08T10:00:00.000Z"
            },
            {
              "amount": "-64.50",
              "createdAt": "2026-03-07T10:00:00.000Z"
            },
            {
              "amount": "-80.00",
              "createdAt": "2026-03-06T10:00:00.000Z"
            },
            {
              "amount": "-300.00",
              "createdAt": "2026-03-05T10:00:00.000Z"
            },
            {
              "amount": "100.00",
              "createdAt": "2026-02-28T22:00:00.000Z"
            },
            {
              "amount": "-1100.00",
              "createdAt": "2026-02-20T12:00:00.000Z"
            },
            {
              "amount": "75.25",
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": "-150.00",
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": "-33.33",
              "createdAt": "2026-02-12T10:00:00.000Z"
            },
            {
              "amount": "-33.33",
              "createdAt": "2026-02-11T10:00:00.000Z"
            },
            {
              "amount": "-33.33",
              "createdAt": "2026-02-10T10:00:00.000Z"
            },
            {
              "amount": "49.99",
              "createdAt": "2026-02-03T11:00:00.000Z"
            },
            {
              "amount": "-12.34",
              "createdAt": "2026-02-01T04:30:00.000Z"
            },
            {
              "amount": "0.30",
              "createdAt": "2026-02-01T00:00:00.000Z"
            },
            {
              "amount": "-20.00",
              "createdAt": "2026-01-31T23:59:59.999Z"
            },
            {
              "amount": "50.00",
              "createdAt": "2026-01-25T11:00:00.000Z"
            },
            {
              "amount": "-199.99",
              "createdAt": "2026-01-20T14:00:00.000Z"
            },
            {
              "amount": "2500.10",
              "createdAt": "2026-01-15T09:00:00.000Z"
            },
            {
              "amount": "-1000.00",
              "createdAt": "2026-01-10T12:00:00.000Z"
            },
            {
              "amount": "-45.67",
              "createdAt": "2026-01-06T03:00:00.000Z"
            },
            {
              "amount": "-45.67",
              "createdAt": "2026-01-05T18:00:00.000Z"
            },
            {
              "amount": "0.20",
              "createdAt": "2026-01-02T10:05:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-01-02T10:00:00.000Z"
            },
            {
              "amount": "2500.10",
              "createdAt": "2025-12-15T09:00:00.000Z"
            }
          ]
        },
        {
          "currency": "USD",
          "balance": "501.23",
          "available": "301.23",
          "transactions": [
            {
              "amount": "-200.00",
              "createdAt": "2026-04-01T12:00:00.000Z"
            },
            {
              "amount": "-500.00",
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": "1.23",
              "createdAt": "2026-02-01T00:00:01.000Z"
            },
            {
              "amount": "1000.00",
              "createdAt": "2026-01-10T12:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "972.62",
          "available": "972.62",
          "transactions": [
            {
              "amount": "-500.00",
              "createdAt": "2026-04-02T10:00:00.000Z"
            },
            {
              "amount": "-0.10",
              "createdAt": "2026-03-26T10:00:00.000Z"
            },
            {
              "amount": "0.70",
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": "19.99",
              "createdAt": "2026-03-03T10:00:00.000Z"
            },
            {
              "amount": "-19.99",
              "createdAt": "2026-02-24T10:00:00.000Z"
            },
            {
              "amount": "-19.99",
              "createdAt": "2026-02-23T10:00:00.000Z"
            },
            {
              "amount": "-19.99",
              "createdAt": "2026-02-22T10:00:00.000Z"
            },
            {
              "amount": "1012.00",
              "createdAt": "2026-02-20T12:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": "0.00",
          "available": "0.00",
          "transactions": []
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-12",
          "income": "0.00",
          "expense": "9.97",
          "count": 1
        },
        {
          "month": "2026-03",
          "income": "20.69",
          "expense": "0.10",
          "count": 3
        },
        {
          "month": "2026-03",
          "income": "2500.10",
          "expense": "64.50",
          "count": 2
        },
        {
          "month": "2026-02",
          "income": "1012.00",
          "expense": "59.97",
          "count": 4
        },
        {
          "month": "2026-02",
          "income": "226.77",
          "expense": "1212.33",
          "count": 10
        },
        {
          "month": "2026-01",
          "income": "2550.40",
          "expense": "265.66",
          "count": 7
        },
        {
          "month": "2025-12",
          "income": "2500.10",
          "expense": "0.00",
          "count": 1
        }
      ]
    }
  }
}
```

</details>

<details>
<summary>Bob</summary>

```json
{
  "data": {
    "user": {
      "name": "Bob",
      "accounts": [
        {
          "currency": "USD",
          "balance": "620.57",
          "available": "560.57",
          "transactions": [
            {
              "amount": "-400.00",
              "createdAt": "2026-04-20T10:00:00.000Z"
            },
            {
              "amount": "400.00",
              "createdAt": "2026-04-05T10:00:00.000Z"
            },
            {
              "amount": "10.00",
              "createdAt": "2026-03-19T10:00:00.000Z"
            },
            {
              "amount": "-60.00",
              "createdAt": "2026-03-18T10:00:00.000Z"
            },
            {
              "amount": "-0.10",
              "createdAt": "2026-03-17T10:00:00.000Z"
            },
            {
              "amount": "-0.10",
              "createdAt": "2026-03-16T10:00:00.000Z"
            },
            {
              "amount": "-0.10",
              "createdAt": "2026-03-15T10:00:00.000Z"
            },
            {
              "amount": "-400.00",
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": "-88.88",
              "createdAt": "2026-03-01T07:59:59.999Z"
            },
            {
              "amount": "-500.00",
              "createdAt": "2026-02-18T12:00:00.000Z"
            },
            {
              "amount": "-75.25",
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": "150.00",
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": "125.00",
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": "-250.00",
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": "1800.00",
              "createdAt": "2026-01-15T09:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "309.40",
          "available": "309.40",
          "transactions": [
            {
              "amount": "0.10",
              "createdAt": "2026-03-26T10:00:00.000Z"
            },
            {
              "amount": "-0.70",
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": "50.00",
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": "-200.00",
              "createdAt": "2026-02-19T10:00:00.000Z"
            },
            {
              "amount": "460.00",
              "createdAt": "2026-02-18T12:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "150.00",
          "available": "116.67",
          "transactions": [
            {
              "amount": "100.00",
              "createdAt": "2026-03-04T10:00:00.000Z"
            },
            {
              "amount": "-33.33",
              "createdAt": "2026-03-02T10:00:00.000Z"
            },
            {
              "amount": "-50.00",
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": "200.00",
              "createdAt": "2026-02-19T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-04",
          "income": "400.00",
          "expense": "400.00",
          "count": 2
        },
        {
          "month": "2026-03",
          "income": "0.10",
          "expense": "0.70",
          "count": 2
        },
        {
          "month": "2026-03",
          "income": "10.00",
          "expense": "489.18",
          "count": 6
        },
        {
          "month": "2026-02",
          "income": "460.00",
          "expense": "0.00",
          "count": 1
        },
        {
          "month": "2026-02",
          "income": "125.00",
          "expense": "575.25",
          "count": 3
        },
        {
          "month": "2026-01",
          "income": "1800.00",
          "expense": "250.00",
          "count": 2
        }
      ]
    }
  }
}
```

</details>

<details>
<summary>Charlie</summary>

```json
{
  "data": {
    "user": {
      "name": "Charlie",
      "accounts": [
        {
          "currency": "USD",
          "balance": "1047.23",
          "available": "1047.23",
          "transactions": [
            {
              "amount": "-5000.00",
              "createdAt": "2026-03-03T10:00:00.000Z"
            },
            {
              "amount": "120.00",
              "createdAt": "2026-03-02T10:00:00.000Z"
            },
            {
              "amount": "-120.00",
              "createdAt": "2026-02-06T10:00:00.000Z"
            },
            {
              "amount": "-120.00",
              "createdAt": "2026-02-05T10:00:00.000Z"
            },
            {
              "amount": "-125.00",
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": "-77.77",
              "createdAt": "2026-01-22T10:00:00.000Z"
            },
            {
              "amount": "250.00",
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": "1000.00",
              "createdAt": "2026-01-01T01:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": "0.00",
          "available": "0.00",
          "transactions": [
            {
              "amount": "300.00",
              "createdAt": "2026-03-05T10:00:00.000Z"
            },
            {
              "amount": "300.00",
              "createdAt": "2026-03-04T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-03",
          "income": "120.00",
          "expense": "0.00",
          "count": 1
        },
        {
          "month": "2026-02",
          "income": "0.00",
          "expense": "245.00",
          "count": 2
        },
        {
          "month": "2026-01",
          "income": "1250.00",
          "expense": "77.77",
          "count": 3
        }
      ]
    }
  }
}
```

</details>
Use `WalletWithCurrencies` to include account IDs and distinguish rows for different currencies in the same month.

```graphql
query WalletWithCurrencies($name: String!) {
  user(name: $name) {
    name
    accounts { id currency balance available }
    monthlyStats { month currency income expense count }
  }
}
```

### Reading the results

- `balance` is the net sum of completed movements. `available` subtracts the outstanding outgoing holds.
- `income` and `expense` are nonnegative totals for completed external movements, reported by UTC month and currency. `count` is the number of those movements. Transfers between a user's own accounts affect account balances and history.
- `transactions` lists every movement for the account, including `HELD` and `FAILED` records. Amounts are signed for the account, and `createdAt` uses UTC.
- Money fields return decimal strings with two fractional digits. Account IDs identify individual accounts, including multiple accounts in the same currency.

Post movements with GraphQL:

```graphql
mutation {
  deposit(input: { accountId: "101", amount: "10.00", idempotencyKey: "deposit-example-1" }) {
    id accountToId amount status createdAt
  }
}
```

```graphql
mutation {
  withdraw(input: { accountId: "101", amount: "5.00", idempotencyKey: "withdraw-example-1" }) {
    id accountFromId amount status createdAt
  }
}
```

```graphql
mutation {
  transfer(input: { accountFromId: "101", accountToId: "102", amount: "2.00", idempotencyKey: "transfer-example-1" }) {
    id accountFromId accountToId amount status createdAt
  }
}
```

Transfers use distinct accounts with the same currency. Mutation receipts return
the original movement amount. Use `user` to read current balances.

Use one idempotency key per movement. A key must be nonblank and fit in 200
UTF-8 bytes. Retrying the same movement with its key returns the original
receipt. A key reused with different operation details returns
`IDEMPOTENCY_CONFLICT`. A rejected movement leaves the key available for a
retry. Other wallet errors include `INVALID_AMOUNT`, `INVALID_ACCOUNT_ID`,
`INVALID_IDEMPOTENCY_KEY`, `ACCOUNT_NOT_FOUND`, `SAME_ACCOUNT`,
`CURRENCY_MISMATCH`, `INSUFFICIENT_FUNDS` and `WALLET_BUSY`.

`make down` stops the stack and keeps the database volume. `make reset` deletes
the volume and all its data.

For local checks, use Node.js 26.14.0 and npm 11.21.3.

```bash
npm ci
npm run build
npm run lint
npm run test:unit
```

`npm run test:unit` runs the tests that do not need PostgreSQL. The full suite
and the integration-only suite need a separate test database:

```bash
npx prisma migrate deploy
WALLET_TEST_DATABASE_URL="$DATABASE_URL" npm test
WALLET_TEST_DATABASE_URL="$DATABASE_URL" npm run test:integration
```

On PowerShell, set the environment variable first:

```powershell
$env:WALLET_TEST_DATABASE_URL = $env:DATABASE_URL
npm test
```

Integration suites fail with a clear message when
`WALLET_TEST_DATABASE_URL` is missing. Set `WALLET_ALLOW_SKIP_INTEGRATION=1`
only when you deliberately want to skip them. The integration suite also checks
every seeded user, account, history count and monthly stats row.
