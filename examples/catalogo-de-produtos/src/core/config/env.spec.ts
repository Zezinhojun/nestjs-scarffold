import { validateEnv } from './env.js';

describe('validateEnv', () => {
  it.each(['mongodb://h/db', 'mongodb+srv://h/db'])('aceita %s', (uri) => {
    expect(validateEnv({ MONGODB_URI: uri }).MONGODB_URI).toBe(uri);
  });

  it.each([{}, { MONGODB_URI: '' }, { MONGODB_URI: 'postgres://x' }])('recusa %o', (raw) => {
    expect(() => validateEnv(raw)).toThrow(/MONGODB_URI/);
  });
});
