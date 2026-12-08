import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hostname } from 'node:os';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const instance = hostname();
  app.use(
    (_request: IncomingMessage, response: ServerResponse, next: () => void) => {
      response.setHeader('X-Wallet-Instance', instance);
      next();
    },
  );
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3917));
  new Logger('Bootstrap').log(
    `Listening on ${await app.getUrl()} (${instance})`,
  );
}

await bootstrap();
