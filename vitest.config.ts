import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['server/**/*.test.ts'],
    env: { DB_PATH: ':memory:' },
  },
})
