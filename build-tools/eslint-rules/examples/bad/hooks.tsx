// 걸려야 하는 룰
// - react-hooks/rules-of-hooks: 조건문 안에서 훅 호출
// - react-hooks/exhaustive-deps: useEffect 의존성 배열에 userId 빠짐
import { useEffect, useState } from 'react'

export function Profile({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  if (isAdmin) {
    const [badge] = useState('관리자')
    console.info(badge)
  }

  const [name, setName] = useState('')

  useEffect(() => {
    fetch(`/api/users/${userId}`)
      .then((res) => res.json())
      .then((user: { name: string }) => setName(user.name))
  }, [])

  return <p>{name}</p>
}
