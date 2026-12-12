// 걸려야 하는 룰
// - lab/no-raw-price-format: 금액 문자열을 직접 만들었다 (formatPrice를 써야 함)
export function Receipt({ price, total, count }: { price: number; total: number; count: number }) {
  return (
    <ul>
      <li>{`${price}원`}</li>
      <li>{price.toLocaleString() + '원'}</li>
      <li>{`총 ${total}원`}</li>
      <li>{'합계: ' + total + '원'}</li>
      {/* 아래는 걸리면 안 된다: 식 바로 뒤가 '원'이 아님 */}
      <li>{`${count}개 / 1,000원`}</li>
    </ul>
  )
}
