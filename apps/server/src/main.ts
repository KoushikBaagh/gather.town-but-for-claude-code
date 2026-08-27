import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SERVER_PORT } from '@mario-office/shared';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  await app.listen(SERVER_PORT);
  console.log(`[server] mario-office hub on :${SERVER_PORT}`);
}

bootstrap();
