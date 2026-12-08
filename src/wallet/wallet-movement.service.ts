import { createHash, randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { readAvailableBalance } from './wallet-read.repository.js';
import type {
  AccountMovementInput,
  TransferInput,
  WalletMovement,
} from './wallet-movement.types.js';

type WalletOperation = 'deposit' | 'withdraw' | 'transfer';

interface MovementRequest {
  operation: WalletOperation;
  accountFromId: number | null;
  accountToId: number | null;
  amount: Prisma.Decimal;
  key: string;
  requestHash: string;
}

const MOVEMENT_FIELDS = {
  id: true,
  accountFromId: true,
  accountToId: true,
  amount: true,
  status: true,
  parentId: true,
  createdAt: true,
} satisfies Prisma.TransactionSelect;

const MAX_ATTEMPTS = 3;

function walletError(code: string, message: string): GraphQLError {
  return new GraphQLError(message, { extensions: { code } });
}

function parseAccountId(input: string): number {
  if (/^[0-9]{1,10}$/u.test(input)) {
    const id = Number(input);
    if (id > 0 && id <= 2147483647) {
      return id;
    }
  }
  throw walletError(
    'INVALID_ACCOUNT_ID',
    'Expected a 32-bit integer account ID.',
  );
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  if (
    error.code === 'P2034' ||
    error.code === 'P2028' ||
    error.code === 'P2024'
  ) {
    return true;
  }
  if (error.code !== 'P2010') {
    return false;
  }

  const adapterError = error.meta?.driverAdapterError;
  const cause = adapterError instanceof Error ? adapterError.cause : undefined;
  const sqlState =
    cause && typeof cause === 'object' && 'originalCode' in cause
      ? cause.originalCode
      : error.meta?.code;
  return sqlState === '40001' || sqlState === '40P01';
}

@Injectable()
export class WalletMovementService {
  constructor(private readonly prisma: PrismaService) {}

  deposit({ accountId, amount, idempotencyKey }: AccountMovementInput) {
    return this.post('deposit', null, accountId, amount, idempotencyKey);
  }

  withdraw({ accountId, amount, idempotencyKey }: AccountMovementInput) {
    return this.post('withdraw', accountId, null, amount, idempotencyKey);
  }

  transfer({
    accountFromId,
    accountToId,
    amount,
    idempotencyKey,
  }: TransferInput) {
    return this.post(
      'transfer',
      accountFromId,
      accountToId,
      amount,
      idempotencyKey,
    );
  }

  private async post(
    operation: WalletOperation,
    accountFrom: string | null,
    accountTo: string | null,
    amount: Prisma.Decimal,
    key: string,
  ): Promise<WalletMovement> {
    const utf8Key = Buffer.from(key, 'utf8');
    if (
      key.trim().length === 0 ||
      utf8Key.length > 200 ||
      utf8Key.toString('utf8') !== key ||
      key.includes('\0')
    ) {
      throw walletError(
        'INVALID_IDEMPOTENCY_KEY',
        'Expected a nonblank idempotency key of at most 200 UTF-8 bytes.',
      );
    }
    const accountFromId =
      accountFrom === null ? null : parseAccountId(accountFrom);
    const accountToId = accountTo === null ? null : parseAccountId(accountTo);
    if (accountFromId !== null && accountFromId === accountToId) {
      throw walletError(
        'SAME_ACCOUNT',
        'A transfer requires different accounts.',
      );
    }

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify([
          operation,
          accountFromId,
          accountToId,
          amount.toFixed(2),
        ]),
      )
      .digest('hex');
    const request = {
      operation,
      accountFromId,
      accountToId,
      amount,
      key,
      requestHash,
    };

    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(
          (db) => this.postInTransaction(db, request),
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 2000,
            timeout: 5000,
          },
        );
      } catch (error) {
        if (!isRetryable(error)) {
          throw error;
        }
        if (attempt === MAX_ATTEMPTS) {
          throw walletError(
            'WALLET_BUSY',
            'The wallet is busy. Retry with the same key.',
          );
        }
        await sleep(20 * 2 ** (attempt - 1) + randomInt(20));
      }
    }
  }

  private async postInTransaction(
    db: Prisma.TransactionClient,
    {
      operation,
      accountFromId,
      accountToId,
      amount,
      key,
      requestHash,
    }: MovementRequest,
  ): Promise<WalletMovement> {
    const claimed = await db.$queryRaw<{ key: string }[]>`
      INSERT INTO idempotency_keys (key, operation, request_hash)
      VALUES (${key}, ${operation}, ${requestHash})
      ON CONFLICT (key) DO NOTHING
      RETURNING key
    `;
    if (claimed.length === 0) {
      // The next Read Committed statement can see the winning transaction's receipt.
      const saved = await db.idempotencyKey.findUniqueOrThrow({
        where: { key },
        select: {
          operation: true,
          requestHash: true,
          transaction: { select: MOVEMENT_FIELDS },
        },
      });
      if (saved.operation !== operation || saved.requestHash !== requestHash) {
        throw walletError(
          'IDEMPOTENCY_CONFLICT',
          'This key was used for a different operation.',
        );
      }
      if (!saved.transaction) {
        throw new Error('The committed idempotency key has no movement.');
      }
      return saved.transaction;
    }

    const accountIds = [accountFromId, accountToId].filter((id) => id !== null);
    const accounts = await db.$queryRaw<{ id: number; currency: string }[]>`
      SELECT id, currency
      FROM accounts
      WHERE id = ANY(${accountIds}::integer[])
      ORDER BY id
      FOR UPDATE
    `;
    if (accounts.length !== accountIds.length) {
      throw walletError('ACCOUNT_NOT_FOUND', 'An account could not be found.');
    }
    if (
      accounts.length === 2 &&
      accounts[0].currency !== accounts[1].currency
    ) {
      throw walletError(
        'CURRENCY_MISMATCH',
        'The transfer accounts must use the same currency.',
      );
    }
    if (accountFromId !== null) {
      const available = await readAvailableBalance(db, accountFromId);
      if (available.lt(amount)) {
        throw walletError(
          'INSUFFICIENT_FUNDS',
          'The available balance is too low.',
        );
      }
    }

    const movement = await db.transaction.create({
      data: {
        accountFromId,
        accountToId,
        amount,
        status: 'COMPLETED',
        createdAt: new Date(),
      },
      select: MOVEMENT_FIELDS,
    });
    await db.idempotencyKey.update({
      where: { key },
      data: { transactionId: movement.id },
      select: { key: true },
    });
    return movement;
  }
}
