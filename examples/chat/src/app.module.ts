import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CoreModule } from './core/core.module.js';
import { ChatModule } from './modules/chat/chat.module.js';

@Module({
  imports: [CoreModule, ChatModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
