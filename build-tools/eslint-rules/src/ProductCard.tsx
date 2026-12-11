// 규칙을 모두 지키는 예제. npm run lint에서 에러가 0이어야 한다.
import { useState } from 'react'
import { formatPrice } from './price'

type Props = {
  name: string
  price: number
  imageUrl: string
}

export function ProductCard({ name, price, imageUrl }: Props) {
  const [quantity, setQuantity] = useState(1)

  return (
    <article>
      <img src={imageUrl} alt={name} />
      <h2>{name}</h2>
      <p>{formatPrice(price * quantity)}</p>
      <button type="button" onClick={() => setQuantity((q) => q + 1)}>
        수량 늘리기
      </button>
    </article>
  )
}
