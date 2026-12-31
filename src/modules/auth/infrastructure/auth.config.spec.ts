import { validateAuthConfig } from './auth.config.js';

const valid = { JWT_SECRET: 'x'.repeat(32), REDIS_URL: 'redis://h:6379' };

describe('validateAuthConfig', () => {
  it('aceita uma configuração completa', () => {
    expect(validateAuthConfig(valid)).toMatchObject(valid);
  });

  it.each([
    [{ JWT_SECRET: undefined }, /JWT_SECRET/],
    [{ JWT_SECRET: 'x'.repeat(31) }, /JWT_SECRET/],
    [{ REDIS_URL: '' }, /REDIS_URL/],
    [{ REDIS_URL: 'http://h' }, /REDIS_URL/],
  ])('recusa %o', (override, field) => {
    expect(() => validateAuthConfig({ ...valid, ...override })).toThrow(field);
  });
});
