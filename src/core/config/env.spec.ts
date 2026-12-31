import { validateEnv } from './env.js';

const postgres = {
  DB_TYPE: 'postgres',
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'u',
  POSTGRES_PASSWORD: 'p',
  POSTGRES_DB: 'd',
};

describe('validateEnv', () => {
  it('usa sqlite por padrão', () => {
    expect(validateEnv({})).toMatchObject({
      DB_TYPE: 'sqlite',
      DB_SQLITE_PATH: 'data/app.sqlite',
    });
  });

  it('trata variável vazia como ausente', () => {
    expect(validateEnv({ DB_TYPE: '', DB_SQLITE_PATH: '' })).toMatchObject({
      DB_TYPE: 'sqlite',
      DB_SQLITE_PATH: 'data/app.sqlite',
    });
  });

  it('recusa um banco desconhecido', () => {
    expect(() => validateEnv({ DB_TYPE: 'mysql' })).toThrow(/DB_TYPE/);
  });

  it('exige os dados de conexão do postgres', () => {
    expect(() => validateEnv({ DB_TYPE: 'postgres' })).toThrow(
      /POSTGRES_HOST[\s\S]*POSTGRES_PASSWORD/,
    );
  });

  it('converte a porta do postgres para número', () => {
    expect(validateEnv(postgres).POSTGRES_PORT).toBe(5432);
  });
});
