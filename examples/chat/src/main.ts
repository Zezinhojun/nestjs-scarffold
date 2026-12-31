import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';

import { AppModule } from './app.module.js';
import { setupSwagger } from './core/swagger.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
  });
  // Sem isto o Node, como PID 1 no contêiner, ignora o SIGTERM.
  app.enableShutdownHooks();
  app.useWebSocketAdapter(new WsAdapter(app));
  setupSwagger(app);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap()
  .then()
  .catch(() => process.exit(1));
