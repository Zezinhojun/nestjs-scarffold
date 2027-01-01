import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Env } from '../config/env.js';
import { databaseOptions } from './database.options.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      // Os valores já foram validados pelo ConfigModule.
      useFactory: (config: ConfigService<Env, true>) => {
        const read = <K extends keyof Env>(key: K) => config.get<Env[K]>(key);
        const options = databaseOptions({
          DB_TYPE: read('DB_TYPE'),
          DB_SQLITE_PATH: read('DB_SQLITE_PATH'),
          POSTGRES_HOST: read('POSTGRES_HOST'),
          POSTGRES_PORT: read('POSTGRES_PORT'),
          POSTGRES_USER: read('POSTGRES_USER'),
          POSTGRES_PASSWORD: read('POSTGRES_PASSWORD'),
          POSTGRES_DB: read('POSTGRES_DB'),
          POSTGRES_SSL: read('POSTGRES_SSL'),
        });
        // Banco que não responde vira erro, e não um pedido parado. Só na aplicação:
        // uma migration pode demorar mais que isso.
        const limits = options.type === 'postgres' && {
          extra: { connectionTimeoutMillis: 3000, query_timeout: 3000, statement_timeout: 3000 },
        };
        return { ...options, ...limits, autoLoadEntities: true };
      },
    }),
  ],
})
export class DatabaseModule {}
