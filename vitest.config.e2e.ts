import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Sempre o banco de teste: estes valores vencem os do .env.
    env: { MONGODB_URI: 'mongodb://127.0.0.1:27018/catalogo_test' },
    // Um banco só: os arquivos não podem rodar ao mesmo tempo.
    fileParallelism: false,
  },
});
