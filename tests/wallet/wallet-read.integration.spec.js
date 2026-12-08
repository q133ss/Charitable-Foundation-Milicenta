import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../../dist/app.module.js';
import { PrismaService } from '../../dist/prisma/prisma.service.js';
import {
  describeIntegration,
  integrationDatabase as walletDatabase,
} from './integration-database.js';

const describeDatabase = describeIntegration;

describeDatabase('wallet reads with migrated PostgreSQL seed data', () => {
  let app;
  let prisma;
  const previousDatabase = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = walletDatabase;
    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
    if (previousDatabase === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabase;
    }
  });

  async function getUser(name, fields) {
    const { body } = await request(app.getHttpServer())
      .post('/graphql')
      .send({
        query: `query ($name: String!) { user(name: $name) { ${fields} } }`,
        variables: { name },
      })
      .expect(200);
    return body;
  }

  test('returns seeded balances, hold residuals, ordered history and UTC monthly totals', async () => {
    const body = await getUser(
      'Alice',
      `
        id name accounts {
          id currency balance available transactions { id amount status parentId createdAt }
        }
        monthlyStats { month currency income expense count }
      `,
    );
    expect(body.errors).toBeUndefined();
    const { accounts, monthlyStats } = body.data.user;
    expect(
      accounts.map(({ id, balance, available }) => [id, balance, available]),
    ).toEqual([
      ['101', '5723.68', '5383.18'],
      ['102', '501.23', '301.23'],
      ['103', '972.62', '972.62'],
      ['104', '0.00', '0.00'],
    ]);
    expect(accounts[3].transactions).toEqual([]);
    expect(accounts[0].transactions).toHaveLength(30);
    expect(
      accounts[0].transactions
        .filter(({ id }) => ['10', '11', '12'].includes(id))
        .map(({ id }) => id),
    ).toEqual(['11', '12', '10']);
    expect(accounts[0].transactions.find(({ id }) => id === '21')).toEqual({
      id: '21',
      amount: '100.00',
      status: 'COMPLETED',
      parentId: '8',
      createdAt: '2026-02-28T22:00:00.000Z',
    });
    expect(accounts[1].transactions.find(({ id }) => id === '6').amount).toBe(
      '1000.00',
    );
    expect(accounts[0].transactions.find(({ id }) => id === '6').amount).toBe(
      '-1000.00',
    );
    expect(monthlyStats.filter(({ month }) => month === '2026-02')).toEqual([
      {
        month: '2026-02',
        currency: 'EUR',
        income: '1012.00',
        expense: '59.97',
        count: 4,
      },
      {
        month: '2026-02',
        currency: 'USD',
        income: '226.77',
        expense: '1212.33',
        count: 10,
      },
    ]);
  });

  test('distinguishes exact names and preserves empty collections', async () => {
    const users = await Promise.all(
      ['Alice', 'alice', 'Alice Jr', 'ALICE', 'Alice '].map((name) =>
        getUser(name, 'id name'),
      ),
    );
    expect(users.map(({ data }) => data.user?.id ?? null)).toEqual([
      '1',
      '4',
      '10',
      null,
      null,
    ]);
    const dave = await getUser(
      'Dave',
      'accounts { id } monthlyStats { month }',
    );
    expect(dave).toEqual({
      data: { user: { accounts: [], monthlyStats: [] } },
    });
  });

  test('reports an ambiguous exact name', async () => {
    const name = `Wallet duplicate ${randomUUID()}`;
    await prisma.user.createMany({ data: [{ name }, { name }] });
    try {
      const body = await getUser(name, 'name');
      expect(body.data).toEqual({ user: null });
      expect(body.errors[0].extensions.code).toBe('AMBIGUOUS_USER_NAME');
    } finally {
      await prisma.user.deleteMany({ where: { name } });
    }
  });

  test('reads one snapshot while another connection commits a movement', async () => {
    const name = `Wallet snapshot ${randomUUID()}`;
    const user = await prisma.user.create({
      data: { name, accounts: { create: { currency: 'USD' } } },
      include: { accounts: true },
    });
    const [{ id: accountId }] = user.accounts;
    const data = {
      accountToId: accountId,
      amount: '1.00',
      status: 'COMPLETED',
      createdAt: new Date('2026-03-10T00:00:00.000Z'),
    };
    const transaction = prisma.$transaction.bind(prisma);
    let committed = false;
    const spy = jest
      .spyOn(prisma, '$transaction')
      .mockImplementationOnce((read, options) =>
        transaction(
          (tx) =>
            read(
              new Proxy(tx, {
                get(target, property, receiver) {
                  if (property === '$queryRaw') {
                    return async (...args) => {
                      const rows = await target.$queryRaw(...args);
                      if (!committed) {
                        await prisma.transaction.create({ data });
                        committed = true;
                      }
                      return rows;
                    };
                  }
                  return Reflect.get(target, property, receiver);
                },
              }),
            ),
          options,
        ),
      );

    try {
      const fields = `
        accounts { balance available transactions { amount } }
        monthlyStats { month income count }
      `;
      const first = await getUser(name, fields);
      expect(committed).toBe(true);
      expect(first).toEqual({
        data: {
          user: {
            accounts: [
              { balance: '0.00', available: '0.00', transactions: [] },
            ],
            monthlyStats: [],
          },
        },
      });
      const second = await getUser(name, fields);
      expect(second).toEqual({
        data: {
          user: {
            accounts: [
              {
                balance: '1.00',
                available: '1.00',
                transactions: [{ amount: '1.00' }],
              },
            ],
            monthlyStats: [{ month: '2026-03', income: '1.00', count: 1 }],
          },
        },
      });
    } finally {
      spy.mockRestore();
      await prisma.transaction.deleteMany({
        where: { accountToId: accountId },
      });
      await prisma.account.delete({ where: { id: accountId } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
