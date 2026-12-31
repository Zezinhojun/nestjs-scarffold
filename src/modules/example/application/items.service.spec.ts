import { NotFoundException } from '@nestjs/common';

import { InMemoryRepository } from '../../../../test/support/in-memory.repository.js';
import { Item } from '../domain/item.js';
import { ItemsService } from './items.service.js';

describe('ItemsService', () => {
  const page = { limit: 10, offset: 0 };
  let service: ItemsService;

  beforeEach(() => {
    service = new ItemsService(new InMemoryRepository<Item>());
  });

  it('cria com um UUID', async () => {
    const item = await service.create('a');

    expect(item.id).toMatch(/^[0-9a-f-]{36}$/);
    await expect(service.get(item.id)).resolves.toEqual(item);
    await expect(service.list(page)).resolves.toEqual([item]);
  });

  it('substitui e apaga um item', async () => {
    const { id } = await service.create('a');

    await expect(service.replace(id, 'b')).resolves.toMatchObject({ id, name: 'b' });
    await service.remove(id);
    await expect(service.list(page)).resolves.toEqual([]);
  });

  it('não recria um item apagado durante a substituição', async () => {
    // A leitura ainda enxerga o item que outro pedido já apagou.
    class StaleRead extends InMemoryRepository<Item> {
      override findById(id: string): Promise<Item | null> {
        return Promise.resolve({ id, name: 'antigo' });
      }
    }
    const stale = new ItemsService(new StaleRead());

    await expect(stale.replace('z', 'b')).rejects.toThrow(NotFoundException);
    await expect(stale.list(page)).resolves.toEqual([]);
  });

  it('recusa id ausente sem gravar nada', async () => {
    await expect(service.get('z')).rejects.toThrow(NotFoundException);
    await expect(service.replace('z', 'b')).rejects.toThrow(NotFoundException);
    await expect(service.remove('z')).rejects.toThrow(NotFoundException);
    await expect(service.list(page)).resolves.toEqual([]);
  });
});
