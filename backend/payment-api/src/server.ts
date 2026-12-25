import { createApp } from './app.ts'
import { createPool } from './db.ts'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL이 없습니다. .env.example을 .env로 복사하세요')

const port = Number(process.env.PORT ?? 3000)
const app = createApp({ pool: createPool(url) })
app.listen(port, () => console.log(`payment-api: http://localhost:${port}`))
