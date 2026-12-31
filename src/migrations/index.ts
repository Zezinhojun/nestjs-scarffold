import { MigrationInterface } from 'typeorm';

import { CreateItems1798679000000 } from './1798679000000-create-items.js';
import { CreateChat1798700000000 } from './1798700000000-create-chat.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [
  CreateItems1798679000000,
  CreateChat1798700000000,
];
