// pnpm-turborepo-vitest/packages/utils/src/price.ts에서 복사.
// 이 함수 자신이 `+ '원'`을 쓰기 때문에 커스텀 룰 no-raw-price-format의 예외(allowIn)가 필요하다.
export function formatPrice(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new TypeError(`가격은 유한한 숫자여야 합니다: ${amount}`)
  }
  return Math.round(amount).toLocaleString('ko-KR') + '원'
}
