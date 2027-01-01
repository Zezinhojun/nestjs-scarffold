import { Filter, Repository } from '../../src/core/database/repository.js';

export type Thing = { id: string; name: string | null };

/** O que todo adapter de repositório precisa cumprir. */
export function repositoryContract(name: string, create: () => Promise<Repository<Thing>>): void {
  describe(`contrato do repositório: ${name}`, () => {
    let repository: Repository<Thing>;

    beforeEach(async () => {
      repository = await create();
    });

    const ids = async (limit: number, offset: number) =>
      (await repository.findAll({ limit, offset })).map((thing) => thing.id);

    const filtered = async (where: Filter<Thing>, limit = 10, offset = 0) =>
      (await repository.findAll({ limit, offset, where })).map((thing) => thing.id);

    it('filtra por igualdade antes de paginar', async () => {
      const rows = [
        ['a', 'x'],
        ['b', 'y'],
        ['c', 'x'],
        ['d', 'x'],
      ] as const;
      for (const [id, name] of rows) await repository.save({ id, name });

      await expect(filtered({ name: 'x' })).resolves.toEqual(['a', 'c', 'd']);
      await expect(filtered({ name: 'x' }, 2, 1)).resolves.toEqual(['c', 'd']);
      await expect(filtered({ name: 'x', id: 'c' })).resolves.toEqual(['c']);
      await expect(filtered({ name: 'z' })).resolves.toEqual([]);
    });

    it('ignora filtro vazio ou com undefined', async () => {
      await repository.save({ id: 'a', name: 'um' });

      await expect(filtered({})).resolves.toEqual(['a']);
      await expect(filtered({ name: undefined })).resolves.toEqual(['a']);
    });

    it('grava e devolve o mesmo objeto', async () => {
      await expect(repository.save({ id: 'a', name: 'um' })).resolves.toEqual({
        id: 'a',
        name: 'um',
      });
      await expect(repository.findById('a')).resolves.toEqual({ id: 'a', name: 'um' });
    });

    it('substitui quando o id já existe', async () => {
      await repository.save({ id: 'a', name: 'um' });
      await repository.save({ id: 'a', name: 'dois' });

      await expect(repository.findAll({ limit: 10, offset: 0 })).resolves.toEqual([
        { id: 'a', name: 'dois' },
      ]);
    });

    it('só muda o que foi gravado', async () => {
      const thing = { id: 'a', name: 'um' };
      await repository.save(thing);
      thing.name = 'alterado';

      await expect(repository.findById('a')).resolves.toEqual({ id: 'a', name: 'um' });
    });

    it('atualiza o que existe, mesmo sem mudança', async () => {
      await repository.save({ id: 'a', name: 'um' });

      await expect(repository.update({ id: 'a', name: 'dois' })).resolves.toBe(true);
      await expect(repository.update({ id: 'a', name: 'dois' })).resolves.toBe(true);
      await expect(repository.findById('a')).resolves.toEqual({ id: 'a', name: 'dois' });
    });

    it('esvazia um campo com null', async () => {
      await repository.save({ id: 'a', name: 'um' });
      await repository.update({ id: 'a', name: null });

      await expect(repository.findById('a')).resolves.toEqual({ id: 'a', name: null });
    });

    it('não cria ao atualizar um id ausente', async () => {
      await expect(repository.update({ id: 'z', name: 'um' })).resolves.toBe(false);
      await expect(repository.findById('z')).resolves.toBeNull();
    });

    it('devolve null para id ausente', async () => {
      await expect(repository.findById('z')).resolves.toBeNull();
    });

    it('pagina em ordem de id', async () => {
      for (const id of ['c', 'a', 'd', 'b']) await repository.save({ id, name: id });

      await expect(ids(2, 1)).resolves.toEqual(['b', 'c']);
    });

    it('não devolve nada com limite zero', async () => {
      await repository.save({ id: 'a', name: 'um' });

      await expect(ids(0, 0)).resolves.toEqual([]);
    });

    it('apaga uma vez só', async () => {
      await repository.save({ id: 'a', name: 'um' });

      await expect(repository.delete('a')).resolves.toBe(true);
      await expect(repository.delete('a')).resolves.toBe(false);
    });
  });
}
