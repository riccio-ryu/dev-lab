// 주문 상태를 switch와 ts-pattern으로 각각 처리하고,
// 상태를 하나 늘렸을 때 어느 쪽이 컴파일 에러로 알려 주는지 비교한다.
import { match } from 'ts-pattern'

export type OrderStatus =
  | { type: 'pending' } // 결제대기
  | { type: 'paid'; paidAt: string } // 결제완료
  | { type: 'shipping'; trackingNo: string } // 배송중
  | { type: 'canceled'; reason: string } // 취소

// ✍️ 1. switch로 상태마다 안내 문구를 돌려준다
export function labelBySwitch(status: OrderStatus): string {
  // TODO
}

// ✍️ 2. 같은 일을 match().with().exhaustive()로 한다
export function labelByMatch(status: OrderStatus): string {
  // TODO
}

const samples: OrderStatus[] = [
  { type: 'pending' },
  { type: 'paid', paidAt: '2026-12-01' },
  { type: 'shipping', trackingNo: '1234-5678' },
  { type: 'canceled', reason: '단순 변심' },
]

for (const status of samples) {
  console.log(labelBySwitch(status), '/', labelByMatch(status))
}
