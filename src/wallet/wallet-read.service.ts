import { Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  findUsersByName,
  listAccounts,
  listHistory,
  summarizeAccounts,
  summarizeMonths,
} from './wallet-read.repository.js';
import type { WalletSelection } from './wallet.selection.js';
import type { WalletTransaction, WalletUser } from './wallet.types.js';

const ZERO = new Prisma.Decimal('0');

@Injectable()
export class WalletReadService {
  constructor(private readonly prisma: PrismaService) {}

  getUser(
    name: string,
    selection: WalletSelection,
  ): Promise<WalletUser | null> {
    if (!selection.accounts && !selection.monthlyStats) {
      return this.readUser(this.prisma, name, selection);
    }

    return this.prisma.$transaction(
      (db) => this.readUser(db, name, selection),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async readUser(
    db: Prisma.TransactionClient,
    name: string,
    selection: WalletSelection,
  ): Promise<WalletUser | null> {
    const [match, duplicate] = await findUsersByName(db, name);
    if (duplicate) {
      throw new GraphQLError('More than one user matches this name.', {
        extensions: { code: 'AMBIGUOUS_USER_NAME' },
      });
    }
    if (!match) {
      return null;
    }

    const user: WalletUser = match;
    if (selection.accounts) {
      const { balance, available, transactions } = selection.accounts;
      const accounts =
        balance || available
          ? await summarizeAccounts(db, user.id, available)
          : await listAccounts(db, user.id);
      user.accounts = accounts;
      if (transactions && accounts.length > 0) {
        const accountIds = accounts.map(({ id }) => id);
        const history = await listHistory(db, accountIds);
        const byAccount = new Map<number, WalletTransaction[]>(
          accountIds.map((id) => [id, []]),
        );
        for (const { accountFromId, accountToId, ...entry } of history) {
          if (accountFromId !== null) {
            const amount =
              accountFromId === accountToId ? ZERO : entry.amount.negated();
            byAccount.get(accountFromId)?.push({ ...entry, amount });
          }
          if (accountToId !== null && accountToId !== accountFromId) {
            byAccount.get(accountToId)?.push(entry);
          }
        }
        user.accounts = accounts.map((account) => ({
          ...account,
          transactions: byAccount.get(account.id),
        }));
      }
    }
    if (selection.monthlyStats) {
      user.monthlyStats = await summarizeMonths(db, user.id);
    }

    return user;
  }
}
