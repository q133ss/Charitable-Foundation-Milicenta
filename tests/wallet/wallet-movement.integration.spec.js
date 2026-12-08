import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../../dist/app.module.js';
import { PrismaService } from '../../dist/prisma/prisma.service.js';
import {
  describeIntegration,
  integrationDatabase as database,
} from './integration-database.js';

const describeDatabase = describeIntegration;

describeDatabase('wallet mutations across two apps sharing PostgreSQL', () => {
  const previousDatabase = process.env.DATABASE_URL;
  const apps = [];
  let prisma;
  let fixture;
  let keys;
  let source;
  let target;
  let euro;

  beforeAll(async () => {
    process.env.DATABASE_URL = database;
    for (let replica = 0; replica < 2; replica++) {
      const app = await NestFactory.create(AppModule, { logger: false });
      apps.push(app);
      await app.init();
    }
    prisma = apps[0].get(PrismaService);
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
    if (previousDatabase === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabase;
    }
  });

  beforeEach(async () => {
    keys = [];
    fixture = await prisma.user.create({
      data: {
        name: `Movement test ${randomUUID()}`,
        accounts: {
          create: [
            { currency: 'USD' },
            { currency: 'USD' },
            { currency: 'EUR' },
          ],
        },
      },
      include: { accounts: { orderBy: { id: 'asc' } } },
    });
    [source, target, euro] = fixture.accounts.map(({ id }) => String(id));
  });

  afterEach(async () => {
    if (!fixture) return;
    const accountIds = fixture.accounts.map(({ id }) => id);
    await prisma.idempotencyKey.deleteMany({ where: { key: { in: keys } } });
    await prisma.transaction.deleteMany({
      where: {
        OR: [
          { accountFromId: { in: accountIds } },
          { accountToId: { in: accountIds } },
        ],
      },
    });
    await prisma.account.deleteMany({ where: { userId: fixture.id } });
    await prisma.user.delete({ where: { id: fixture.id } });
    fixture = undefined;
  });

  function key() {
    const value = randomUUID();
    keys.push(value);
    return value;
  }

  async function mutate(replica, operation, input) {
    const type =
      operation === 'transfer' ? 'TransferInput' : 'AccountMovementInput';
    const { body } = await request(apps[replica].getHttpServer())
      .post('/graphql')
      .send({
        query: `mutation ($input: ${type}!) {
          ${operation}(input: $input) { id accountFromId accountToId amount status createdAt }
        }`,
        variables: { input },
      });
    return body;
  }

  async function fund(accountId, amount) {
    const body = await mutate(0, 'deposit', {
      accountId,
      amount,
      idempotencyKey: key(),
    });
    expect(body.errors).toBeUndefined();
    return body.data.deposit;
  }

  async function readAccounts() {
    const { body } = await request(apps[1].getHttpServer())
      .post('/graphql')
      .send({
        query: `query ($name: String!) {
        user(name: $name) {
          accounts { id balance available transactions { id amount } }
        }
      }`,
        variables: { name: fixture.name },
      });
    expect(body.errors).toBeUndefined();
    return Object.fromEntries(
      body.data.user.accounts.map((account) => [account.id, account]),
    );
  }

  test('posts exact decimal amounts and records a transfer once for both accounts', async () => {
    await fund(source, '0.10');
    await fund(source, '0.20');
    const withdraw = await mutate(0, 'withdraw', {
      accountId: source,
      amount: '0.05',
      idempotencyKey: key(),
    });
    expect(withdraw.data.withdraw).toMatchObject({
      accountFromId: source,
      accountToId: null,
      amount: '0.05',
      status: 'COMPLETED',
    });

    const transfer = await mutate(1, 'transfer', {
      accountFromId: source,
      accountToId: target,
      amount: '0.15',
      idempotencyKey: key(),
    });
    const { id } = transfer.data.transfer;
    const accounts = await readAccounts();
    expect(accounts[source].balance).toBe('0.10');
    expect(accounts[target].balance).toBe('0.15');
    expect(
      accounts[source].transactions.find((tx) => tx.id === id).amount,
    ).toBe('-0.15');
    expect(
      accounts[target].transactions.find((tx) => tx.id === id).amount,
    ).toBe('0.15');
    expect(await prisma.transaction.count({ where: { id: Number(id) } })).toBe(
      1,
    );
  });

  test('deduplicates equivalent requests and replays the original receipt after balance changes', async () => {
    const idempotencyKey = key();
    const [first, second] = await Promise.all([
      mutate(0, 'deposit', {
        accountId: source,
        amount: '0.1',
        idempotencyKey,
      }),
      mutate(1, 'deposit', {
        accountId: `0${source}`,
        amount: '0.10',
        idempotencyKey,
      }),
    ]);
    expect(first.errors).toBeUndefined();
    expect(second).toEqual(first);
    expect((await readAccounts())[source].balance).toBe('0.10');
    await fund(source, '0.20');
    const replay = await mutate(1, 'deposit', {
      accountId: source,
      amount: '0.10',
      idempotencyKey,
    });
    expect(replay).toEqual(first);
    expect((await readAccounts())[source].balance).toBe('0.30');
    for (const [operation, accountId, amount] of [
      ['deposit', source, '0.11'],
      ['deposit', target, '0.10'],
      ['withdraw', source, '0.10'],
    ]) {
      const conflict = await mutate(1, operation, {
        accountId,
        amount,
        idempotencyKey,
      });
      expect(conflict.errors[0].extensions.code).toBe('IDEMPOTENCY_CONFLICT');
    }
  });

  test('respects active holds and releases a rejected request key for retry', async () => {
    await fund(source, '100.00');
    await prisma.transaction.create({
      data: {
        accountFromId: Number(source),
        amount: '30.00',
        status: 'HELD',
        createdAt: new Date(),
      },
    });
    const input = { accountId: source, amount: '80.00', idempotencyKey: key() };
    const rejected = await mutate(0, 'withdraw', input);
    expect(rejected.errors[0].extensions.code).toBe('INSUFFICIENT_FUNDS');
    expect(
      await prisma.idempotencyKey.findUnique({
        where: { key: input.idempotencyKey },
      }),
    ).toBeNull();
    expect((await readAccounts())[source]).toMatchObject({
      balance: '100.00',
      available: '70.00',
    });
    await fund(source, '10.00');
    const accepted = await mutate(1, 'withdraw', input);
    expect(accepted.data.withdraw.amount).toBe('80.00');
    expect((await readAccounts())[source]).toMatchObject({
      balance: '30.00',
      available: '0.00',
    });
  });

  test('allows just one of two concurrent withdrawals when funds cover only one', async () => {
    await fund(source, '100.00');
    const results = await Promise.all([
      mutate(0, 'withdraw', {
        accountId: source,
        amount: '80.00',
        idempotencyKey: key(),
      }),
      mutate(1, 'withdraw', {
        accountId: source,
        amount: '70.00',
        idempotencyKey: key(),
      }),
    ]);
    const accepted = results.filter((body) => body.data?.withdraw);
    const rejected = results.filter((body) => body.errors);
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].errors[0].extensions.code).toBe('INSUFFICIENT_FUNDS');
    const expected =
      accepted[0].data.withdraw.amount === '80.00' ? '20.00' : '30.00';
    expect((await readAccounts())[source]).toMatchObject({
      balance: expected,
      available: expected,
    });
  });

  test('completes opposing transfers without deadlocking or changing the total', async () => {
    await fund(source, '100.00');
    await fund(target, '100.00');
    const results = await Promise.all([
      mutate(0, 'transfer', {
        accountFromId: source,
        accountToId: target,
        amount: '25.00',
        idempotencyKey: key(),
      }),
      mutate(1, 'transfer', {
        accountFromId: target,
        accountToId: source,
        amount: '40.00',
        idempotencyKey: key(),
      }),
    ]);
    expect(results.map((body) => body.data?.transfer.amount)).toEqual([
      '25.00',
      '40.00',
    ]);
    const accounts = await readAccounts();
    expect([accounts[source].balance, accounts[target].balance]).toEqual([
      '115.00',
      '85.00',
    ]);
  });

  test('reverts the movement and reserved key if attaching the receipt fails', async () => {
    await fund(source, '10.00');
    const idempotencyKey = key();
    const transaction = prisma.$transaction.bind(prisma);
    let sawUncommittedMovement = false;
    const spy = jest
      .spyOn(prisma, '$transaction')
      .mockImplementationOnce((post, options) =>
        transaction(
          (tx) =>
            post(
              new Proxy(tx, {
                get(delegate, property, receiver) {
                  if (property === 'idempotencyKey') {
                    return {
                      update: async () => {
                        sawUncommittedMovement =
                          (await tx.transaction.count({
                            where: {
                              accountFromId: Number(source),
                              accountToId: Number(target),
                            },
                          })) === 1;
                        throw new Error('Simulated receipt-link failure');
                      },
                    };
                  }
                  return Reflect.get(delegate, property, receiver);
                },
              }),
            ),
          options,
        ),
      );
    const input = {
      accountFromId: source,
      accountToId: target,
      amount: '5.00',
      idempotencyKey,
    };

    try {
      const failure = await mutate(0, 'transfer', input);
      expect(failure.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR');
      expect(sawUncommittedMovement).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(
      await prisma.idempotencyKey.findUnique({
        where: { key: idempotencyKey },
      }),
    ).toBeNull();
    const accounts = await readAccounts();
    expect([accounts[source].balance, accounts[target].balance]).toEqual([
      '10.00',
      '0.00',
    ]);
    expect((await mutate(1, 'transfer', input)).data.transfer.amount).toBe(
      '5.00',
    );
  });

  test.each([
    ['40001', false, 2],
    ['40P01', false, 2],
    ['40001', true, 3],
  ])(
    'retries PostgreSQL error %s (persistent: %s)',
    async (state, persistent, expectedAttempts) => {
      const idempotencyKey = key();
      const transaction = prisma.$transaction.bind(prisma);
      let attempts = 0;
      const spy = jest
        .spyOn(prisma, '$transaction')
        .mockImplementation((post, options) => {
          const injectFailure = attempts++ === 0 || persistent;
          if (!injectFailure) {
            return transaction(post, options);
          }
          return transaction(
            (tx) =>
              post(
                new Proxy(tx, {
                  get(delegate, property, receiver) {
                    if (property === '$queryRaw') {
                      return async (...args) => {
                        await delegate.$queryRaw(...args);
                        await delegate.$queryRawUnsafe(
                          `DO $$ BEGIN RAISE EXCEPTION 'Injected conflict' USING ERRCODE = '${state}'; END; $$`,
                        );
                      };
                    }
                    return Reflect.get(delegate, property, receiver);
                  },
                }),
              ),
            options,
          );
        });
      try {
        const body = await mutate(0, 'deposit', {
          accountId: source,
          amount: '1.00',
          idempotencyKey,
        });
        expect(attempts).toBe(expectedAttempts);
        if (persistent) {
          expect(body.errors[0].extensions.code).toBe('WALLET_BUSY');
          expect(
            await prisma.idempotencyKey.findUnique({
              where: { key: idempotencyKey },
            }),
          ).toBeNull();
        } else {
          expect(body.data.deposit.amount).toBe('1.00');
        }
      } finally {
        spy.mockRestore();
      }
      expect((await readAccounts())[source].balance).toBe(
        persistent ? '0.00' : '1.00',
      );
    },
  );

  test('reports invalid amounts, IDs, keys, currencies and transfer endpoints', async () => {
    for (const [operation, input, code] of [
      [
        'deposit',
        { accountId: source, amount: '1.005', idempotencyKey: key() },
        'INVALID_AMOUNT',
      ],
      [
        'deposit',
        { accountId: 'not-an-id', amount: '1.00', idempotencyKey: key() },
        'INVALID_ACCOUNT_ID',
      ],
      [
        'deposit',
        { accountId: '0', amount: '1.00', idempotencyKey: key() },
        'INVALID_ACCOUNT_ID',
      ],
      [
        'deposit',
        { accountId: '-1', amount: '1.00', idempotencyKey: key() },
        'INVALID_ACCOUNT_ID',
      ],
      [
        'deposit',
        { accountId: source, amount: '1.00', idempotencyKey: ' ' },
        'INVALID_IDEMPOTENCY_KEY',
      ],
      [
        'withdraw',
        { accountId: '2147483647', amount: '1.00', idempotencyKey: key() },
        'ACCOUNT_NOT_FOUND',
      ],
      [
        'transfer',
        {
          accountFromId: source,
          accountToId: source,
          amount: '1.00',
          idempotencyKey: key(),
        },
        'SAME_ACCOUNT',
      ],
      [
        'transfer',
        {
          accountFromId: source,
          accountToId: euro,
          amount: '1.00',
          idempotencyKey: key(),
        },
        'CURRENCY_MISMATCH',
      ],
    ]) {
      const body = await mutate(0, operation, input);
      expect(body.errors[0].extensions.code).toBe(code);
    }
  });
});
