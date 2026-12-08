import { Prisma } from '../generated/prisma/client.js';
import type { Transaction } from '../generated/prisma/client.js';

type WalletDatabase = Prisma.TransactionClient;

interface AccountSummary {
  id: number;
  currency: string;
  balance: Prisma.Decimal;
  available?: Prisma.Decimal;
}

interface MonthlyStatsRow {
  month: string;
  currency: string;
  income: Prisma.Decimal;
  expense: Prisma.Decimal;
  count: number;
}

type HistoryRow = Pick<
  Transaction,
  | 'id'
  | 'accountFromId'
  | 'accountToId'
  | 'parentId'
  | 'amount'
  | 'status'
  | 'createdAt'
>;

export function findUsersByName(db: WalletDatabase, name: string) {
  return db.$queryRaw<{ id: number; name: string }[]>`
    SELECT id, name
    FROM users
    WHERE name COLLATE "C" = ${name}
    ORDER BY id
    LIMIT 2
  `;
}

export function listAccounts(db: WalletDatabase, userId: number) {
  return db.account.findMany({
    where: { userId },
    select: { id: true, currency: true },
    orderBy: { id: 'asc' },
  });
}

export function summarizeAccounts(
  db: WalletDatabase,
  userId: number,
  includeAvailable: boolean,
) {
  return summarizeAccountSelection(
    db,
    Prisma.sql`user_id = ${userId}`,
    includeAvailable,
  );
}

export async function readAvailableBalance(
  db: WalletDatabase,
  accountId: number,
) {
  const [account] = await summarizeAccountSelection(
    db,
    Prisma.sql`id = ${accountId}`,
    true,
  );
  if (!account?.available) {
    throw new Error('The locked account balance could not be calculated.');
  }
  return account.available;
}

function summarizeAccountSelection(
  db: WalletDatabase,
  accountFilter: Prisma.Sql,
  includeAvailable: boolean,
) {
  const availableColumn = includeAvailable
    ? Prisma.sql`, COALESCE(balance.amount, 0) - reserve.amount AS available`
    : Prisma.empty;
  const reserveJoin = includeAvailable
    ? Prisma.sql`
        CROSS JOIN LATERAL (
          SELECT COALESCE(SUM(GREATEST(hold.amount - COALESCE(capture.amount, 0), 0)), 0) AS amount
          FROM transactions hold
          LEFT JOIN LATERAL (
            SELECT SUM(child.amount) AS amount
            FROM transactions child
            WHERE child.parent_id = hold.id
              AND child.status = 'COMPLETED'
              AND child.account_from = hold.account_from
              AND child.account_to IS NOT DISTINCT FROM hold.account_to
          ) capture ON TRUE
          WHERE hold.account_from = account.id AND hold.status = 'HELD'
        ) reserve`
    : Prisma.empty;

  return db.$queryRaw<AccountSummary[]>`
    WITH wallet_accounts AS (
      SELECT id, currency FROM accounts WHERE ${accountFilter}
    ), deltas AS (
      SELECT account.id, SUM(tx.amount) AS amount
      FROM wallet_accounts account
      JOIN transactions tx ON tx.account_to = account.id
      WHERE tx.status = 'COMPLETED'
      GROUP BY account.id
      UNION ALL
      SELECT account.id, -SUM(tx.amount) AS amount
      FROM wallet_accounts account
      JOIN transactions tx ON tx.account_from = account.id
      WHERE tx.status = 'COMPLETED'
      GROUP BY account.id
    ), balances AS (
      SELECT id, SUM(amount) AS amount FROM deltas GROUP BY id
    )
    SELECT account.id, account.currency, COALESCE(balance.amount, 0) AS balance
           ${availableColumn}
    FROM wallet_accounts account
    LEFT JOIN balances balance ON balance.id = account.id
    ${reserveJoin}
    ORDER BY account.id
  `;
}

export function listHistory(db: WalletDatabase, accountIds: number[]) {
  return db.$queryRaw<HistoryRow[]>`
    SELECT id, account_from AS "accountFromId", account_to AS "accountToId",
           parent_id AS "parentId", amount, status::text AS status, created_at AS "createdAt"
    FROM transactions
    WHERE account_from = ANY(${accountIds}::integer[])
       OR account_to = ANY(${accountIds}::integer[])
    ORDER BY created_at DESC, id DESC
  `;
}

export function summarizeMonths(db: WalletDatabase, userId: number) {
  return db.$queryRaw<MonthlyStatsRow[]>`
    WITH wallet_accounts AS (
      SELECT id, user_id, currency FROM accounts WHERE user_id = ${userId}
    ), movements AS (
      SELECT account.currency, tx.created_at, tx.amount AS income, 0::numeric AS expense
      FROM wallet_accounts account
      JOIN transactions tx ON tx.account_to = account.id
      LEFT JOIN accounts source ON source.id = tx.account_from
      WHERE tx.status = 'COMPLETED' AND source.user_id IS DISTINCT FROM account.user_id
      UNION ALL
      SELECT account.currency, tx.created_at, 0::numeric AS income, tx.amount AS expense
      FROM wallet_accounts account
      JOIN transactions tx ON tx.account_from = account.id
      LEFT JOIN accounts target ON target.id = tx.account_to
      WHERE tx.status = 'COMPLETED' AND target.user_id IS DISTINCT FROM account.user_id
    ), months AS (
      SELECT date_trunc('month', created_at AT TIME ZONE 'UTC') AS utc_month, currency,
             SUM(income) AS income, SUM(expense) AS expense, COUNT(*)::integer AS count
      FROM movements
      GROUP BY utc_month, currency
    )
    SELECT to_char(utc_month, 'YYYY-MM') AS month, currency, income, expense, count
    FROM months
    ORDER BY utc_month DESC, currency COLLATE "C"
  `;
}
