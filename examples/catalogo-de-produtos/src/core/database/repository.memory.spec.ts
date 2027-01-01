import { InMemoryRepository } from '../../../test/support/in-memory.repository.js';
import { repositoryContract, Thing } from '../../../test/support/repository-contract.js';

repositoryContract('em memória', () => Promise.resolve(new InMemoryRepository<Thing>()));
