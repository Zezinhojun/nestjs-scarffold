import { validateAuthConfig } from './auth.config.js';

const valid = { JWT_SECRET: 'x'.repeat(32), REDIS_URL: 'redis://h:6379', DB_TYPE: 'postgres' };

describe('validateAuthConfig', () => {
  it('aceita uma configuração completa', () => {
    expect(validateAuthConfig(valid)).toMatchObject(valid);
  });

  it.each([
    [{ JWT_SECRET: undefined }, /JWT_SECRET/],
    [{ JWT_SECRET: 'x'.repeat(31) }, /JWT_SECRET/],
    [{ REDIS_URL: '' }, /REDIS_URL/],
    [{ REDIS_URL: 'http://h' }, /REDIS_URL/],
    // Sem PostgreSQL, o cadastro repetido daria 500 e revelaria o e-mail.
    [{ DB_TYPE: 'sqlite' }, /DB_TYPE/],
    [{ DB_TYPE: undefined }, /DB_TYPE/],
  ])('recusa %o', (override, field) => {
    expect(() => validateAuthConfig({ ...valid, ...override })).toThrow(field);
  });
});
