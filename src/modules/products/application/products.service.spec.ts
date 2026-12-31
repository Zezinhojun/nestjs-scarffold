import { NotFoundException } from '@nestjs/common';

import { InMemoryRepository } from '../../../../test/support/in-memory.repository.js';
import { Product } from '../domain/product.js';
import { ProductsService } from './products.service.js';

const data = {
  name: 'Livro',
  price: 4990,
  category: 'livros',
  description: null,
  attributes: {},
};

describe('ProductsService', () => {
  const build = () => new ProductsService(new InMemoryRepository<Product>());

  it('cria com id e devolve pelo get', async () => {
    const service = build();

    const product = await service.create(data);

    expect(product).toMatchObject(data);
    await expect(service.get(product.id)).resolves.toEqual(product);
  });

  it('lança NotFoundException para id ausente', async () => {
    const service = build();

    await expect(service.get('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
