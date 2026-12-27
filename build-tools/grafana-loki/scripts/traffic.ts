// payment-api에 결제 트래픽을 계속 보낸다. 로그가 Loki로 쌓이고 Grafana에서 본다.
//   npm run traffic                       평소 트래픽 (Ctrl+C로 끔)
//   npm run traffic -- --incident         처음 120초 동안 카드사 장애·지연을 늘렸다가 평소로
//   INCIDENT_SECONDS=15 npm run traffic -- --incident
const BASE = process.env.BASE_URL ?? 'http://localhost:4000'
const FLOWS_PER_SECOND = 5
const INCIDENT = process.argv.includes('--incident')
const INCIDENT_MS = Number(process.env.INCIDENT_SECONDS ?? 120) * 1000
const startedAt = Date.now()

const counts = new Map<string, number>() // "POST /confirm 502" → 개수
let failures = 0

const chance = (p: number) => Math.random() < p
const between = (min: number, max: number) => Math.floor(min + Math.random() * (max - min))
const inIncident = () => INCIDENT && Date.now() - startedAt < INCIDENT_MS

async function call(name: string, path: string, body: unknown, headers: Record<string, string> = {}) {
  try {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    const key = `${name} ${res.status}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
    return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null }
  } catch {
    failures += 1
    return { status: 0, body: null }
  }
}

// 결제 한 건: 생성 → 승인 → (가끔) 취소. 비율에 따라 거절·지연·잘못된 요청을 섞는다
async function flow() {
  const orderId = `traffic_${crypto.randomUUID()}`
  const amount = between(1, 100) * 1000
  const created = await call('create', '/v1/payments', { orderId, orderName: '트래픽 상품', amount })
  const paymentKey = created.body?.paymentKey as string | undefined
  if (!paymentKey) return

  const card: Record<string, string> = {}
  if (inIncident()) {
    // 장애: 카드사 오류 30%, 2~3초 지연 30%
    if (chance(0.3)) card['X-Fake-Card'] = 'fail'
    else if (chance(0.43)) card['X-Fake-Card-Delay'] = String(between(2000, 3000))
  } else {
    if (chance(0.05)) card['X-Fake-Card'] = 'decline'
    else if (chance(0.1)) card['X-Fake-Card-Delay'] = String(between(500, 1500))
  }

  const confirmKey = `confirm_${paymentKey}`
  const sentAmount = chance(0.02) ? amount + 1 : amount // 금액 불일치 2%
  const confirmed = await call('confirm', '/v1/payments/confirm', { paymentKey, orderId, amount: sentAmount }, {
    'Idempotency-Key': confirmKey,
    ...card,
  })
  if (confirmed.status !== 200) return

  // 같은 키로 한 번 더 (저장된 응답을 돌려받는다) 3%
  if (chance(0.03))
    await call('confirm', '/v1/payments/confirm', { paymentKey, orderId, amount }, { 'Idempotency-Key': confirmKey })

  // 취소: 잔액 초과 3%, 부분 취소 30%
  const cancelPath = `/v1/payments/${paymentKey}/cancel`
  if (chance(0.03))
    await call('cancel', cancelPath, { cancelAmount: amount * 2, reason: '초과' }, { 'Idempotency-Key': `over_${paymentKey}` })
  else if (chance(0.3))
    await call('cancel', cancelPath, { cancelAmount: amount / 2, reason: '부분 취소' }, { 'Idempotency-Key': `cancel_${paymentKey}` })
}

function report(title: string) {
  const rows = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}: ${n}`)
  const phase = INCIDENT ? (inIncident() ? ' [장애 중]' : ' [평소]') : ''
  console.log(`\n${title}${phase} (${Math.round((Date.now() - startedAt) / 1000)}초)`)
  console.log('  ' + rows.join(' · ') + (failures ? ` · 연결 실패: ${failures}` : ''))
}

console.log(`트래픽 시작 → ${BASE} (초당 ${FLOWS_PER_SECOND}건${INCIDENT ? `, 처음 ${INCIDENT_MS / 1000}초 장애` : ''}). Ctrl+C로 끈다.`)
const timer = setInterval(() => void flow(), 1000 / FLOWS_PER_SECOND)
const reporter = setInterval(() => report('지금까지'), 10_000)
let incidentEnded = false
const watch = setInterval(() => {
  if (INCIDENT && !incidentEnded && !inIncident()) {
    incidentEnded = true
    console.log('\n장애 끝 → 평소 트래픽으로')
  }
}, 500)

process.on('SIGINT', () => {
  clearInterval(timer)
  clearInterval(reporter)
  clearInterval(watch)
  report('종료')
  process.exit(0)
})
