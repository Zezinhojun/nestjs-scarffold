import { ServiceUnavailableException } from '@nestjs/common';
import { Connection, createConnection, Schema } from 'mongoose';

import { MongooseRepository } from './../src/core/database/mongoose.repository.js';
import { repositoryContract, Thing } from './support/repository-contract.js';

type ThingDocument = { _id: string; name: string | null };

const schema = new Schema<ThingDocument>(
  { _id: String, name: { type: String, default: null } },
  { versionKey: false },
);

let connection: Connection;

const open = async () => {
  connection = await createConnection(process.env['MONGODB_URI']!, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 2000,
  }).asPromise();
  const model = connection.model<ThingDocument>('thing', schema);
  await model.deleteMany({});

  return new MongooseRepository<Thing, ThingDocument>(model, {
    toDomain: ({ _id, name }) => ({ id: _id, name }),
    toDocument: ({ id, name }) => ({ _id: id, name }),
  });
};

afterEach(async () => {
  await connection.close();
});

repositoryContract('Mongoose com MongoDB', open);

describe('MongooseRepository sem conexão', () => {
  it('responde indisponível quando a conexão caiu', async () => {
    const repository = await open();
    await connection.close();

    await expect(repository.findById('a')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(repository.save({ id: 'a', name: 'x' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
