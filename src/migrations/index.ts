import { MigrationInterface } from 'typeorm';

import { CreateItems1798679000000 } from './1798679000000-create-items.js';
import { CreateTasks1798700000000 } from './1798700000000-create-tasks.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [
  CreateItems1798679000000,
  CreateTasks1798700000000,
];
