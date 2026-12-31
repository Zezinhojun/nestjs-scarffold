import { Repository } from '../../../core/database/repository.js';
import { Product } from './product.js';

export abstract class ProductRepository extends Repository<Product> {}
