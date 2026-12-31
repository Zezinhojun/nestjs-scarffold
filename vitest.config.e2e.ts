import { defineConfig } from 'vitest/config';

import { testEnv } from './test/support/test-env.js';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    env: testEnv,
    globalSetup: './test/support/global-setup.ts',
    // Um banco e um Redis só: os arquivos não podem rodar ao mesmo tempo.
    fileParallelism: false,
  },
});
