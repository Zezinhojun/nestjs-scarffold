import { Test } from '@nestjs/testing';

describe('Configuração (e2e)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('não sobe com configuração inválida', async () => {
    vi.stubEnv('DB_TYPE', 'mysql');

    // Import dinâmico: a validação roda ao carregar o módulo.
    await expect(async () => {
      const { AppModule } = await import('./../src/app.module.js');
      await Test.createTestingModule({ imports: [AppModule] }).compile();
    }).rejects.toThrow(/DB_TYPE/);
  });
});
