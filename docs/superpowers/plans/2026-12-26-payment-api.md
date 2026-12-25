# 결제 API 서버 실험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `backend/payment-api/`에 가짜 PG사 결제 API(생성·승인·부분/전체 취소·조회·기간 검색)를 Express + PostgreSQL로 만들고, 멱등성·동시 취소·카드사 지연·인덱스를 실험한다.

**Architecture:** `createApp({ pool, card })`가 Express 앱을 만들고, 라우트는 요청을 검사해 `src/payments/*.ts`의 서비스 함수(Pool을 인자로 받음)를 부른다. 멱등성은 `src/idempotency.ts`의 `runIdempotent`가 `idempotency_keys` 테이블로 처리한다. 테스트는 supertest로 실제 `payment_test` DB에 요청한다. 일부러 깨진 버전은 `experiments/`의 독립 스크립트다.

**Tech Stack:** Node 24, npm, TypeScript ~5.9.3, tsx, Express 5, pg 8, Vitest 5, supertest, PostgreSQL 18 (Docker/OrbStack).

**Spec:** `docs/superpowers/specs/2026-12-26-payment-api-design.md`

## Global Constraints

- 폴더 `backend/payment-api/`, 브랜치 `feature/be/payment-api-01`. PR 하나로 13-1~13-3.
- `package.json`: `"name": "payment-api-lab"`, `"private": true`, `"type": "module"`, `"engines": { "node": ">=24" }`, `.nvmrc` `24.15.0`. 스크립트 `dev`(`tsx watch src/server.ts`)·`start`(`tsx src/server.ts`)·`typecheck`·`test`(`vitest run`)·`db:migrate`·`db:seed`·`db:explain`.
- `docker-compose.yml`: `postgres:18`, 포트 5432, 사용자/비밀번호 `payment`/`payment`, DB `payment` + 초기화 스크립트로 `payment_test`.
- 접속: `.env`(커밋 안 함)의 `DATABASE_URL`, `DATABASE_URL_TEST`. `.env.example` 커밋.
- 테이블·컬럼 이름 고정: `payments(payment_key, order_id, order_name, amount, balance_amount, status, requested_at, approved_at)`, `payment_cancels(id, payment_key, cancel_amount, reason, created_at)`, `idempotency_keys(key, request_hash, status, response_status, response_body, created_at)`.
- 상태: `READY`·`IN_PROGRESS`·`APPROVED`·`PARTIAL_CANCELED`·`CANCELED`·`ABORTED`. 멱등성 상태: `processing`·`done`.
- 에러 본문 `{ code, message }`. 400 입력·잔액 초과, 402 카드 거절, 404 없음, 409 상태 충돌·처리 중, 422 같은 키 다른 내용, 502 카드사 오류.
- 멱등성: 처리 끝난 결과(성공, 402 거절)만 저장. 처리 전 검사 거절(`HttpError` throw)은 키 행 삭제. `request_hash` = sha256(메서드 + 경로 + 본문 JSON).
- ORM·쿼리 빌더·검증 라이브러리 쓰지 않는다. SQL 직접.
- 깨진 버전은 `experiments/`에만. CI는 실제 API만 테스트.
- 담당: ✍️ = **사용자**(`001_init.sql`, `runIdempotent`, `confirmPayment`, `cancelPayment`, `listPayments` 쿼리, `002_indexes.sql`, 각 테스트, README 「해본 것」「결과」). ✍️ 함수는 채우기 전 `throw new Error('TODO: ✍️ <이름>')`(라우트에서 501), 테스트는 `it.todo`. 나머지 Claude.
- 커밋은 사용자가 한다. Claude는 메시지와 `git add` 대상만 제안. 공개 저장소: 회사 이름·지원 동기 쓰지 않는다.

## Review Focus

1. **`BIGINT`·`NUMERIC` 컬럼은 `pg`가 문자열로 돌려준다** → 금액 비교(`amount !== row.amount`)가 항상 틀린다. 금액은 `INTEGER`로(원화, 21억 미만). → Task 3 테스트 `amounts are numbers`.
2. **트랜잭션 클라이언트를 에러 경로에서 `release()` 안 하면 풀이 바닥난다** → 몇 번 실패한 뒤 서버가 멈춘다. → Task 5 테스트 `pool survives failed cancels`.
3. **cursor에 JS `Date`(밀리초)를 쓰면 Postgres `timestamptz`(마이크로초)와 어긋나** 페이지 사이에 빠짐·중복이 생긴다. 같은 시각 행도 많다. → Task 7 테스트 `same requested_at across pages`.
4. **카드사 호출이 예외로 끝나면** 결제는 `IN_PROGRESS`로 남는다. 응답은 502 `CARD_UNAVAILABLE`, 키 행은 삭제(재시도하면 409 `PAYMENT_IN_PROGRESS`). → Task 4 테스트 `card error → 502, stays IN_PROGRESS`.
5. **잘못된 입력**(문자열 금액, 0·음수·소수, 빠진 필드, 잘못된 JSON)은 500이 아니라 400. → Task 3 테스트 `invalid body → 400`.

---

## File Structure

```
backend/payment-api/
├── package.json · .nvmrc · tsconfig.json · vitest.config.ts · .env.example · .gitignore · README.md
├── docker-compose.yml · db/init/01-create-test-db.sql
├── db/migrations/001_init.sql (✍️) · 002_indexes.sql (✍️, Task 7)
├── scripts/migrate.ts · seed.ts · explain.ts
├── experiments/cancel-without-lock.ts · card-delay-hold-tx.ts
├── src/
│   ├── server.ts            # .env 읽고 listen
│   ├── app.ts               # createApp({ pool, card })
│   ├── db.ts                # createPool(url, max?)
│   ├── http/errors.ts       # HttpError, errorHandler
│   ├── http/validate.ts     # 입력 검사 함수
│   ├── card/fakeCard.ts     # createFakeCard()
│   ├── idempotency.ts       # hashRequest (Claude), runIdempotent (✍️)
│   └── payments/
│       ├── routes.ts · response.ts · cursor.ts
│       ├── create.ts · get.ts              (Claude)
│       └── confirm.ts · cancel.ts · list.ts (✍️)
└── test/
    ├── globalSetup.ts       # 테스트 DB 마이그레이션
    ├── helpers.ts           # makeTestApp(), resetDb(), approvedPayment()
    └── *.test.ts
.github/workflows/payment-api.yml
```

## Shared Interfaces

```ts
// src/http/errors.ts
export class HttpError extends Error { constructor(readonly status: number, readonly code: string, message?: string) }
export type ApiResult = { status: number; body: unknown }

// src/card/fakeCard.ts
export type CardRequest = { amount: number; delayMs?: number; decline?: boolean; fail?: boolean }
export type CardResult = { ok: true; approvedAt: Date } | { ok: false; code: 'CARD_DECLINED' }
export type CardNetwork = { approve(req: CardRequest): Promise<CardResult>; calls: number }
export function createFakeCard(): CardNetwork   // fail이면 throw new Error('card network error')

// src/idempotency.ts
export function hashRequest(method: string, path: string, body: unknown): string
export function runIdempotent(pool: Pool, key: string, requestHash: string, work: () => Promise<ApiResult>): Promise<ApiResult>

// src/payments/*.ts
export function createPayment(pool: Pool, input: { orderId: string; orderName: string; amount: number }): Promise<ApiResult>
export function getPayment(pool: Pool, paymentKey: string): Promise<ApiResult>
export function confirmPayment(pool: Pool, card: CardNetwork, input: { paymentKey: string; orderId: string; amount: number }, cardOpts: { delayMs?: number; decline?: boolean; fail?: boolean }): Promise<ApiResult>
export function cancelPayment(pool: Pool, paymentKey: string, input: { cancelAmount?: number; reason: string }): Promise<ApiResult>
export function listPayments(pool: Pool, q: { from: Date; to: Date; status?: string; limit: number; cursor?: Cursor }): Promise<ApiResult>

// src/payments/response.ts — DB 행 → JSON(camelCase)
export function toPaymentResponse(row: PaymentRow, cancels: CancelRow[]): PaymentResponse
// { paymentKey, orderId, orderName, amount, balanceAmount, status, requestedAt, approvedAt, cancels: [{ cancelAmount, reason, createdAt }] }

// src/payments/cursor.ts — 마이크로초를 잃지 않게 requested_at을 문자열 그대로 담는다
export type Cursor = { requestedAt: string; paymentKey: string }
export function encodeCursor(c: Cursor): string   // base64url(JSON)
export function decodeCursor(s: string): Cursor   // 잘못되면 HttpError(400, 'INVALID_CURSOR')

// test/helpers.ts
export function makeTestApp(): { app: Express; pool: Pool; card: CardNetwork }
export function resetDb(pool: Pool): Promise<void>   // TRUNCATE ... RESTART IDENTITY CASCADE
export function approvedPayment(app: Express, amount?: number): Promise<{ paymentKey: string; orderId: string }>  // 생성 + 승인
```

헤더: 승인·취소는 `Idempotency-Key` 필수(없으면 400 `IDEMPOTENCY_KEY_REQUIRED`). 승인은 `X-Fake-Card: decline | fail`, `X-Fake-Card-Delay: <ms>`.

---

### Task 1: 뼈대·Docker·마이그레이션·테스트 설정·CI (Claude)

**Files:** 위 구조의 설정 파일 전부, `docker-compose.yml`, `db/init/01-create-test-db.sql`, `scripts/migrate.ts`, `src/server.ts`, `src/app.ts`(`GET /health`만), `src/db.ts`, `src/http/errors.ts`, `test/globalSetup.ts`, `test/helpers.ts`(`makeTestApp`·`resetDb`는 테이블 없으면 건너뜀), `test/health.test.ts`, `.github/workflows/payment-api.yml`, `db/migrations/.gitkeep`

**Interfaces:** Produces `createApp`, `createPool(url: string, max = 10): Pool`, `HttpError`, `errorHandler`, `migrate(url: string): Promise<string[]>`(적용한 파일 이름), `makeTestApp`, `resetDb`.

- `migrate`: `schema_migrations(name PRIMARY KEY, applied_at)`를 만들고, `db/migrations/*.sql`을 이름순으로 아직 안 한 것만 파일 하나당 트랜잭션 하나로 적용.
- `errorHandler`: `HttpError` → 그 상태·코드, `SyntaxError`(잘못된 JSON) → 400 `INVALID_JSON`, `TODO: ✍️` 에러 → 501 `TODO`, 나머지 → 500 `INTERNAL`(로그 출력).
- vitest: `globalSetup`으로 테스트 DB 마이그레이션, `fileParallelism: false`.
- CI: `paths` 필터(`backend/payment-api/**`, 워크플로 파일), `services.postgres`(postgres:18, health check), 순서 `npm ci` → `npm run typecheck` → `npm run db:migrate`(env `DATABASE_URL`=테스트 DB) → `npm test`. 맨 위 주석 「필수 검사 아님」, job 이름 `test`.

- [ ] **Step 1:** `test/health.test.ts` — `GET /health` → 200 `{ ok: true, db: true }`(`SELECT 1` 성공). 
- [ ] **Step 2:** `docker compose up -d`, `npm install`, `npm test` → FAIL(앱 없음).
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** `npm run db:migrate`(빈 폴더 → 적용 0개), `npm test` PASS, `npm run typecheck` PASS. `docker compose exec db psql -U payment -l`에 `payment`·`payment_test`.
- [ ] **Step 5: Commit** — `feat(payment-api): 뼈대, Docker Postgres, 마이그레이션, 테스트 설정, CI`

### Task 2: 스키마 (✍️ 사용자)

**Files:** Create `db/migrations/001_init.sql`, `test/schema.test.ts`

Claude가 `???` 뼈대를 준다(테이블 3개, 컬럼 이름 고정, 타입·제약은 빈칸). 사용자가 정할 것: 금액 타입(Review Focus 1), `status` 허용 값 `CHECK`, `balance_amount` 범위 `CHECK`, `order_id` `UNIQUE`, 시각 타입(`timestamptz`)과 기본값, `payment_cancels.payment_key` FK.

사용자가 **이 테스트를 다 쓴다** (직접 SQL INSERT):
- `rejects balance_amount greater than amount`
- `rejects unknown status`
- `rejects duplicate order_id`
- `rejects cancel for unknown payment_key` (FK)

- [ ] **Step 1 (✍️):** 테스트 쓰고 `npm test` FAIL(테이블 없음).
- [ ] **Step 2 (✍️):** `001_init.sql` → `npm run db:migrate`, `npm test` PASS.
- [ ] **Step 3: Commit** — `feat(payment-api): 결제·취소·멱등성 키 스키마`

### Task 3: 결제 생성·조회, 입력 검사, 가짜 카드사, ✍️ 자리 (Claude)

**Files:** `src/http/validate.ts`, `src/card/fakeCard.ts`, `src/idempotency.ts`(`hashRequest` 구현, `runIdempotent` stub), `src/payments/{routes,response,cursor,create,get}.ts`, `src/payments/{confirm,cancel,list}.ts`(stub), `test/payments.test.ts`, `test/helpers.ts`(`approvedPayment`는 Task 4 뒤 동작)

- `createPayment`: `paymentKey` = `pay_` + uuid, READY, `balance_amount = amount`. `order_id` 중복(23505) → 409 `DUPLICATE_ORDER_ID`.
- 입력 검사: `orderId`·`orderName` 1~64자 문자열, `amount` 1 이상 정수(최대 100,000,000), `cancelAmount` 있으면 1 이상 정수, `reason` 1~200자, `limit` 1~100(기본 20), `from`·`to` ISO 날짜(`from < to`), `status`는 허용 값.
- 라우트가 stub을 부르면 501. 승인·취소 라우트는 키 확인 → `hashRequest(req.method, req.originalUrl.split('?')[0], req.body)` → `runIdempotent(pool, key, hash, () => confirmPayment(...))`.

- [ ] **Step 1: 테스트 먼저**
```ts
it('POST /v1/payments → 201 READY, balanceAmount = amount')
it('duplicate orderId → 409 DUPLICATE_ORDER_ID')
it('invalid body → 400')        // amount '1000' / 0 / -1 / 1.5, orderId 빠짐, 잘못된 JSON (Review Focus 5)
it('amounts are numbers')       // typeof body.amount === 'number' (Review Focus 1)
it('GET /v1/payments/:key → 200 with cancels: []')
it('GET unknown key → 404 PAYMENT_NOT_FOUND')
it('confirm without Idempotency-Key → 400 IDEMPOTENCY_KEY_REQUIRED')
it('hashRequest differs by path, same body')   // 취소 키 범위
it('fake card: decline → CARD_DECLINED, fail → throws, delayMs waits, calls counts')
it.todo('✍️ Task 4·5·7')
```
- [ ] **Step 2:** `npm test` FAIL.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** `npm test`·`typecheck` PASS. `npm run dev` 후 `curl -X POST localhost:3000/v1/payments …` → 201.
- [ ] **Step 5: Commit** — `feat(payment-api): 결제 생성·조회, 입력 검사, 가짜 카드사 (✍️ 자리는 TODO)`

### Task 4: 멱등성 + 승인 (✍️ 사용자)

**Files:** Modify `src/idempotency.ts`(`runIdempotent`), `src/payments/confirm.ts`, Create `test/confirm.test.ts`, `test/idempotency.test.ts`

`runIdempotent` 동작 (Claude가 `???` 뼈대):
1. `INSERT INTO idempotency_keys (key, request_hash, status) VALUES ($1, $2, 'processing') ON CONFLICT (key) DO NOTHING RETURNING key`
2. 행이 안 들어왔으면 기존 행 조회: 해시 다르면 422 `IDEMPOTENCY_KEY_REUSED`, `processing`이면 409 `IDEMPOTENCY_IN_PROGRESS`, `done`이면 저장된 `{ response_status, response_body }`.
3. `work()` 실행 → 결과를 `done`으로 UPDATE 후 반환. `work`가 throw하면 키 행 DELETE 후 다시 throw.

`confirmPayment` 동작 (구조 (B), Claude가 `???` 뼈대):
1. 결제 조회: 없음 404, `order_id`·`amount` 불일치 400 `PAYMENT_MISMATCH`, READY 아님 409 `PAYMENT_NOT_READY`(IN_PROGRESS면 `PAYMENT_IN_PROGRESS`) — 모두 `HttpError` throw.
2. `UPDATE payments SET status = 'IN_PROGRESS' WHERE payment_key = $1 AND status = 'READY' RETURNING *` — 0행이면 409.
3. **트랜잭션 밖에서** `card.approve(...)`. 예외 → `HttpError(502, 'CARD_UNAVAILABLE')`(결제는 IN_PROGRESS로 남음).
4. 성공 → `UPDATE … SET status = 'APPROVED', approved_at = $2 WHERE … AND status = 'IN_PROGRESS'` → 200 결제 응답. 거절 → `ABORTED` → `{ status: 402, body: { code: 'CARD_DECLINED', message } }` 반환(throw 아님 → 저장됨).

사용자가 **이 테스트를 다 쓴다**:
- `confirm → 200 APPROVED, approvedAt set`
- `amount mismatch → 400, then same key correct → 200` (거절은 저장 안 됨)
- `same key twice → same body, card.calls === 1`
- `same key while processing → 409 IDEMPOTENCY_IN_PROGRESS` (`X-Fake-Card-Delay: 300`으로 첫 요청을 붙잡고 두 번째)
- `same key, different body → 422`
- `decline → 402 CARD_DECLINED, status ABORTED, same key → 402 again, card.calls === 1`
- `already APPROVED, new key → 409 PAYMENT_NOT_READY`
- `card error → 502, stays IN_PROGRESS; retry new key → 409 PAYMENT_IN_PROGRESS` (Review Focus 4)

- [ ] **Step 1 (✍️):** 테스트 → FAIL. **Step 2 (✍️):** 구현 → PASS. **Step 3 (Claude 확인):** `typecheck`, curl로 생성→승인.
- [ ] **Step 4: Commit** — `feat(payment-api): 멱등성 키(유니크 INSERT)와 결제 승인`

### Task 5: 취소 (✍️ 사용자)

**Files:** Modify `src/payments/cancel.ts`, Create `test/cancel.test.ts`

`cancelPayment` (한 트랜잭션, `pool.connect()` → `BEGIN` → … → `COMMIT`, 에러 시 `ROLLBACK`, **`finally`에서 `release()`**):
- 잠금 방식은 사용자가 고른다: (a) `SELECT … FOR UPDATE` 후 검사·UPDATE, (b) `UPDATE payments SET balance_amount = balance_amount - $1 … WHERE payment_key = $2 AND balance_amount >= $1 AND status IN ('APPROVED','PARTIAL_CANCELED') RETURNING *`.
- 없음 404, 취소 불가 상태 409 `PAYMENT_NOT_CANCELABLE`, 잔액 초과 400 `CANCEL_AMOUNT_EXCEEDED`(모두 `HttpError`).
- `cancelAmount` 없으면 잔액 전체. 잔액 0 → `CANCELED`, 아니면 `PARTIAL_CANCELED`. `payment_cancels` INSERT. 응답 200 결제(취소 이력 포함).

사용자가 **이 테스트를 다 쓴다** (`approvedPayment(app, 50000)`):
- `partial 30000 → 200, balance 20000, PARTIAL_CANCELED, 1 cancel`
- `full (no cancelAmount) → CANCELED, balance 0`
- `exceeds balance → 400 CANCEL_AMOUNT_EXCEEDED`
- `concurrent 30000 × 2 (different keys) → one 200 one 400, balance 20000, cancels 1`
- `same cancel key twice → deducted once`
- `same key + same body on another payment → 422`
- `cancel READY payment → 409 PAYMENT_NOT_CANCELABLE`
- `pool survives failed cancels` — 풀 `max: 2`인 앱으로 잔액 초과 취소 5번 후 `GET /health` 200 (Review Focus 2)

- [ ] **Step 1 (✍️):** 테스트 → FAIL. **Step 2 (✍️):** 구현 → PASS, 고른 잠금 방식과 이유 메모(README용).
- [ ] **Step 3: Commit** — `feat(payment-api): 부분·전체 취소 (트랜잭션, 잠금)`

### Task 6: 깨진 버전 실험 (Claude 작성, 실행·기록은 같이)

**Files:** `experiments/cancel-without-lock.ts`, `experiments/card-delay-hold-tx.ts`, `package.json` 스크립트 `exp:cancel`·`exp:card`

- `cancel-without-lock`: 개발 DB에 50,000원 APPROVED 결제를 직접 만들고, 「SELECT → `sleep(100)` → 계산 → UPDATE」 함수를 30,000원으로 `Promise.all` 2번. 출력: 성공 건수, 최종 `balance_amount`, 취소 이력 합계. CHECK 제약에 걸리면 그 에러도 출력. 이어서 같은 조건으로 **실제 API**(`cancelPayment`)를 불러 비교 출력.
- `card-delay-hold-tx`: 풀 `max: 5`. (A) `BEGIN` → `SELECT … FOR UPDATE` → 카드사 3초 → UPDATE → COMMIT 구조로 서로 다른 결제 10건 동시 승인 + 그동안 다른 조회 1건의 응답 시간. (B) 실제 `confirmPayment`로 같은 조건. 출력: 총 소요 시간, 조회 응답 시간, 풀 대기 여부(`pool.waitingCount`).

- [ ] **Step 1:** 작성, `npm run typecheck`.
- [ ] **Step 2:** `npm run exp:cancel`, `npm run exp:card` 실행 → 결과를 사용자에게 보여 주고 README 표 재료로 남긴다.
- [ ] **Step 3: Commit** — `feat(payment-api): 잠금 없는 취소·트랜잭션 잡고 카드사 대기 실험 스크립트`

### Task 7: 기간 검색·인덱스 (Claude 시드·EXPLAIN, ✍️ 쿼리·인덱스)

**Files:** Create `scripts/seed.ts`, `scripts/explain.ts` (Claude); Modify `src/payments/list.ts`, Create `db/migrations/002_indexes.sql`, `test/list.test.ts` (✍️)

- `seed.ts`: `generate_series`로 결제 1,000,000건(지난 1년, `requested_at` 무작위, 상태 비율 APPROVED 70 / CANCELED 10 / PARTIAL_CANCELED 5 / ABORTED 5 / READY 10), 시작 전 기존 데이터 삭제 여부 확인 문구.
- `explain.ts`: 쿼리 4개의 `EXPLAIN (ANALYZE, BUFFERS)` 출력 — ① 한 달 기간 최신순 20건, ② ① + `status = 'APPROVED'`, ③ offset 100,000, ④ cursor 다음 페이지. 각 실행 계획 첫 줄과 `Execution Time`만 요약해서도 출력.
- `listPayments` (✍️): `WHERE requested_at >= $from AND requested_at < $to [AND status = $s] [AND (requested_at, payment_key) < ($c.requestedAt::timestamptz, $c.paymentKey)] ORDER BY requested_at DESC, payment_key DESC LIMIT $limit + 1` → 넘치면 `nextCursor`. 응답 `{ items, nextCursor }`. cursor의 `requestedAt`은 DB가 준 문자열(`requested_at::text`)을 그대로.
- `002_indexes.sql` (✍️): EXPLAIN 비교 후 고른 인덱스.

사용자가 **이 테스트를 다 쓴다**:
- `returns only rows in range, newest first`
- `status filter`
- `cursor pages: 25 rows, limit 10 → 10 + 10 + 5, no dup, no gap`
- `same requested_at across pages` — 12건을 같은 `requested_at`으로 넣고 limit 5로 끝까지 → 12개, 중복 없음 (Review Focus 3)
- `invalid cursor → 400 INVALID_CURSOR`

- [ ] **Step 1 (✍️):** 테스트 → FAIL. **Step 2 (✍️):** `listPayments` → PASS.
- [ ] **Step 3 (같이):** `npm run db:seed` → 인덱스 없이 `npm run db:explain` → 인덱스 후보를 `psql`로 하나씩 만들며 다시 → 결과 기록 → 고른 것을 `002_indexes.sql`로, `npm run db:migrate`.
- [ ] **Step 4: Commit** — `feat(payment-api): 기간 검색 cursor 페이지네이션과 인덱스, 시드·EXPLAIN 스크립트`

### Task 8: README·로드맵 (Claude 구성, ✍️ 결과)

**Files:** `backend/payment-api/README.md`(왜 / 개념: 상태 흐름, 멱등성 키 테이블, 잠금 두 방식, 카드사 대기와 트랜잭션, 인덱스·cursor / 실행 방법 / 구성 / 해본 것 ✍️ / 결과 & 배운 점 ✍️ / 커머스 주문서와 연결할 때), 루트 `README.md`(목록·바로 가기), `ROADMAP.md`(결제 API 「끝남」)

- [ ] **Step 1 (Claude):** README 뼈대·루트 문서, `npm test`·`typecheck` 통과.
- [ ] **Step 2 (✍️):** 「해본 것」「결과 & 배운 점」(원하면 Claude 초안).
- [ ] **Step 3: Commit** — `docs(payment-api): 개념 정리·해본 것·배운 점, 로드맵 갱신`
