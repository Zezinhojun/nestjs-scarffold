import { ServiceUnavailableException } from '@nestjs/common';
import { Model } from 'mongoose';

import { MongooseRepository } from './mongoose.repository.js';

type Thing = { id: string };
type ThingDocument = { _id: string };

const failing = (name: string) => {
  const error = Object.assign(new Error('falhou'), { name });
  const model = { findOne: () => ({ lean: () => Promise.reject(error) }) };

  return new MongooseRepository<Thing, ThingDocument>(model as unknown as Model<ThingDocument>, {
    toDomain: ({ _id }) => ({ id: _id }),
    toDocument: ({ id }) => ({ _id: id }),
  });
};

describe('MongooseRepository: erros', () => {
  it.each(['MongoPoolClearedError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError'])(
    '%s vira indisponível',
    async (name) => {
      await expect(failing(name).findById('a')).rejects.toBeInstanceOf(ServiceUnavailableException);
    },
  );

  it('outro erro sobe como está', async () => {
    await expect(failing('ValidationError').findById('a')).rejects.toThrow('falhou');
    await expect(failing('ValidationError').findById('a')).rejects.not.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
