import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Prisma } from '../generated/prisma/client.js';
import { TransactionStatus } from '../generated/prisma/enums.js';

registerEnumType(TransactionStatus, { name: 'TransactionStatus' });

@ObjectType('Transaction')
export class WalletTransaction {
  @Field(() => ID)
  id!: number;

  @Field(() => ID, { nullable: true })
  parentId!: number | null;

  @Field(() => Prisma.Decimal)
  amount!: Prisma.Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;
}

@ObjectType('Account')
export class WalletAccount {
  @Field(() => ID)
  id!: number;

  @Field()
  currency!: string;

  @Field(() => Prisma.Decimal)
  balance?: Prisma.Decimal;

  @Field(() => Prisma.Decimal)
  available?: Prisma.Decimal;

  @Field(() => [WalletTransaction])
  transactions?: WalletTransaction[];
}

@ObjectType('MonthlyStats')
export class WalletMonthlyStats {
  @Field()
  month!: string;

  @Field()
  currency!: string;

  @Field(() => Prisma.Decimal)
  income!: Prisma.Decimal;

  @Field(() => Prisma.Decimal)
  expense!: Prisma.Decimal;

  @Field(() => Int)
  count!: number;
}

@ObjectType('User')
export class WalletUser {
  @Field(() => ID)
  id!: number;

  @Field()
  name!: string;

  @Field(() => [WalletAccount])
  accounts?: WalletAccount[];

  @Field(() => [WalletMonthlyStats])
  monthlyStats?: WalletMonthlyStats[];
}
