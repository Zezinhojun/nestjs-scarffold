import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';

import { ListOptions } from '../../../core/database/repository.js';
import { Product } from '../domain/product.js';
import { ProductRepository } from '../domain/product.repository.js';

const notFound = () => new NotFoundException('Produto não encontrado');

@Injectable()
export class ProductsService {
  constructor(private readonly products: ProductRepository) {}

  create(data: Omit<Product, 'id'>): Promise<Product> {
    return this.products.save({ id: randomUUID(), ...data });
  }

  list(options: ListOptions<Product>): Promise<Product[]> {
    return this.products.findAll(options);
  }

  async get(id: string): Promise<Product> {
    const product = await this.products.findById(id);
    if (!product) throw notFound();
    return product;
  }

  async replace(id: string, data: Omit<Product, 'id'>): Promise<Product> {
    const product = { id, ...data };
    if (!(await this.products.update(product))) throw notFound();
    return product;
  }

  async remove(id: string): Promise<void> {
    if (!(await this.products.delete(id))) throw notFound();
  }
}
