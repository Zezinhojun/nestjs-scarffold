import { UserRepository } from '../../src/modules/auth/domain/user.repository.js';

export function userRepositoryContract(name: string, create: () => Promise<UserRepository>): void {
  describe(`contrato de usuários: ${name}`, () => {
    let repository: UserRepository;

    beforeEach(async () => {
      repository = await create();
    });

    it('não insere o mesmo e-mail duas vezes, nem ao mesmo tempo', async () => {
      const results = await Promise.all(
        ['1', '2'].map((id) =>
          repository.insert({ id, email: 'a@b.com', passwordHash: 'h', emailConfirmed: false }),
        ),
      );

      expect(results.sort()).toEqual([false, true]);
      await expect(repository.findByEmail('a@b.com')).resolves.toMatchObject({ email: 'a@b.com' });
      await expect(repository.findByEmail('x@b.com')).resolves.toBeNull();
    });

    it('grava o que foi inserido', async () => {
      const user = { id: '1', email: 'a@b.com', passwordHash: 'h', emailConfirmed: false };

      await expect(repository.insert(user)).resolves.toBe(true);
      await expect(repository.findById('1')).resolves.toEqual(user);
    });

    it('confirma o e-mail e troca a senha sem mexer no resto', async () => {
      const user = { id: '1', email: 'a@b.com', passwordHash: 'h', emailConfirmed: false };
      const other = { ...user, id: '2', email: 'c@d.com' };
      await repository.insert(user);
      await repository.insert(other);

      await repository.confirmEmail('1');
      await expect(repository.findById('1')).resolves.toEqual({ ...user, emailConfirmed: true });

      await repository.setPassword('2', 'novo');
      await expect(repository.findById('2')).resolves.toEqual({
        ...other,
        passwordHash: 'novo',
        emailConfirmed: true,
      });
    });
  });
}
