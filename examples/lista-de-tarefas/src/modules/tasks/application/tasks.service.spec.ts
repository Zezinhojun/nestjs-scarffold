import { InMemoryRepository } from '../../../../test/support/in-memory.repository.js';
import { Task } from '../domain/task.js';
import { TasksService } from './tasks.service.js';

describe('TasksService', () => {
  it('cria a tarefa como pendente', async () => {
    const service = new TasksService(new InMemoryRepository<Task>());

    const task = await service.create('a', null);

    expect(task).toMatchObject({ title: 'a', status: 'pendente', dueDate: null });
    await expect(service.get(task.id)).resolves.toEqual(task);
  });
});
