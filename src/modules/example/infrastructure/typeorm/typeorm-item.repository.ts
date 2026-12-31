import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { TypeOrmRepository } from '../../../../core/database/typeorm.repository.js';
import { Item } from '../../domain/item.js';
import { ItemRepository } from '../../domain/item.repository.js';
import { ItemModel } from './item.model.js';

@Injectable()
export class TypeOrmItemRepository
  extends TypeOrmRepository<Item, ItemModel>
  implements ItemRepository
{
  constructor(@InjectRepository(ItemModel) orm: Repository<ItemModel>) {
    super(orm, {
      toDomain: ({ id, name }) => ({ id, name }),
      toModel: ({ id, name }) => ({ id, name }),
    });
  }
}
