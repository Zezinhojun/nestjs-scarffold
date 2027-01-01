import { hashPassword, verifyPassword } from './password.js';

describe('senha', () => {
  it('confere a senha certa e recusa a errada', async () => {
    const stored = await hashPassword('uma senha longa');

    expect(stored).toMatch(/^argon2id\$19456\$2\$1\$/);
    expect(stored).not.toContain('uma senha longa');
    await expect(verifyPassword('uma senha longa', stored)).resolves.toBe(true);
    await expect(verifyPassword('outra senha longa', stored)).resolves.toBe(false);
  });

  it('usa um sal diferente a cada vez', async () => {
    expect(await hashPassword('a'.repeat(12))).not.toBe(await hashPassword('a'.repeat(12)));
  });
});
