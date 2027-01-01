import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CoreModule } from './core/core.module.js';
import { ProductsModule } from './modules/products/products.module.js';

@Module({
  imports: [CoreModule, ProductsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
