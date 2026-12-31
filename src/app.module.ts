import { Module } from '@nestjs/common';
import { ConditionalModule } from '@nestjs/config';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CoreModule } from './core/core.module.js';
import { ExampleModule } from './modules/example/example.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';

@Module({
  imports: [
    CoreModule,
    TasksModule,
    // O exemplo não tem autenticação: não vai para produção.
    ConditionalModule.registerWhen(ExampleModule, (env) => env['NODE_ENV'] !== 'production'),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
