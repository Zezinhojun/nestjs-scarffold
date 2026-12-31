import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CoreModule } from './core/core.module.js';
import { ExampleModule } from './modules/example/example.module.js';

@Module({
  imports: [CoreModule, ExampleModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
