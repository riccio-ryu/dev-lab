import type { CardNetwork } from '../card/fakeCard.ts'
import type { Pool } from '../db.ts'
import type { ApiResult } from '../http/errors.ts'

export type CardOptions = { delayMs?: number; decline?: boolean; fail?: boolean }

// ✍️ Task 4: 결제 승인. READY → IN_PROGRESS(짧게 커밋) → 트랜잭션 밖에서 카드사 호출 → APPROVED / ABORTED
export async function confirmPayment(
  pool: Pool,
  card: CardNetwork,
  input: { paymentKey: string; orderId: string; amount: number },
  cardOpts: CardOptions,
): Promise<ApiResult> {
  void pool, card, input, cardOpts
  throw new Error('TODO: ✍️ confirmPayment')
}
