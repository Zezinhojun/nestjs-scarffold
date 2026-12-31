import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';

import { ItemsService } from '../application/items.service.js';
import { Item } from '../domain/item.js';
import { ItemDto, PageDto } from './item.dto.js';

@Controller('items')
export class ItemsController {
  constructor(private readonly items: ItemsService) {}

  @Post()
  create(@Body() { name }: ItemDto): Promise<Item> {
    return this.items.create(name);
  }

  @Get()
  list(@Query() page: PageDto): Promise<Item[]> {
    return this.items.list(page);
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<Item> {
    return this.items.get(id);
  }

  @Put(':id')
  replace(@Param('id') id: string, @Body() { name }: ItemDto): Promise<Item> {
    return this.items.replace(id, name);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.items.remove(id);
  }
}
