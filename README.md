# 🧪 dev-lab

프론트엔드 · 백엔드 · 데이터 · 빌드 도구 등을 직접 실험하고 공부하는 개인 실험실입니다.
각 폴더는 **독립적으로 실행**되며, 폴더마다 README에 목적과 결과, 배운 점을 기록합니다.

- 끝난 실험은 아래 **실험 목록**에 있습니다.
- 진행 중이거나 앞으로 할 주제는 [🗺️ ROADMAP.md](./ROADMAP.md)에 있습니다.

## 📝 실험 목록

| 기간 | 분류 | 실험 | 한 줄 요약 |
| --- | --- | --- | --- |
| 2026-12-26 ~ 12-27 | build-tools | [grafana-loki](./build-tools/grafana-loki) | payment-api의 JSON 요청 로그를 Alloy → Loki로 모으기, 레이블 vs 본문, LogQL 로그·지표 쿼리, 대시보드·알림을 화면에서 만들어 파일로(provisioning), 카드사 장애를 흘려 알림 Firing 확인 |
| 2026-12-26 | backend | [payment-api](./backend/payment-api) | 가짜 PG사 결제 API(생성·승인·부분/전체 취소·조회·기간 검색), 멱등성 키를 DB 유니크 제약으로, 행 잠금으로 동시 취소 막기, 카드사 지연과 트랜잭션, 결제 100만 건 EXPLAIN·인덱스·cursor, 실제 DB 통합 테스트 + CI |
| 2026-12-23 ~ 12-25 | frontend | [commerce-checkout](./frontend/commerce-checkout) | 장바구니 → 주문서 → 가짜 PG 결제창 → 승인, 쿠폰·포인트·배송비 금액 계산과 테스트, 멱등성 키로 더블 클릭·새로고침·동시 요청 막기, 타임아웃 뒤 상태 조회, TanStack Query 낙관적 업데이트 |
| 2026-12-17 ~ 12-21 | frontend | [sentry](./frontend/sentry) | Next 16에 `@sentry/nextjs` 연결, 브라우저·서버 에러 네 종류 수집 경로, 소스맵 전후 비교, fingerprint로 이슈 묶기, tunnel, 알림 규칙 |
| 2026-12-11 ~ 12-12 | build-tools | [eslint-rules](./build-tools/eslint-rules) | flat config에 플러그인 4개, `no-restricted-imports`로 팀 규칙, AST 커스텀 룰 + RuleTester, 같은 위반 예제로 ESLint·Oxlint·Biome·Prettier 비교, 폴더 전용 CI |
| 2026-12-06 ~ 12-07 | frontend | [ab-test](./frontend/ab-test) | 쿠키·해시로 A/B 그룹 고정, proxy.ts(서버) vs useEffect(클라이언트) 깜빡임 비교, 전환율·z-검정, 표본 크기 시뮬레이션 |
| 2026-12-01 ~ 12-06 | frontend | [ts-pattern-es-toolkit](./frontend/ts-pattern-es-toolkit) | ts-pattern `.exhaustive()`로 빠진 분기를 컴파일 에러로 잡기, es-toolkit과 lodash의 쓰는 법·타입·번들 크기 비교 |
| 2026-11-27 ~ 11-28 | frontend | [jest](./frontend/jest) | Vitest로 쓴 테스트를 Jest·babel-jest로 옮기고, `jest.mock`으로 API 모킹 |
| 2026-11-19 ~ 11-29 | build-tools | [pnpm-turborepo-vitest](./build-tools/pnpm-turborepo-vitest) | pnpm + Turborepo 모노레포, Vitest·Testing Library 테스트, GitHub Actions 품질 게이트, ui 패키지 Storybook |
| 2026-10-26 ~ 11-19 | frontend | [next-10-to-14](./frontend/next-10-to-14) | Next 10 → 14 버전업 (Pages 유지 → App Router 이전) |

**바로 가기**

- [grafana-loki 실험](./build-tools/grafana-loki): 장애 중 분당 502 최고 73 · p95 약 700ms → 2,700ms, 알림은 장애 시작부터 약 1분 30초 뒤 Firing, 15분 합계로는 장애 코드가 3위 밖이라 분당 그래프로 봐야 함, `by (route)` 없으면 500 series 에러
- [payment-api 실험](./backend/payment-api): 잠금 없는 동시 취소는 에러 없이 환불 60,000원, CHECK 제약만 있으면 이력이 반쯤 남음, 트랜잭션 잡고 카드사 기다리면 상관없는 조회도 5.5초, 인덱스로 63ms → 0.07ms, OFFSET 100,000 vs cursor 약 2,000배
- [commerce-checkout 실험](./frontend/commerce-checkout): 손으로 계산한 기대값이 틀린 곳(할인 후 배송비, 정률 할인 범위), `Math.max`가 가린 포인트 버그, StrictMode에서 승인이 두 번 나가도 한 번만 처리, 주소창 금액을 믿으면 안 되는 이유
- [sentry 실험](./frontend/sentry): 소스맵이 빠지면 같은 에러가 새 이슈로 쪼개짐, 인라인 + 같은 코드 줄이라 다른 함수의 에러가 한 이슈로 묶임 → fingerprint로 나누기, 마법사가 넣은 deprecated 설정 2개
- [eslint-rules 실험](./build-tools/eslint-rules): 금액 문자열을 막는 커스텀 룰(fix 대신 suggestion, `formatPrice` 예외, 오탐), Oxlint는 룰 파일을 그대로 돌리고 Biome은 GritQL로 다시 써야 함, ESLint 853ms vs Oxlint 116ms vs Biome 60ms
- [ab-test 실험](./frontend/ab-test): 해시 그룹 나누기에서 틀린 두 가지(정밀도, 짝/홀), 서버·클라이언트 분기의 깜빡임, NaN이 생기는 곳, 100명이면 3번 중 1번은 A가 이긴 것처럼 보이는 시뮬레이션
- [ts-pattern-es-toolkit 실험](./frontend/ts-pattern-es-toolkit): switch와 ts-pattern이 빠진 분기를 잡는 조건, groupBy·pick의 인자와 타입 차이, debounce 실행 횟수, 번들 크기(lodash 72 KB vs es-toolkit 0.7 KB)
- [jest 실험](./frontend/jest): Vitest에는 없던 설정 3가지(Babel 변환, 타입 검사, CSS import), mock 기록이 테스트 사이에 남는 문제, 속도 비교
- [pnpm-turborepo-vitest 실험](./build-tools/pnpm-turborepo-vitest): workspace 연결, turbo 캐시 측정, 테스트 21개, 머지가 막히는 CI, Storybook story 8개와 play 함수
- [next-10-to-14 실험](./frontend/next-10-to-14): Next 10 → 14에서 실제로 깨지는 지점, Node·React·TypeScript를 올리는 순서, Pages Router → App Router 이전

## 📂 구조

| 경로 | 설명 |
| --- | --- |
| [`frontend/`](./frontend) | React, Next.js, 렌더링, 성능 최적화 등 |
| [`build-tools/`](./build-tools) | Vite, Babel, Webpack, 모노레포 등 빌드 도구 |
| [`backend/`](./backend) | 서버, API, DB 등 |
| [`fde/`](./fde) | FDE 공부: Python 백엔드, LLM API, RAG, Agent·MCP, 배포 |
| [`data/`](./data) | 데이터 처리 · 분석 |
| [`algorithm/`](./algorithm) | 자료구조 · 알고리즘 패턴 |
| [`_template/`](./_template) | 실험 README 틀 |
| [`docs/superpowers/`](./docs/superpowers) | 실험마다 시작 전에 쓴 설계 문서(`specs/`)와 실행 계획(`plans/`) |
| [`.github/workflows/`](./.github/workflows) | CI가 필요한 실험의 워크플로 (`<실험 이름>.yml`) |

### 폴더 이름 규칙

**공부할 것 하나 = 폴더 하나.** 이름은 `주제[-변형]` 형식의 소문자 kebab-case로 짓습니다.
같은 주제라도 버전이나 프레임워크가 다르면 폴더를 따로 만듭니다.

```
frontend/
├── next-10-to-14/       Next 버전업 (출발 → 도착 버전)
├── next-10-to-15/
├── next-11-to-14/
├── debounce/            기본은 바닐라 JS 또는 React
├── debounce-vue/        프레임워크가 다르면 접미사
└── intersection-observer/
backend/
└── websocket/
algorithm/
└── prefix-sum/
```

## ➕ 새 실험 추가하기

1. [ROADMAP.md](./ROADMAP.md)에서 할 주제를 「🚧 진행 중」으로 옮깁니다.
2. 브랜치를 만들고 템플릿을 복사합니다. main은 PR로만 머지할 수 있습니다.

   ```bash
   git switch -c feature/<분류>/<실험 이름>-01
   cp -r _template frontend/debounce-vue
   ```

3. 폴더의 README를 채웁니다. ✍️ 표시는 직접 작성하는 칸입니다.
4. 끝나면 PR을 머지하고, 위 **실험 목록**에 한 줄, **바로 가기**에 한 줄을 추가합니다. ROADMAP에서는 「✅ 끝남」으로 옮깁니다.
