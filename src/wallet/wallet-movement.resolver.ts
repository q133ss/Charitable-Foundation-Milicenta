import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { WalletMovementService } from './wallet-movement.service.js';
import {
  AccountMovementInput,
  TransferInput,
  WalletMovement,
} from './wallet-movement.types.js';

@Resolver()
export class WalletMovementResolver {
  constructor(private readonly movements: WalletMovementService) {}

  @Mutation(() => WalletMovement)
  deposit(@Args('input') input: AccountMovementInput) {
    return this.movements.deposit(input);
  }

  @Mutation(() => WalletMovement)
  withdraw(@Args('input') input: AccountMovementInput) {
    return this.movements.withdraw(input);
  }

  @Mutation(() => WalletMovement)
  transfer(@Args('input') input: TransferInput) {
    return this.movements.transfer(input);
  }
}
