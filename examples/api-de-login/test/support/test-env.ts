/** Sempre os serviços de teste: estes valores vencem os do .env. */
export const testEnv = {
  DB_TYPE: 'postgres',
  POSTGRES_HOST: '127.0.0.1',
  POSTGRES_PORT: '5433',
  POSTGRES_USER: 'test',
  POSTGRES_PASSWORD: 'test',
  POSTGRES_DB: 'test',
  POSTGRES_SSL: 'false',
  REDIS_URL: 'redis://127.0.0.1:6380',
  JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
};
