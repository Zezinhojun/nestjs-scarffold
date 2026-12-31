// Usado só pela CLI do TypeORM (npm run migration:run).
import { DataSource } from 'typeorm';

import { validateEnv } from '../config/env.js';
import { databaseOptions } from './database.options.js';

export default new DataSource(databaseOptions(validateEnv(process.env)));
