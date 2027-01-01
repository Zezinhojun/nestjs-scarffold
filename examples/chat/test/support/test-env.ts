/** Sempre os serviços de teste: estes valores vencem os do .env. */
export const testEnv = {
  DB_TYPE: 'postgres',
  POSTGRES_HOST: '127.0.0.1',
  POSTGRES_PORT: '5435',
  POSTGRES_USER: 'test',
  POSTGRES_PASSWORD: 'test',
  POSTGRES_DB: 'test',
  POSTGRES_SSL: 'false',
  REDIS_URL: 'redis://127.0.0.1:6382',
  // Os testes trocam a identidade por uma falsa; este endereço não é chamado.
  AUTH_URL: 'http://127.0.0.1:1',
};
