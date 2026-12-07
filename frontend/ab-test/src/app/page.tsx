import Link from 'next/link'

export default function Home() {
  return (
    <main>
      <h1>A/B 테스트 실험</h1>
      <ul>
        <li>
          <Link href="/server">/server</Link>: 요청 단계(proxy.ts)에서 그룹을 정한다
        </li>
        <li>
          <Link href="/client">/client</Link>: 화면을 그린 뒤 useEffect에서 그룹을 정한다
        </li>
      </ul>
    </main>
  )
}
