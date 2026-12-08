import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';

let app;

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
});

afterAll(async () => {
  await app?.close();
});

test('GraphQL ping returns pong', async () => {
  const { body } = await request(app.getHttpServer())
    .post('/graphql')
    .send({ query: '{ ping }' })
    .expect(200);

  expect(body).toEqual({ data: { ping: 'pong' } });
});
