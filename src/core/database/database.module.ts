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
        // Banco que aceita a conexão e não responde. Uma operação legítima
        // acima de 5 s também é cortada: aumente se o projeto precisar.
        connectTimeoutMS: 2000,
        socketTimeoutMS: 5000,
      }),
    }),
  ],
})
export class DatabaseModule {}
