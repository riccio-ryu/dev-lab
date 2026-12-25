# 결제 API 서버 실험 설계 (13)

> 2026-12-26 · 폴더 `backend/payment-api/` · 인계 문서 13-1 ~ 13-3 · 브랜치 `feature/be/payment-api-01`

## 왜 하나

서버 API 설계, RDBMS 스키마·인덱스·트랜잭션을 실무에서 해 본 적이 없다(운영 DB 조회만 했다). 개인 서비스에서 Next API Routes + Prisma는 써 봤지만, 트랜잭션 격리·행 잠금·실행 계획처럼 ORM이 감추는 부분은 직접 본 적이 없다. 「결제 승인·취소 API를 어떻게 설계하나」, 「같은 요청이 두 번 오면 서버는 무엇으로 알아보나」, 「동시에 취소가 오면」, 「인덱스는 언제 안 타나」를 직접 해 본 근거로 설명할 수 있어야 한다.

커머스 주문서 실험(`frontend/commerce-checkout`)에서 쇼핑몰(가맹점) 쪽을 만들었으니, 이번에는 반대편인 **가짜 PG사 서버**를 만든다. 그 실험 README의 「13-1로 바꿀 때」(유니크 INSERT, 조건부 UPDATE, 트랜잭션)를 여기서 실제로 한다.

## 목표 / 하지 않을 것

**목표**
- 가맹점이 부르는 결제 API 5개: 결제 생성(READY), 승인, 부분·전체 취소, 단건 조회, 기간 검색.
- 승인·취소에 멱등성 키. 메모리 플래그가 아니라 **유니크 제약 INSERT**로 「처리 중」을 표시한다.
- 부분 취소 동시 요청에서 잠금 없이 초과 환불이 나는 것을 먼저 재현하고, 잠금(또는 조건부 UPDATE)으로 막는다.
- 카드사(가짜) 응답이 늦을 때 트랜잭션을 연 채로 기다리면 생기는 문제를 재현하고, 구조를 바꿔 막는다.
- 결제 100만 건에서 기간 검색의 EXPLAIN ANALYZE를 인덱스 전·후, 복합 인덱스 컬럼 순서, offset vs cursor로 비교한다.
- 실제 DB에 요청하는 통합 테스트를 GitHub Actions의 Postgres 컨테이너에서 돌린다.

**하지 않을 것**
- 가맹점 인증(API 키), 여러 가맹점, 정산, 실제 카드사 연동, 웹훅.
- ORM·쿼리 빌더(Prisma, Drizzle 등). SQL을 직접 쓴다.
- 배포.
- (선택, 맨 마지막) 커머스 주문서와 실제 연결. 13-3까지 끝난 뒤 따로 정한다.

**실패로 치는 것 (동작해도)**
- 「처리 중」이나 잔액 검사를 서버 메모리로 해서, 서버가 두 대면 뚫리는 구조.
- 테스트가 실제 DB를 쓰지 않고 목(mock)으로만 통과하는 것.

## 방식

| 안 | 결과 |
| --- | --- |
| **가. 가짜 PG사 서버** | ✅ 사용자 선택. 승인·취소·조회가 결제 플랫폼의 핵심 업무이고, 부분 취소로 동시성 문제를 숫자로 보여 줄 수 있다. 커머스 주문서와 「가맹점 ↔ PG사」로 이어진다 |
| 나. 쇼핑몰 주문·결제 서버 | 커머스 주문서에서 이미 한 로직을 옮기는 것 위주 |

PostgreSQL 실행

| 안 | 결과 |
| --- | --- |
| **Docker(OrbStack) + docker-compose** | ✅ 사용자 선택. 실무·CI와 같은 방식, 다음 실험(Grafana + Loki)에도 쓴다 |
| Homebrew로 Postgres만 | Grafana 실험 때 Docker를 어차피 설치해야 한다 |
| PGlite (WASM) | 연결이 하나뿐이라 동시성·격리·잠금 실험이 안 된다 |

## 정한 것

**구성** (Claude 결정)
- npm 독립 폴더, `type: module`, Node 24(`.nvmrc` 24.15.0), TypeScript ~5.9.3, 실행은 `tsx`(빌드 없이). 스크립트 `dev`(tsx watch)·`start`·`typecheck`·`test`·`db:migrate`·`db:seed`.
- Express 5, `pg`(node-postgres, `Pool`). Vitest + supertest. 입력 검사는 손으로(작은 함수), 라이브러리는 쓰지 않는다.
- `docker-compose.yml`: `postgres:18`, 포트 5432, DB `payment`(개발)와 `payment_test`(테스트, 초기화 스크립트로 생성), 볼륨으로 데이터 유지.
- 마이그레이션: `db/migrations/NNN_*.sql`을 순서대로 적용하는 작은 스크립트(`schema_migrations` 테이블로 적용 여부 기록). 도구는 쓰지 않는다.
- 접속 정보는 `.env`(커밋 안 함) + `.env.example`(커밋).

**상태** (Claude 제안, ✍️ 사용자가 스키마에 반영)

```
READY ──승인 요청──▶ IN_PROGRESS ──카드사 성공──▶ APPROVED ──부분 취소──▶ PARTIAL_CANCELED ──잔액 0──▶ CANCELED
                         └──카드사 거절──▶ ABORTED            └──────────전체 취소────────────────▶ CANCELED
```

`IN_PROGRESS`는 「카드사 응답이 늦을 때」 실험에서 트랜잭션을 닫고 기다리기 위해 필요하다(아래).

**테이블** (✍️ 사용자가 `001_init.sql`로 설계, 아래는 출발점)

Claude가 만드는 시드·EXPLAIN·조회 API·테스트 설정이 이 이름을 읽으므로 **아래 테이블·컬럼 이름은 고정**한다(Claude 결정). 사용자는 타입·제약·기본값·인덱스를 정하고 컬럼을 더할 수는 있지만 이름을 바꾸지 않는다. 스키마는 뼈대 다음 바로 사용자가 쓰고(작업 순서 2번째), Claude의 DB 쪽 작업은 그 뒤에 한다. 그래서 `db:migrate`가 깨진 SQL로 CI를 막는 일이 없다.

| 테이블 | 핵심 |
| --- | --- |
| `payments` | `payment_key`(PK), `order_id`(UNIQUE), `order_name`, `amount`, `balance_amount`, `status`, `requested_at`, `approved_at`. `CHECK (balance_amount BETWEEN 0 AND amount)` |
| `payment_cancels` | `id`, `payment_key`(FK), `cancel_amount`, `reason`, `created_at` |
| `idempotency_keys` | `key`(PK), `request_hash`, `status`(processing/done), `response_status`, `response_body`(jsonb), `created_at` |

**API** (Claude가 뼈대, 표시한 곳은 ✍️)

| 요청 | 하는 일 |
| --- | --- |
| `POST /v1/payments` `{ orderId, orderName, amount }` | READY 생성, `paymentKey` 발급(결제창 단계). 같은 orderId면 409 |
| `POST /v1/payments/confirm` `{ paymentKey, orderId, amount }` + `Idempotency-Key` | 승인 ✍️. 금액·주문 일치 확인 → 카드사 호출 → APPROVED / ABORTED |
| `POST /v1/payments/:paymentKey/cancel` `{ cancelAmount?, reason }` + `Idempotency-Key` | 취소 ✍️. `cancelAmount` 없으면 잔액 전체. 잔액 초과면 400. 이력 INSERT + 잔액 차감을 한 트랜잭션으로 |
| `GET /v1/payments/:paymentKey` | 단건 조회(취소 이력 포함) |
| `GET /v1/payments?from&to&status&limit&cursor` | 기간 검색 ✍️(인덱스·cursor). `limit` 기본 20, 최대 100 |

- 에러 본문은 `{ code, message }`. 400 입력·잔액 초과, 404 없음, 409 상태 충돌·처리 중, 422 같은 키 다른 내용.
- 멱등성 규칙은 커머스 주문서와 같다: 처리 끝난 결과만 저장해 다시 돌려주고, 처리 중이면 409, 내용이 다르면 422, 처리 전 검사에서 거절된 것은 저장하지 않는다(키 행을 지운다).
- 키 범위 (Claude 결정): `idempotency_keys.key` 하나를 승인·취소가 같이 쓰고, `request_hash`는 **메서드 + 경로 + 본문**으로 만든다. 취소는 `paymentKey`가 경로에 있으므로, 같은 키·같은 본문으로 다른 결제를 취소하면 422가 된다.
- 카드 거절 (Claude 결정): 결제는 `ABORTED`가 되고 응답은 **402** `{ code: 'CARD_DECLINED', message }`. 카드사까지 다녀온 「처리 끝난 결과」이므로 멱등성 키에 저장해, 같은 키로 다시 오면 같은 402를 돌려준다(카드사를 다시 부르지 않는다).

**가짜 카드사** (Claude): `approve(amount)`가 기본 즉시 성공. 요청 헤더 `X-Fake-Card: decline`(거절), `X-Fake-Card-Delay: <ms>`(지연)로 실험 상황을 만든다.

**실험별 정한 것**

「일부러 깨진 버전」(잠금 없는 취소, 카드사 지연 (A))은 API 코드에 넣지 않고 `experiments/`의 독립 스크립트로 둔다(Claude 결정, Claude가 작성). 스크립트가 같은 DB에 직접 붙어 결과(성공 건수, 잔액, 걸린 시간)를 출력하고, README 표에 옮긴다. 경쟁 상태가 매번 나도록 깨진 버전은 「읽기」와 「쓰기」 사이에 일부러 `await sleep(100)`을 넣는다. **CI는 고친 버전(실제 API)만 테스트한다.** 깨진 버전을 CI에서 돌리면 「실패해야 성공」인 테스트가 되고 타이밍 때문에 흔들린다. 사용자는 고친 버전(실제 승인·취소)을 쓴다.
- **동시 부분 취소**: 50,000원 승인 결제에 30,000원 취소 2건을 `Promise.all`로 동시에. 잠금 없는 버전(읽고 → 계산 → UPDATE)에서 둘 다 성공해 잔액이 음수 또는 초과 환불이 되는 것을 먼저 보고(CHECK 제약이 있으면 어떻게 되는지도), `SELECT … FOR UPDATE` 또는 `UPDATE … SET balance = balance - $1 WHERE balance >= $1`로 막는다. 둘 중 무엇을 쓸지는 ✍️ 사용자가 고르고 이유를 README에.
- **카드사 지연**: (A) `BEGIN` → 행 잠금 → 카드사 3초 대기 → `UPDATE` → `COMMIT` 구조에서 같은 결제 조회·다른 승인이 막히는 것, 풀(`max: 5`)이 바닥나는 것을 동시 요청으로 본다. (B) READY→IN_PROGRESS 조건부 UPDATE로 짧게 커밋 → 트랜잭션 밖에서 카드사 호출 → IN_PROGRESS→APPROVED로 바꿔 비교한다. 카드사가 끝내 응답하지 않으면 IN_PROGRESS로 남는다는 것(망취소·재조회 필요)은 README에 개념만.
- **13-2 조회 성능**: `npm run db:seed`가 `generate_series`로 결제 100만 건(기간 1년, 상태 섞음)을 넣는다. `scripts/explain.ts`가 정해 둔 쿼리 몇 개의 EXPLAIN (ANALYZE, BUFFERS)를 출력한다. 비교: 인덱스 없음 / `(requested_at)` / `(status, requested_at)` vs `(requested_at, status)` / offset 100,000 vs cursor(`(requested_at, payment_key) < ($1, $2)`).

## 단계와 PR (Claude 결정)

브랜치 하나, PR 하나로 13-1~13-3을 모두 담는다(커머스 주문서와 같은 방식).

| 인계 문서 | 이 실험에서 |
| --- | --- |
| 13-1 | API 5개, 멱등성, 동시 부분 취소, 카드사 지연 (A)/(B) |
| 13-2 | 시드 100만 건, EXPLAIN 비교, cursor 페이지네이션 |
| 13-3 | 통합 테스트 설정과 CI. 테스트 자체는 각 단계에서 같이 쓰고, CI 워크플로는 첫 작업(뼈대)부터 둔다 |

## 누가 무엇을

| 항목 | 담당 |
| --- | --- |
| 폴더 뼈대, docker-compose, 마이그레이션 스크립트, Express 앱·에러 처리·입력 검사, 가짜 카드사, 결제 생성·단건 조회, `experiments/`의 깨진 버전, 시드·EXPLAIN 스크립트, 테스트 설정(테스트 DB·TRUNCATE), CI, README 구성 | Claude |
| 스키마 `001_init.sql`, 승인 트랜잭션, 취소 트랜잭션과 잠금 선택, 멱등성 처리, 기간 검색 쿼리·인덱스, 각 테스트 | ✍️ 사용자 |
| README 「해본 것」「결과 & 배운 점」 | ✍️ 사용자 (원하면 Claude가 초안) |

✍️ 부분은 커머스 주문서 때처럼 `???` 빈칸 뼈대 + 「이것들을 다 쓰세요」 테스트 목록으로 안내하고, 사용자가 채우기 전에는 `TODO` 에러 / `it.todo`로 두어 typecheck·test가 통과하게 한다.

## 확인 방법

- `npm run typecheck`, `npm test`(실제 `payment_test` DB) 통과. CI에서도 같은 테스트가 Postgres 서비스 컨테이너로 통과.
- 테스트로 고정할 것: 승인 정상·금액 불일치·같은 키 재요청·처리 중 409·내용 다름 422·카드 거절, 부분 취소·전체 취소·잔액 초과, **동시 부분 취소 → 한 건만 성공, 잔액 음수 없음**, 같은 취소 키 재요청 → 한 번만 차감, 기간 검색 cursor가 빠짐·중복 없이 이어짐.
- 카드사 지연 (A)/(B) 비교와 EXPLAIN 결과(실행 시간, 실행 계획 종류)를 README 표로 남긴다.

## 빌더에게 맡기는 것

- 라우터·모듈 나누기, 로그 형식, 에러 메시지 문구.
- 시드 데이터의 금액·상태 분포 세부값.
