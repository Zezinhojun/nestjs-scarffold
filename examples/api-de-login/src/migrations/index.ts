import { MigrationInterface } from 'typeorm';

import { CreateUsers1798700000000 } from './1798700000000-create-users.js';
import { AddEmailConfirmed1798800000000 } from './1798800000000-add-email-confirmed.js';

/** Toda migration entra nesta lista, na ordem em que foi criada. */
export const migrations: (new () => MigrationInterface)[] = [
  CreateUsers1798700000000,
  AddEmailConfirmed1798800000000,
];
