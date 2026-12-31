import { ServiceUnavailableException } from '@nestjs/common';
import { Model, QueryFilter } from 'mongoose';

import { ListOptions, Repository } from './repository.js';

export interface Mapper<T, D extends { _id: string }> {
  toDomain(document: D): T;
  toDocument(entity: T): D;
}

const unavailable = /Network|PoolCleared|ServerSelection|NotConnected|ClientClosed|TopologyClosed/;

async function guard<R>(operation: PromiseLike<R>): Promise<R> {
  try {
    return await operation;
  } catch (error) {
    const { name, message } = error as Error;
    if (unavailable.test(name) || message.includes('bufferCommands')) {
      throw new ServiceUnavailableException('Banco indisponível', { cause: error });
    }
    throw error;
  }
}

export class MongooseRepository<
  T extends { id: string },
  D extends { _id: string },
> implements Repository<T> {
  constructor(
    private readonly model: Model<D>,
    private readonly mapper: Mapper<T, D>,
  ) {}

  async save(entity: T): Promise<T> {
    const document = this.mapper.toDocument(entity);
    await guard(this.model.replaceOne(byId(document._id), document, { upsert: true }));
    return this.mapper.toDomain(document);
  }

  async update(entity: T): Promise<boolean> {
    const document = this.mapper.toDocument(entity);
    const { matchedCount } = await guard(this.model.replaceOne(byId(document._id), document));
    return matchedCount > 0;
  }

  async findById(id: string): Promise<T | null> {
    const document = await guard(this.model.findOne(byId(id)).lean<D>());
    return document ? this.mapper.toDomain(document) : null;
  }

  async findAll({ limit, offset, where = {} }: ListOptions<T>): Promise<T[]> {
    // No MongoDB, limit(0) quer dizer "sem limite".
    if (limit === 0) return [];

    // $eq impede que um valor vire operador de consulta.
    const filter = Object.fromEntries(
      Object.entries(where as Record<string, unknown>)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key === 'id' ? '_id' : key, { $eq: value }]),
    ) as QueryFilter<D>;
    const documents = await guard(
      this.model.find(filter).sort({ _id: 1 }).skip(offset).limit(limit).lean<D[]>(),
    );
    return documents.map((document) => this.mapper.toDomain(document));
  }

  async delete(id: string): Promise<boolean> {
    const { deletedCount } = await guard(this.model.deleteOne(byId(id)));
    return deletedCount > 0;
  }
}

function byId<D>(id: string): QueryFilter<D> {
  return { _id: { $eq: id } };
}
