import Link from 'next/link'

export default function Home() {
  return (
    <main>
      <h1>커머스 주문서 실험</h1>
      <p>
        <Link href="/cart">장바구니로 →</Link>
      </p>
    </main>
  )
}
