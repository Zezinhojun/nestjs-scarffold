import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { Env } from '../config/env.js';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get<string>('MONGODB_URI'),
        // Sem fila de espera: com o banco fora, a requisição falha logo.
        bufferCommands: false,
        serverSelectionTimeoutMS: 2000,
      }),
    }),
  ],
})
export class DatabaseModule {}
