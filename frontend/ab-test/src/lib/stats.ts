// A/B 결과가 「진짜 차이」인지 「우연」인지 숫자로 판단하는 계산 함수들.
// 앱(/api/events)이 아니라 analyze·simulate 스크립트가 쓴다.

type Group = { exposures: number; clicks: number }

// ✍️ 전환율 = 클릭 ÷ 노출 (0~1). 예: 100명이 보고 12명이 누르면 0.12
export function conversionRate(clicks: number, exposures: number): number {
  // 아무도 안 봤으면 0 ÷ 0 = NaN이 된다. 화면·표에 NaN이 찍히지 않게 0으로 돌려준다
  if (exposures === 0) return 0
  return clicks / exposures
}

// ✍️ 표준정규분포 누적확률 Φ(x): 평균 0, 표준편차 1인 종 모양 분포에서 x보다 작은 값이 나올 확률.
//   예: Φ(0) = 0.5(딱 절반), Φ(1.96) ≈ 0.975
//   JS에는 Φ가 없어서 erf로 만든다: Φ(x) = 0.5 × (1 + erf(x / √2))
function normalCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2))
}

// ✍️ 오차 함수 erf의 근사식 (Abramowitz–Stegun 7.1.26, 오차 1.5×10⁻⁷ 이하).
//   정규분포 넓이를 정확히 구하는 식은 없어서, 수학 책에 실린 근사식을 그대로 옮긴다. 상수는 외울 필요 없다.
//   t = 1 / (1 + 0.3275911 × x)
//   erf(x) ≈ 1 − (a1·t + a2·t² + a3·t³ + a4·t⁴ + a5·t⁵) × e^(−x²)
//   a1 = 0.254829592, a2 = −0.284496736, a3 = 1.421413741, a4 = −1.453152027, a5 = 1.061405429
function erf(x: number): number {
  // 근사식은 x ≥ 0에서만 맞다. erf는 좌우 대칭(erf(−x) = −erf(x))이라 양수로 계산하고 부호만 붙인다
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)

  const t = 1 / (1 + 0.3275911 * ax)
  // a1·t + a2·t² + a3·t³ + a4·t⁴ + a5·t⁵ (a2·a4가 음수라 빼기로 썼다)
  const poly =
    0.254829592 * t - 0.284496736 * t ** 2 + 1.421413741 * t ** 3 - 1.453152027 * t ** 4 + 1.061405429 * t ** 5

  const y = 1 - poly * Math.exp(-ax * ax) // Math.exp(n) = e의 n제곱
  return sign * y
}

// ✍️ 두 비율 z-검정 (양측). 「A와 B의 전환율이 사실 같다」고 가정했을 때, 지금만큼 차이가 날 확률(p)을 구한다.
//   p < 0.05면 보통 「우연이라 보기 어렵다 = 진짜 차이」로 판단한다.
//
//   1) 합친 비율 p̂ = (cA + cB) / (nA + nB)        ← 「둘이 같다」고 보고 두 그룹을 합친 전환율
//   2) 표준오차 se = √(p̂ × (1 − p̂) × (1/nA + 1/nB)) ← 그 가정에서 우연히 생길 수 있는 차이의 크기. 사람이 많을수록 작다
//   3) z = (rB − rA) / se                           ← 실제 차이가 우연한 차이의 몇 배인가. B가 높으면 양수
//   4) p = 2 × (1 − Φ(|z|))                         ← 양측: B가 높은 쪽·낮은 쪽 꼬리를 모두 더해서 ×2
//
//   예: 10% vs 12%, 그룹당 100명 → z 0.45, p 0.65 (우연일 수 있다)
//                    그룹당 10,000명 → z 4.52, p 0.000006 (진짜 차이)
export function zTest(a: Group, b: Group): { z: number; p: number } {
  // 한쪽이라도 노출이 0명이면 비교할 데이터가 없다 → 「차이를 알 수 없음」(z 0, p 1)
  //   이 줄이 없으면 NaN이 된다:
  //   - 둘 다 0명: p̂ = 0 ÷ 0 = NaN
  //   - 한쪽만 0명: 1 ÷ 0 = Infinity, p̂가 0이면 0 × Infinity = NaN
  //   NaN === 0은 false라서 아래 `se === 0` 검사로는 못 잡는다. 그래서 맨 위에서 먼저 막는다.
  //   (예: /server만 들어가 보고 /client는 안 가면 client-button 실험이 0명 vs 0명이다)
  if (a.exposures === 0 || b.exposures === 0) return { z: 0, p: 1 }

  const rA = conversionRate(a.clicks, a.exposures)
  const rB = conversionRate(b.clicks, b.exposures)

  // 1) 합친 비율
  const pooled = (a.clicks + b.clicks) / (a.exposures + b.exposures)

  // 2) 표준오차
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.exposures + 1 / b.exposures))

  // 둘 다 0%거나 둘 다 100%면 p̂(1 − p̂) = 0이라 se가 0 → z를 구할 때 0으로 나누게 되므로 먼저 돌려준다
  if (se === 0) return { z: 0, p: 1 }

  // 3) z, 4) p
  const z = (rB - rA) / se
  const p = 2 * (1 - normalCdf(Math.abs(z)))
  return { z, p }
}
