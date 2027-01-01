import { MigrationInterface } from 'typeorm';

import { CreateChat1798700000000 } from './1798700000000-create-chat.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [CreateChat1798700000000];
