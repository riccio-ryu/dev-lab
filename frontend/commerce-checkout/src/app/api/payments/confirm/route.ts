import { confirmPayment, type ConfirmInput } from '@/server/orders'
import { requireIdempotencyKey, respond } from '@/server/respond'
import { getStore } from '@/server/store'

// ?scenario=timeout 이면 승인을 10초 늦춘다. 화면은 5초에 포기하고 주문 상태를 조회한다.
const TIMEOUT_SCENARIO_DELAY_MS = 10_000

export async function POST(request: Request) {
  const key = requireIdempotencyKey(request)
  if (key instanceof Response) return key
  const input = (await request.json()) as ConfirmInput
  const scenario = new URL(request.url).searchParams.get('scenario')
  const delayMs = scenario === 'timeout' ? TIMEOUT_SCENARIO_DELAY_MS : 0
  return respond(() => confirmPayment(getStore(), key, input, { delayMs }))
}
