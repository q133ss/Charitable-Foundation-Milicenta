import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../../dist/app.module.js';
import {
  describeIntegration,
  integrationDatabase,
} from './integration-database.js';

const account = (id, currency, balance, available, history) => ({
  id,
  currency,
  balance,
  available,
  history,
});

const stats = (month, currency, income, expense, count) => ({
  month,
  currency,
  income,
  expense,
  count,
});

const seedReference = [
  {
    name: 'Alice',
    id: '1',
    accounts: [
      account('101', 'USD', '5723.68', '5383.18', 30),
      account('102', 'USD', '501.23', '301.23', 4),
      account('103', 'EUR', '972.62', '972.62', 8),
      account('104', 'GBP', '0.00', '0.00', 0),
    ],
    monthlyStats: [
      stats('2026-12', 'USD', '0.00', '9.97', 1),
      stats('2026-03', 'EUR', '20.69', '0.10', 3),
      stats('2026-03', 'USD', '2500.10', '64.50', 2),
      stats('2026-02', 'EUR', '1012.00', '59.97', 4),
      stats('2026-02', 'USD', '226.77', '1212.33', 10),
      stats('2026-01', 'USD', '2550.40', '265.66', 7),
      stats('2025-12', 'USD', '2500.10', '0.00', 1),
    ],
  },
  {
    name: 'Bob',
    id: '2',
    accounts: [
      account('201', 'USD', '620.57', '560.57', 15),
      account('202', 'EUR', '309.40', '309.40', 5),
      account('203', 'EUR', '150.00', '116.67', 4),
    ],
    monthlyStats: [
      stats('2026-04', 'USD', '400.00', '400.00', 2),
      stats('2026-03', 'EUR', '0.10', '0.70', 2),
      stats('2026-03', 'USD', '10.00', '489.18', 6),
      stats('2026-02', 'EUR', '460.00', '0.00', 1),
      stats('2026-02', 'USD', '125.00', '575.25', 3),
      stats('2026-01', 'USD', '1800.00', '250.00', 2),
    ],
  },
  {
    name: 'Charlie',
    id: '3',
    accounts: [
      account('301', 'USD', '1047.23', '1047.23', 8),
      account('302', 'GBP', '0.00', '0.00', 2),
    ],
    monthlyStats: [
      stats('2026-03', 'USD', '120.00', '0.00', 1),
      stats('2026-02', 'USD', '0.00', '245.00', 2),
      stats('2026-01', 'USD', '1250.00', '77.77', 3),
    ],
  },
  {
    name: 'alice',
    id: '4',
    accounts: [account('401', 'USD', '139.99', '139.99', 5)],
    monthlyStats: [
      stats('2026-03', 'USD', '0.00', '10.00', 1),
      stats('2026-02', 'USD', '99.99', '0.00', 3),
      stats('2026-01', 'USD', '50.00', '0.00', 1),
    ],
  },
  {
    name: 'Charlotte',
    id: '5',
    accounts: [account('501', 'USD', '119.77', '119.77', 2)],
    monthlyStats: [stats('2026-01', 'USD', '119.77', '0.00', 2)],
  },
  {
    name: 'Dave',
    id: '6',
    accounts: [],
    monthlyStats: [],
  },
  {
    name: 'Acme Payroll',
    id: '7',
    accounts: [
      account('701', 'USD', '699.70', '699.70', 5),
      account('702', 'EUR', '0.00', '0.00', 0),
    ],
    monthlyStats: [
      stats('2026-03', 'USD', '0.00', '2500.10', 1),
      stats('2026-01', 'USD', '0.00', '4300.10', 2),
      stats('2025-12', 'USD', '0.00', '2500.10', 1),
      stats('2025-11', 'USD', '10000.00', '0.00', 1),
    ],
  },
  {
    name: 'Corner Store',
    id: '8',
    accounts: [
      account('801', 'USD', '621.36', '621.36', 21),
      account('802', 'EUR', '39.98', '39.98', 5),
    ],
    monthlyStats: [
      stats('2026-12', 'USD', '9.97', '0.00', 1),
      stats('2026-04', 'USD', '400.00', '400.00', 2),
      stats('2026-03', 'EUR', '0.00', '19.99', 1),
      stats('2026-03', 'USD', '553.38', '120.00', 4),
      stats('2026-02', 'EUR', '59.97', '0.00', 3),
      stats('2026-02', 'USD', '132.34', '149.99', 4),
      stats('2026-01', 'USD', '245.66', '50.00', 3),
    ],
  },
  {
    name: 'FX Desk',
    id: '9',
    accounts: [
      account('901', 'USD', '1600.00', '1600.00', 2),
      account('902', 'EUR', '528.00', '528.00', 3),
      account('903', 'GBP', '0.00', '0.00', 0),
    ],
    monthlyStats: [
      stats('2026-02', 'EUR', '0.00', '1472.00', 2),
      stats('2026-02', 'USD', '1600.00', '0.00', 2),
      stats('2025-11', 'EUR', '2000.00', '0.00', 1),
    ],
  },
  {
    name: 'Alice Jr',
    id: '10',
    accounts: [account('1001', 'USD', '999.99', '999.99', 1)],
    monthlyStats: [stats('2026-01', 'USD', '999.99', '0.00', 1)],
  },
];

describeIntegration('complete seed reference reads', () => {
  let app;
  const previousDatabase = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = integrationDatabase;
    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (previousDatabase === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabase;
    }
  });

  async function getUser(name) {
    const { body } = await request(app.getHttpServer())
      .post('/graphql')
      .send({
        query: `query ($name: String!) {
          user(name: $name) {
            id
            name
            accounts {
              id
              currency
              balance
              available
              transactions { id }
            }
            monthlyStats { month currency income expense count }
          }
        }`,
        variables: { name },
      })
      .expect(200);
    return body;
  }

  test('matches every seeded user, account, history count and monthly row', async () => {
    expect(seedReference).toHaveLength(10);
    expect(seedReference.flatMap(({ accounts }) => accounts)).toHaveLength(19);
    expect(
      seedReference.flatMap(({ monthlyStats }) => monthlyStats),
    ).toHaveLength(35);
    expect(
      seedReference
        .flatMap(({ accounts }) => accounts)
        .reduce((total, { history }) => total + history, 0),
    ).toBe(120);

    for (const expected of seedReference) {
      const body = await getUser(expected.name);
      expect(body.errors).toBeUndefined();
      const user = body.data.user;
      expect(user).not.toBeNull();
      expect(user.id).toBe(expected.id);
      expect(user.name).toBe(expected.name);
      expect(
        user.accounts.map(
          ({ id, currency, balance, available, transactions }) => ({
            id,
            currency,
            balance,
            available,
            history: transactions.length,
          }),
        ),
      ).toEqual(expected.accounts);
      expect(user.monthlyStats).toEqual(expected.monthlyStats);
    }
  });

  test('returns no wallet for unknown names and keeps exact case matching', async () => {
    for (const name of ['ALICE', 'Alice ', 'Unknown']) {
      const body = await getUser(name);
      expect(body).toEqual({ data: { user: null } });
    }
  });
});
