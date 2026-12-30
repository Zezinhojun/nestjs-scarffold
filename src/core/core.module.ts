import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { RequestLogMiddleware } from './request-log.middleware';

@Module({})
export class CoreModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLogMiddleware).forRoutes('{*path}');
  }
}
