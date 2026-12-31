import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ItemsService } from './application/items.service.js';
import { ItemRepository } from './domain/item.repository.js';
import { ItemsController } from './http/items.controller.js';
import { ItemModel } from './infrastructure/typeorm/item.model.js';
import { TypeOrmItemRepository } from './infrastructure/typeorm/typeorm-item.repository.js';

/** Exemplo de ports e adapters. Apague quando o projeto tiver os seus módulos. */
@Module({
  imports: [TypeOrmModule.forFeature([ItemModel])],
  controllers: [ItemsController],
  // Trocar de adapter é trocar o useClass.
  providers: [ItemsService, { provide: ItemRepository, useClass: TypeOrmItemRepository }],
})
export class ExampleModule {}
