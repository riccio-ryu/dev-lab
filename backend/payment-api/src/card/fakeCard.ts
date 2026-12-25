// 가짜 카드사. 승인 요청 상황(거절, 장애, 지연)을 요청 헤더로 만든다.
export type CardRequest = { amount: number; delayMs?: number; decline?: boolean; fail?: boolean }
export type CardResult = { ok: true; approvedAt: Date } | { ok: false; code: 'CARD_DECLINED' }
export type CardNetwork = { approve(req: CardRequest): Promise<CardResult>; calls: number }

export function createFakeCard(): CardNetwork {
  const card: CardNetwork = {
    calls: 0,
    async approve(req) {
      card.calls += 1
      if (req.delayMs) await new Promise((resolve) => setTimeout(resolve, req.delayMs))
      if (req.fail) throw new Error('card network error')
      if (req.decline) return { ok: false, code: 'CARD_DECLINED' }
      return { ok: true, approvedAt: new Date() }
    },
  }
  return card
}
