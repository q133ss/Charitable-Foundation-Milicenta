import { Module } from '@nestjs/common';
import { MoneyScalar } from './money.scalar.js';
import { WalletMovementResolver } from './wallet-movement.resolver.js';
import { WalletMovementService } from './wallet-movement.service.js';
import { WalletReadService } from './wallet-read.service.js';
import { WalletResolver } from './wallet.resolver.js';

@Module({
  providers: [
    MoneyScalar,
    WalletReadService,
    WalletResolver,
    WalletMovementService,
    WalletMovementResolver,
  ],
})
export class WalletModule {}
