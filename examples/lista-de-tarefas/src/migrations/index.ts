import { MigrationInterface } from 'typeorm';

import { CreateTasks1798700000000 } from './1798700000000-create-tasks.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [CreateTasks1798700000000];
