import { MigrationInterface } from 'typeorm';

import { CreateUsers1798700000000 } from './1798700000000-create-users.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [CreateUsers1798700000000];
