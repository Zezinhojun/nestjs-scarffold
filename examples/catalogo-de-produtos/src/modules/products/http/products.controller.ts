import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { ProductsService } from '../application/products.service.js';
import { ListProductsDto, ProductDto, ProductResponseDto } from './product.dto.js';
import { ReservedKeysGuard } from './reserved-keys.guard.js';

const toData = ({ name, price, category, description, attributes }: ProductDto) => ({
  name,
  price,
  category,
  description: description ?? null,
  attributes: attributes ?? {},
});

@Controller('products')
@UseGuards(ReservedKeysGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Post()
  create(@Body() body: ProductDto): Promise<ProductResponseDto> {
    return this.products.create(toData(body));
  }

  @Get()
  list(@Query() { limit, offset, category }: ListProductsDto): Promise<ProductResponseDto[]> {
    return this.products.list({ limit, offset, where: { category } });
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<ProductResponseDto> {
    return this.products.get(id);
  }

  @Put(':id')
  replace(@Param('id') id: string, @Body() body: ProductDto): Promise<ProductResponseDto> {
    return this.products.replace(id, toData(body));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.products.remove(id);
  }
}
