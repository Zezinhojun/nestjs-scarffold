import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';

import { Page } from '../../../core/database/repository.js';
import { Item } from '../domain/item.js';
import { ItemRepository } from '../domain/item.repository.js';

@Injectable()
export class ItemsService {
  constructor(private readonly items: ItemRepository) {}

  create(name: string): Promise<Item> {
    return this.items.save({ id: randomUUID(), name });
  }

  list(page: Page): Promise<Item[]> {
    return this.items.findAll(page);
  }

  async get(id: string): Promise<Item> {
    const item = await this.items.findById(id);
    if (!item) throw new NotFoundException('Item não encontrado');
    return item;
  }

  async replace(id: string, name: string): Promise<Item> {
    const item = { id, name };
    if (!(await this.items.update(item))) throw new NotFoundException('Item não encontrado');
    return item;
  }

  async remove(id: string): Promise<void> {
    if (!(await this.items.delete(id))) throw new NotFoundException('Item não encontrado');
  }
}
