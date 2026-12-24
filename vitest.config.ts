import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['{server,web}/**/*.test.ts'],
    env: { DB_PATH: ':memory:' },
  },
})
