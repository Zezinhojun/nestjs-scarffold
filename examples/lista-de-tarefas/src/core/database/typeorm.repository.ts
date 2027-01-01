import {
  FindOptionsOrder,
  FindOptionsWhere,
  QueryDeepPartialEntity,
  Repository as OrmRepository,
} from 'typeorm';

import { ListOptions, Repository } from './repository.js';

/**
 * Campo vazio vai como `null`, nunca `undefined`: o TypeORM ignora `undefined`
 * e manteria o valor antigo, diferente do adapter em memória.
 */
export interface Mapper<T, M> {
  toDomain(model: M): T;
  toModel(entity: T): M;
}

export class TypeOrmRepository<
  T extends { id: string },
  M extends { id: string },
> implements Repository<T> {
  constructor(
    private readonly orm: OrmRepository<M>,
    private readonly mapper: Mapper<T, M>,
  ) {}

  async save(entity: T): Promise<T> {
    return this.mapper.toDomain(await this.orm.save(this.mapper.toModel(entity)));
  }

  async update(entity: T): Promise<boolean> {
    const model = this.mapper.toModel(entity);
    const { affected } = await this.orm.update(model.id, model as QueryDeepPartialEntity<M>);
    return (affected ?? 0) > 0;
  }

  async findById(id: string): Promise<T | null> {
    const model = await this.orm.findOneBy({ id } as FindOptionsWhere<M>);
    return model ? this.mapper.toDomain(model) : null;
  }

  async findAll({ limit, offset, where = {} }: ListOptions<T>): Promise<T[]> {
    const order = { id: 'ASC' } as FindOptionsOrder<M>;
    const filter = Object.fromEntries(
      Object.entries(where).filter(([, value]) => value !== undefined),
    ) as FindOptionsWhere<M>;
    const models = await this.orm.find({ where: filter, order, take: limit, skip: offset });
    return models.map((model) => this.mapper.toDomain(model));
  }

  async delete(id: string): Promise<boolean> {
    const { affected } = await this.orm.delete(id);
    return (affected ?? 0) > 0;
  }
}
