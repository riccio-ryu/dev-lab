import { ensureDatabase, migrate } from '../scripts/migrate.ts'

// 테스트 전에 한 번: 테스트 DB가 없으면 만들고 마이그레이션을 적용한다
export default async function setup() {
  const url = process.env.DATABASE_URL_TEST
  if (!url) throw new Error('DATABASE_URL_TEST가 없습니다 (.env 또는 CI env)')
  await ensureDatabase(url)
  await migrate(url)
}
