import { Args, Info, Query, Resolver } from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { WalletReadService } from './wallet-read.service.js';
import { getWalletSelection } from './wallet.selection.js';
import { WalletUser } from './wallet.types.js';

@Resolver(() => WalletUser)
export class WalletResolver {
  constructor(private readonly readService: WalletReadService) {}

  @Query(() => WalletUser, { nullable: true })
  user(
    @Args('name') name: string,
    @Info() info: GraphQLResolveInfo,
  ): Promise<WalletUser | null> {
    return this.readService.getUser(name, getWalletSelection(info));
  }
}
