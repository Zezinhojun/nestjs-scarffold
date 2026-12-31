import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CoreModule } from './core/core.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';

@Module({
  imports: [CoreModule, TasksModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
