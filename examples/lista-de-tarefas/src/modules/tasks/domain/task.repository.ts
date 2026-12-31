import { Repository } from '../../../core/database/repository.js';
import { Task } from './task.js';

export abstract class TaskRepository extends Repository<Task> {}
