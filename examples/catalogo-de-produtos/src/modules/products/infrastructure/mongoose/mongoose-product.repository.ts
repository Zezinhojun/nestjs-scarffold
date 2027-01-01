import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { MongooseRepository } from '../../../../core/database/mongoose.repository.js';
import { Product } from '../../domain/product.js';
import { ProductRepository } from '../../domain/product.repository.js';
import { ProductDocument } from './product.schema.js';

@Injectable()
export class MongooseProductRepository
  extends MongooseRepository<Product, ProductDocument>
  implements ProductRepository
{
  constructor(@InjectModel('Product') model: Model<ProductDocument>) {
    super(model, {
      toDomain: ({ _id, name, price, category, description, attributes }) => ({
        id: _id,
        name,
        price,
        category,
        description,
        attributes,
      }),
      toDocument: ({ id, name, price, category, description, attributes }) => ({
        _id: id,
        name,
        price,
        category,
        description,
        attributes,
      }),
    });
  }
}
