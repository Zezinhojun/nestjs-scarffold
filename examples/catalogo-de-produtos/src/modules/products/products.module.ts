import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ProductsService } from './application/products.service.js';
import { ProductRepository } from './domain/product.repository.js';
import { ProductsController } from './http/products.controller.js';
import { MongooseProductRepository } from './infrastructure/mongoose/mongoose-product.repository.js';
import { productSchema } from './infrastructure/mongoose/product.schema.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: 'Product', schema: productSchema }])],
  controllers: [ProductsController],
  providers: [ProductsService, { provide: ProductRepository, useClass: MongooseProductRepository }],
})
export class ProductsModule {}
