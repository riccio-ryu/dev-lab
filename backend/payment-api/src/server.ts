import { createApp } from './app.ts'
import { createPool } from './db.ts'
import { createLogger } from './logger.ts'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL이 없습니다. .env.example을 .env로 복사하세요')

const port = Number(process.env.PORT ?? 3000)
const logger = createLogger()
const app = createApp({ pool: createPool(url), logger })
// 시작 메시지도 JSON으로 → 모든 줄을 Loki에서 | json으로 읽을 수 있다
app.listen(port, () => logger.info({ port }, 'payment-api started'))
