import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Args, Query, Resolver } from '@nestjs/graphql';
import request from 'supertest';
import { AppModule } from '../../dist/app.module.js';
import { Prisma } from '../../dist/generated/prisma/client.js';
import { MoneyScalar } from '../../dist/wallet/money.scalar.js';

class MoneyProbeResolver {
  sumMoney(left, right) {
    return left.plus(right);
  }
}

Resolver()(MoneyProbeResolver);
Reflect.defineMetadata(
  'design:paramtypes',
  [Prisma.Decimal, Prisma.Decimal],
  MoneyProbeResolver.prototype,
  'sumMoney',
);
Args('left', { type: () => Prisma.Decimal })(
  MoneyProbeResolver.prototype,
  'sumMoney',
  0,
);
Args('right', { type: () => Prisma.Decimal })(
  MoneyProbeResolver.prototype,
  'sumMoney',
  1,
);
Query(() => Prisma.Decimal)(
  MoneyProbeResolver.prototype,
  'sumMoney',
  Object.getOwnPropertyDescriptor(MoneyProbeResolver.prototype, 'sumMoney'),
);

class MoneyProbeModule {}
Module({ imports: [AppModule], providers: [MoneyProbeResolver] })(
  MoneyProbeModule,
);

let app;

beforeAll(async () => {
  app = await NestFactory.create(MoneyProbeModule, { logger: false });
  await app.init();
});

afterAll(async () => {
  await app?.close();
});

test('GraphQL parses decimal strings and serializes their exact sum', async () => {
  const { body } = await request(app.getHttpServer())
    .post('/graphql')
    .send({
      query: 'query ($left: Money!) { sumMoney(left: $left, right: "0.20") }',
      variables: { left: '0.10' },
    })
    .expect(200);

  expect(body).toEqual({ data: { sumMoney: '0.30' } });
});

test.each([0.1, '1.005', '0.00', '-1', '1e2', '10000000000000000'])(
  'GraphQL rejects invalid money input %p',
  async (left) => {
    const { body } = await request(app.getHttpServer())
      .post('/graphql')
      .send({
        query: 'query ($left: Money!) { sumMoney(left: $left, right: "0.20") }',
        variables: { left },
      })
      .expect(400);

    expect(body.errors[0].extensions.code).toBe('INVALID_AMOUNT');
  },
);

test('the serializer preserves signed values, rejects floats and refuses rounding', () => {
  const scalar = new MoneyScalar();

  expect(scalar.serialize(new Prisma.Decimal('-0.1'))).toBe('-0.10');
  expect(scalar.parseValue('9999999999999999.99').toFixed(2)).toBe(
    '9999999999999999.99',
  );
  expect(() => scalar.serialize(0.1)).toThrow('exact monetary decimal');
  expect(() => scalar.serialize(new Prisma.Decimal('0.001'))).toThrow(
    'exact monetary decimal',
  );
});
