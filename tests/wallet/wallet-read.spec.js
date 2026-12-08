import { jest } from '@jest/globals';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../../dist/app.module.js';
import { Prisma } from '../../dist/generated/prisma/client.js';
import { WalletReadService } from '../../dist/wallet/wallet-read.service.js';

let app;
let readUser;

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  readUser = jest.spyOn(app.get(WalletReadService), 'getUser');
});

afterEach(() => readUser.mockReset());
afterAll(async () => {
  readUser?.mockRestore();
  await app?.close();
});

test('selects wallet data across aliases, merged fields, fragments and directives', async () => {
  readUser.mockResolvedValue({
    name: 'Alice',
    accounts: [
      { id: 101, balance: new Prisma.Decimal('3.50'), transactions: [] },
    ],
    monthlyStats: [],
  });

  const { body } = await request(app.getHttpServer())
    .post('/graphql')
    .send({
      query: `
        query ($history: Boolean!) {
          profile: user(name: "Alice") { name ...UserAccounts }
          profile: user(name: "Alice") { stats: monthlyStats { month } }
        }
        fragment UserAccounts on User {
          wallets: accounts { id ...AccountFields }
        }
        fragment AccountFields on Account {
          cleared: balance
          ... on Account { available @skip(if: true) }
          history: transactions @include(if: $history) { id }
        }
      `,
      variables: { history: true },
    })
    .expect(200);

  expect(readUser).toHaveBeenCalledTimes(1);
  expect(readUser).toHaveBeenCalledWith('Alice', {
    accounts: { balance: true, available: false, transactions: true },
    monthlyStats: true,
  });
  expect(body).toEqual({
    data: {
      profile: {
        name: 'Alice',
        wallets: [{ id: '101', cleared: '3.50', history: [] }],
        stats: [],
      },
    },
  });
});

test('omits nested reads when their fragment and field are skipped', async () => {
  readUser.mockResolvedValue({ name: 'Alice' });

  const { body } = await request(app.getHttpServer())
    .post('/graphql')
    .send({
      query: `
        {
          user(name: "Alice") {
            name
            ...UserAccounts @skip(if: true)
            monthlyStats @include(if: false) { month }
          }
        }
        fragment UserAccounts on User { accounts { transactions { id } } }
      `,
    })
    .expect(200);

  expect(readUser).toHaveBeenCalledWith('Alice', { monthlyStats: false });
  expect(body).toEqual({ data: { user: { name: 'Alice' } } });
});
