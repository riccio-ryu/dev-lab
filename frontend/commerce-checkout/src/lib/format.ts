// build-tools/pnpm-turborepo-vitest/packages/utils의 formatPrice를 복사했다.
// 거기서 미뤄 둔 버그(-0.4 → "-0원")는 여기서 고쳤다: Math.round(-0.4)는 -0이고, -0 || 0은 0이다.
export function formatPrice(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new TypeError(`가격은 유한한 숫자여야 합니다: ${amount}`)
  }
  return (Math.round(amount) || 0).toLocaleString('ko-KR') + '원'
}
