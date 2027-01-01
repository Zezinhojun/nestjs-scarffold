import { ListOptions, Repository } from '../../src/core/database/repository.js';

/** Adapter para testes. Guarda e devolve cópias, como um banco faria. */
export class InMemoryRepository<T extends { id: string }> implements Repository<T> {
  private readonly rows = new Map<string, T>();

  save(entity: T): Promise<T> {
    this.rows.set(entity.id, copy(entity));
    return Promise.resolve(copy(entity));
  }

  update(entity: T): Promise<boolean> {
    const found = this.rows.has(entity.id);
    if (found) this.rows.set(entity.id, copy(entity));
    return Promise.resolve(found);
  }

  findById(id: string): Promise<T | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? copy(row) : null);
  }

  findAll({ limit, offset, where = {} }: ListOptions<T>): Promise<T[]> {
    const wanted = Object.entries(where).filter(([, value]) => value !== undefined);
    const sorted = [...this.rows.values()]
      .filter((row) => wanted.every(([key, value]) => row[key as keyof T] === value))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    return Promise.resolve(sorted.slice(offset, offset + limit).map(copy));
  }

  delete(id: string): Promise<boolean> {
    return Promise.resolve(this.rows.delete(id));
  }
}

function copy<T extends object>(value: T): T {
  return Object.assign(Object.create(Object.getPrototypeOf(value) as object) as T, value);
}
