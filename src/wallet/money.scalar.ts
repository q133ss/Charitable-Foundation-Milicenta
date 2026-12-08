import { CustomScalar, Scalar } from '@nestjs/graphql';
import { GraphQLError, Kind, ValueNode } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';

const MONEY_INPUT = /^(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,2})?$/u;

@Scalar('Money', () => Prisma.Decimal)
export class MoneyScalar implements CustomScalar<string, Prisma.Decimal> {
  description =
    'A decimal string. Operation amounts must be positive and have at most two fractional digits. Results have exactly two.';

  parseValue(value: unknown): Prisma.Decimal {
    if (
      typeof value !== 'string' ||
      !MONEY_INPUT.test(value) ||
      value === '0' ||
      value === '0.0' ||
      value === '0.00'
    ) {
      throw new GraphQLError(
        'Expected a positive decimal string with at most 16 integer and two fractional digits.',
        { extensions: { code: 'INVALID_AMOUNT' } },
      );
    }

    return new Prisma.Decimal(value);
  }

  parseLiteral(ast: ValueNode): Prisma.Decimal {
    return this.parseValue(ast.kind === Kind.STRING ? ast.value : undefined);
  }

  serialize(value: unknown): string {
    if (
      !Prisma.Decimal.isDecimal(value) ||
      !value.isFinite() ||
      value.decimalPlaces() > 2
    ) {
      throw new GraphQLError('Expected an exact monetary decimal result.');
    }

    return value.toFixed(2);
  }
}
