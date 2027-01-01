import { DevMailer } from './dev.mailer.js';

describe('DevMailer', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('não sobe em produção: o token iria para o log', () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(() => new DevMailer()).toThrow(/produção/);
  });
});
