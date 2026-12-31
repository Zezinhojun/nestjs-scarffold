import { Test } from '@nestjs/testing';

describe('Configuração (e2e)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('não sobe com configuração inválida', async () => {
    vi.stubEnv('MONGODB_URI', 'postgres://x');

    // Import dinâmico: a validação roda ao carregar o módulo.
    await expect(async () => {
      const { CoreModule } = await import('./../src/core/core.module.js');
      await Test.createTestingModule({ imports: [CoreModule] }).compile();
    }).rejects.toThrow(/MONGODB_URI/);
  });
});
