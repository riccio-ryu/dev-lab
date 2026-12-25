import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// 로컬은 .env에서, CI는 워크플로의 env에서 DATABASE_URL_TEST를 받는다
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/globalSetup.ts'],
    // 테스트 파일들이 같은 DB를 TRUNCATE하므로 동시에 돌리지 않는다
    fileParallelism: false,
  },
})
