import type { Variant } from './events'

// ✍️ 같은 방문자·실험이면 항상 같은 그룹을 돌려준다.
// `${visitorId}:${experiment}` 문자열을 FNV-1a(32비트)로 해시하고, 100으로 나눈 나머지가 50 미만이면 'A'.
// Math.random()을 쓰면 새로고침할 때마다 그룹이 바뀌므로 쓰지 않는다.
// 실험 이름을 키에 넣어서, 실험마다 같은 사람이라도 그룹이 따로 정해지게 한다.
export function assignVariant(visitorId: string, experiment: string): Variant {
  const key = `${visitorId}:${experiment}`
  // FNV-1a 32비트 표준 시작값(offset basis). 바꾸면 FNV-1a가 아니다.
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) {
    // ① 섞기: 지금 글자의 비트를 XOR로 해시에 넣는다. 글자 하나만 달라도 결과가 달라진다.
    hash ^= key.charCodeAt(i)
    // ② 퍼뜨리기: FNV 소수(16777619 = 2^24 + 2^8 + 0x93)를 곱해 아래 비트 변화를 위쪽 비트로 번지게 한다.
    // ❌ 1차 실패: `hash *= 16777619`
    //    32비트 값(~2^32) × 2^24 ≈ 2^56인데, JS number는 2^53까지만 정확하다.
    //    넘치면 아래 비트가 반올림돼 0이 되고 짝수만 남는다 → 10,000명 중 9,373명(93.7%)이 A.
    // hash *= 16777619
    // ✅ Math.imul은 32비트 정수 곱셈이라 넘친 위쪽은 버리고 아래 비트를 정확히 남긴다.
    hash = Math.imul(hash, 16777619)
  }
  // ③ hash >>> 0: Math.imul 결과는 음수일 수 있어 0 이상 32비트 정수로 바꾼다.
  // ❌ 2차 실패: 짝/홀(% 2)로 나누기
  //    홀수를 곱해도 맨 아래 비트(짝/홀)는 바뀌지 않는다(홀×홀=홀, 짝×홀=짝).
  //    그래서 짝/홀은 「글자들의 짝/홀을 XOR한 값」으로만 정해진다.
  //    'server-button'과 'client-button'은 그 값이 같아서, 1,000명 모두 두 실험에서 같은 그룹이 됐다.
  //    (실험끼리 그룹이 묶이면 한 실험의 효과가 다른 실험 결과에 섞인다.)
  // return hash % 2 === 0 ? 'A' : 'B'
  // return (hash >>> 0) % 2 === 0 ? 'A' : 'B'
  // ✅ 0~99 구간으로 나누면 위쪽 비트까지 반영된다. 비율을 바꿀 때도 `< 90`(A 90%)처럼 고치면 된다.
  return (hash >>> 0) % 100 < 50 ? 'A' : 'B'
}

// 쿠키 값이 조작됐거나 없으면 null → 호출하는 쪽에서 다시 정한다
export function readVariant(value: string | undefined): Variant | null {
  return value === 'A' || value === 'B' ? value : null
}

export function newVisitorId(): string {
  return crypto.randomUUID()
}
