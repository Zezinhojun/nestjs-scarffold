import { Repository } from '../../../core/database/repository.js';
import { Item } from './item.js';

/** A porta do módulo. Consultas específicas viram métodos abstratos aqui. */
export abstract class ItemRepository extends Repository<Item> {}
