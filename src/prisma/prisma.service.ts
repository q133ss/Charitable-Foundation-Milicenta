import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const DEFAULT_POOL_SIZE = 10;

function poolSize(): number {
  const configured = Number(
    process.env.WALLET_DB_POOL_SIZE ?? DEFAULT_POOL_SIZE,
  );
  return Number.isInteger(configured) && configured > 0
    ? configured
    : DEFAULT_POOL_SIZE;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        max: poolSize(),
      }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
