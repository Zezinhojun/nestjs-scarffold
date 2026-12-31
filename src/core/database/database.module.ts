import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { validateEnv } from '../config/env.js';
import { databaseOptions } from './database.options.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      // O ConfigModule já carregou o .env em process.env.
      useFactory: () => ({ ...databaseOptions(validateEnv(process.env)), autoLoadEntities: true }),
    }),
  ],
})
export class DatabaseModule {}
