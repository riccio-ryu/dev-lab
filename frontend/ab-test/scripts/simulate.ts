// 진짜 전환율을 A 10%, B 12%로 정해 두고 가상의 방문자로 실험을 여러 번 돌린다.
// 「B가 실제로 더 좋은데도」 표본이 적으면 결과가 얼마나 흔들리는지 본다.
import { conversionRate, zTest } from '../src/lib/stats'

const TRUE_RATE = { A: 0.1, B: 0.12 }
const SIZES = [100, 1000, 10000] // 그룹당 방문자
const RUNS = 1000 // 크기마다 실험을 몇 번 돌릴지

// 시드 고정 난수(mulberry32). Math.random()은 돌릴 때마다 표가 달라져서 결과를 비교·기록하기 어렵다
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const random = mulberry32(42)

// 방문자 n명 중 rate 확률로 클릭한 사람 수
function simulateClicks(n: number, rate: number): number {
  let clicks = 0
  for (let i = 0; i < n; i++) if (random() < rate) clicks++
  return clicks
}

const percent = (count: number) => `${((count / RUNS) * 100).toFixed(1)}%`

console.log(`진짜 전환율 A ${TRUE_RATE.A * 100}%, B ${TRUE_RATE.B * 100}% · 크기마다 ${RUNS}번 실험 · 시드 42\n`)
console.log('| 그룹당 방문자 | B가 높게 나온 비율 | A가 높게 나온 비율 | p < 0.05 비율 |')
console.log('| --- | --- | --- | --- |')

for (const n of SIZES) {
  let bHigher = 0
  let aHigher = 0
  let significant = 0
  for (let run = 0; run < RUNS; run++) {
    const a = { exposures: n, clicks: simulateClicks(n, TRUE_RATE.A) }
    const b = { exposures: n, clicks: simulateClicks(n, TRUE_RATE.B) }
    const rateA = conversionRate(a.clicks, a.exposures)
    const rateB = conversionRate(b.clicks, b.exposures)
    if (rateB > rateA) bHigher++
    else if (rateA > rateB) aHigher++ // 같으면 어느 쪽에도 넣지 않는다
    if (zTest(a, b).p < 0.05) significant++
  }
  console.log(`| ${n.toLocaleString()}명 | ${percent(bHigher)} | ${percent(aHigher)} | ${percent(significant)} |`)
}
