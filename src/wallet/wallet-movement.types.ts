import { Field, ID, InputType, ObjectType } from '@nestjs/graphql';
import { Prisma } from '../generated/prisma/client.js';
import { WalletTransaction } from './wallet.types.js';

@InputType({ isAbstract: true })
abstract class MovementAmountInput {
  @Field(() => Prisma.Decimal)
  amount!: Prisma.Decimal;

  @Field()
  idempotencyKey!: string;
}

@InputType()
export class AccountMovementInput extends MovementAmountInput {
  @Field(() => ID)
  accountId!: string;
}

@InputType()
export class TransferInput extends MovementAmountInput {
  @Field(() => ID)
  accountFromId!: string;

  @Field(() => ID)
  accountToId!: string;
}

@ObjectType()
export class WalletMovement extends WalletTransaction {
  @Field(() => ID, { nullable: true })
  accountFromId!: number | null;

  @Field(() => ID, { nullable: true })
  accountToId!: number | null;
}
