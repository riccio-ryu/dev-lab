# 결제 API 서버

> 📅 2026-12-26 · 🏷️ Express, PostgreSQL, 트랜잭션, 행 잠금, 멱등성 키, 인덱스, EXPLAIN ANALYZE, cursor 페이지네이션, 통합 테스트

## 🎯 목적 / 질문

- 결제 승인·취소·조회 REST API는 리소스·URL·상태 코드를 어떻게 정하나?
- 같은 요청이 두 번 오면 서버는 무엇으로 알아보나? 서버가 여러 대여도 통하려면?
- 부분 취소가 동시에 두 번 오면? 잠금이 없으면 무슨 일이 생기나?
- 카드사(외부 API) 응답이 늦으면 DB 트랜잭션은 어떻게 해야 하나?
- 인덱스는 언제 타고 언제 안 타나? 복합 인덱스 컬럼 순서는? offset 페이지네이션은 왜 느려지나?

[커머스 주문서](../../frontend/commerce-checkout) 실험에서 쇼핑몰(가맹점) 쪽을 만들었으니, 이번에는 반대편인 **가짜 PG사 서버**를 만들었다. 그 실험에서 메모리 Map으로 흉내 낸 것(처리 중 표시, 조건부 갱신)을 여기서는 PostgreSQL로 한다.

## 🛠️ 환경

| | 버전 |
| --- | --- |
| Node | 24.15.0 (`.nvmrc`) |
| Express | 5.3 |
| pg (node-postgres) | 8.23, SQL 직접 작성 (ORM 없음) |
| PostgreSQL | 18 (Docker / OrbStack) |
| Vitest + supertest | 5.1 / 7.3 (실제 DB에 요청하는 통합 테스트) |
| TypeScript | 5.9 (`tsx`로 빌드 없이 실행) |

## ▶️ 실행 방법

```bash
nvm use
cp .env.example .env
docker compose up -d --wait   # PostgreSQL 18 (DB: payment, 테스트 DB payment_test는 테스트가 만든다)
npm install
npm run db:migrate            # db/migrations/*.sql 적용
npm test                      # 통합 테스트 54개 (payment_test DB)
npm run dev                   # http://localhost:3000
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run db:seed` | 개발 DB에 결제 1,000,000건 (기존 데이터 삭제) |
| `npm run db:explain` | 기간 검색 쿼리 4개의 실행 계획·시간 (`-- --full`이면 전체 계획) |
| `npm run exp:cancel` | 잠금 없는 동시 부분 취소 실험 |
| `npm run exp:card` | 트랜잭션을 연 채로 카드사를 기다리는 실험 |

- CI: `.github/workflows/payment-api.yml`이 이 폴더가 바뀐 PR에서 Postgres 18 서비스 컨테이너를 띄우고 typecheck → migrate → test (필수 검사는 아니다).
- `docker compose down`은 컨테이너만 끄고 데이터는 남긴다. `-v`를 붙이면 데이터까지 지운다.

## 📁 구성

✍️ 표시는 직접 쓴 코드(스키마, 멱등성, 승인, 취소, 기간 검색, 인덱스와 각 테스트). 나머지 뼈대·검사·가짜 카드사·실험 스크립트는 Claude가 만들었다.

```
payment-api/
├── docker-compose.yml           # postgres:18 (호스트 폴더 마운트 없음)
├── db/migrations/
│   ├── 001_init.sql             # 결제·취소 이력·멱등성 키 테이블 (✍️)
│   └── 002_indexes.sql          # 기간 검색 인덱스 (✍️)
├── scripts/                     # migrate · seed(100만 건) · explain
├── experiments/                 # 일부러 깨진 버전 (CI에서 돌리지 않는다)
├── src/
│   ├── app.ts · server.ts · db.ts
│   ├── http/                    # HttpError·에러 응답, 입력 검사
│   ├── card/fakeCard.ts         # 가짜 카드사 (거절·장애·지연)
│   ├── idempotency.ts           # runIdempotent (✍️)
│   └── payments/                # create · get · confirm (✍️) · cancel (✍️) · list (✍️) · routes
└── test/                        # health · schema · payments · confirm · cancel · list
```

## 📚 개념 정리

### API와 상태

| 요청 | 하는 일 |
| --- | --- |
| `POST /v1/payments` | 결제 생성 READY, `paymentKey` 발급 (결제창 단계) |
| `POST /v1/payments/confirm` + `Idempotency-Key` | 승인 |
| `POST /v1/payments/:paymentKey/cancel` + `Idempotency-Key` | 부분·전체 취소 (`cancelAmount` 없으면 잔액 전체) |
| `GET /v1/payments/:paymentKey` | 조회 (취소 이력 포함) |
| `GET /v1/payments?from&to&status&limit&cursor` | 기간 검색 `{ items, nextCursor }` |

```
READY ──▶ IN_PROGRESS ──카드 승인──▶ APPROVED ──부분 취소──▶ PARTIAL_CANCELED ──잔액 0──▶ CANCELED
               └──카드 거절──▶ ABORTED       └──────────전체 취소───────────────────▶ CANCELED
```

에러는 `{ code, message }`. 400 입력·잔액 초과, 402 카드 거절, 404 없음, 409 상태 충돌·처리 중, 422 같은 키 다른 내용, 502 카드사 장애.

### 멱등성 키를 DB로

```sql
INSERT INTO idempotency_keys (key, request_hash, status) VALUES ($1, $2, 'processing')
ON CONFLICT (key) DO NOTHING          -- 이미 있으면 아무것도 안 들어간다 (rowCount 0)
```

- 들어갔으면 처음 온 요청 → 처리 → 결과를 `done`으로 저장. 처리 전 거절(`HttpError`)이면 행을 지운다.
- 안 들어갔으면 저장된 행을 본다: 해시가 다르면 422, `processing`이면 409, `done`이면 저장된 응답.
- **PRIMARY KEY가 「처리 중」 표시 역할**을 한다. 두 요청이 동시에 INSERT해도 DB가 한쪽만 받아 주니 서버가 여러 대여도 통한다(커머스 주문서는 메모리 Map이라 서버 한 대에서만 통했다).
- 요청 해시는 메서드 + 경로 + 본문. 취소는 `paymentKey`가 경로에 있어서, 같은 키·같은 본문으로 다른 결제를 취소하면 422.
- 카드 거절(402)은 카드사까지 다녀온 「처리 끝난 결과」라 저장한다. 같은 키로 다시 와도 카드사를 부르지 않는다. 카드사 장애(502)는 저장하지 않는다.
- 키 행을 지우는 건 **처리 전 거절(`HttpError`)일 때만**이다. 그 밖의 에러(DB 연결 끊김 등)는 일이 이미 반영됐을 수 있어서 「처리 중」으로 남긴다. 같은 키로 다시 오면 409이고, 클라이언트는 결제를 조회해 확인한다(최종 리뷰에서 고친 구멍, 아래).
- 요청 해시는 객체 키를 정렬해서 만든다. 키 순서만 다른 같은 본문은 같은 요청이다.

### 동시 취소를 막는 두 방법

| | 방식 a: 행 잠금 (선택) | 방식 b: 조건부 UPDATE |
| --- | --- | --- |
| SQL | `SELECT … FOR UPDATE` → 코드에서 검사 → `INSERT` 이력 · `UPDATE` 잔액 | `UPDATE … SET balance = balance - $1 WHERE … AND balance >= $1 RETURNING *` |
| 동시에 두 개 오면 | 두 번째는 첫 번째가 COMMIT할 때까지 기다렸다가 바뀐 잔액을 읽는다 | DB가 한 문장 안에서 검사·차감, 두 번째는 조건에 걸려 0행 |
| 실패 이유 | 바로 안다 (없음 404 / 상태 409 / 잔액 400) | 0행이면 왜인지 다시 조회해야 한다 |

방식 a를 골랐다. 검사 흐름이 코드에 그대로 보이고, 실패 이유별 에러 코드를 바로 고를 수 있다. 이력 INSERT와 잔액 UPDATE는 반드시 **한 트랜잭션**으로 묶는다(실험 1 ② 참고).

### 카드사 호출은 트랜잭션 밖에서

1. `UPDATE payments SET status = 'IN_PROGRESS' WHERE … AND status = 'READY'` (바로 커밋, 0행이면 다른 요청이 먼저 잡았다)
2. 트랜잭션 없이 카드사 호출 (연결·잠금을 붙잡지 않는다)
3. 결과에 따라 `APPROVED` 또는 `ABORTED`

카드사가 끝내 응답하지 않으면 결제는 `IN_PROGRESS`로 남는다. 실제로는 카드사에 결과를 다시 물어보거나(재조회) 승인을 취소(망취소)하는 별도 처리가 필요하다. 이 실험에서는 502를 돌려주고, 같은 결제를 다시 승인하려 하면 409 `PAYMENT_IN_PROGRESS`.

### 인덱스와 cursor

- 인덱스는 컬럼 값으로 정렬해 둔 목록이다. `ORDER BY … LIMIT 20`이면 목록 끝에서 20개만 읽고 멈춘다.
- 복합 인덱스 `(a, b)`는 a로 먼저 정렬하고 같은 a 안에서 b로 정렬한다(전화번호부의 성 → 이름). 그래서 a 조건 없이 b만으로는 잘 못 쓴다.
- OFFSET N은 N개를 **읽고 버린다**. 뒤 페이지일수록 느려진다.
- cursor는 「지난 페이지 마지막 행 다음부터」를 인덱스에서 바로 찾는다. 같은 시각이 여러 개일 수 있어 `(requested_at, payment_key)`처럼 유일한 값을 붙여 순서를 정한다.
- cursor에는 DB가 준 시각 문자열(`requested_at::text`)을 그대로 담는다. JS `Date`는 밀리초까지만 담아 Postgres의 마이크로초가 잘리고, 페이지 사이에 빠짐·중복이 생긴다.

## 🔬 해본 것

1. Docker(OrbStack)로 PostgreSQL 18을 띄우고, 개발 DB와 테스트 DB를 나눴다. CI도 같은 Postgres 18을 서비스 컨테이너로 띄운다.
2. 스키마를 직접 설계했다. 금액은 `integer`, 시각은 `timestamptz`, 상태는 `CHECK`로 6개만, `order_id UNIQUE`, 잔액 `CHECK (0 ≤ balance ≤ amount)`, 취소 이력 FK. 제약이 잘못된 데이터를 막는지 테스트 5개로 확인했다.
3. 멱등성 키(`ON CONFLICT DO NOTHING`)와 승인(READY → IN_PROGRESS 조건부 UPDATE → 트랜잭션 밖 카드사 호출)을 쓰고 테스트 8개로 확인했다.
4. 부분·전체 취소를 `SELECT … FOR UPDATE` 트랜잭션으로 쓰고 테스트 8개로 확인했다. 동시 취소, 같은 키 재요청, 다른 결제에 같은 키, 연결 2개짜리 풀에서 실패 5번 뒤에도 서버가 살아 있는지.
5. 일부러 깨진 버전 두 개를 스크립트로 만들어 실제 API와 비교했다(아래 실험 1·2).
6. 결제 100만 건을 넣고 기간 검색 쿼리 4개를 인덱스 없이, 후보 4개로 각각 EXPLAIN ANALYZE 했다. 고른 인덱스를 `002_indexes.sql`로 남기고, cursor 페이지네이션을 테스트 5개로 확인했다.

## ✅ 결과 & 배운 점

### 실험 1: 잠금 없이 부분 취소를 동시에 두 번 (`npm run exp:cancel`)

50,000원 결제에 30,000원 취소 2건을 동시에. 정답은 한 건만 성공.

| 방식 | 요청 1 | 요청 2 | 남은 잔액 | 환불 합계 | 잔액 + 환불 |
| --- | --- | --- | --- | --- | --- |
| ① 잠금 없음, 읽은 잔액으로 덮어쓰기 | 성공 | 성공 | 20,000 | **60,000** | ❌ 80,000 |
| ② 잠금 없음, DB에서 빼기 | 실패 (CHECK) | 성공 | 20,000 | **60,000** | ❌ 80,000 |
| ③ 실제 API (`FOR UPDATE`) | 성공 | 실패 (잔액 초과) | 20,000 | 30,000 | ✅ 50,000 |

- **①은 아무 에러 없이 돈이 샌다.** 두 요청이 모두 잔액 50,000을 읽고 둘 다 「50,000 − 30,000 = 20,000」을 썼다. 잔액 20,000은 CHECK 범위 안이라 제약도 못 잡는다.
- **②가 예상 밖이었다.** 두 번째 UPDATE는 잔액이 −10,000이 되려다 CHECK 제약에 걸려 실패했는데, 그 요청이 먼저 넣은 **취소 이력은 그대로 남았다.** 이력 INSERT와 잔액 UPDATE가 한 트랜잭션이 아니어서다. CHECK 제약은 마지막 안전망일 뿐, 트랜잭션 없이는 데이터가 반쯤 쓰인다.
- ③은 두 번째 요청이 행 잠금에서 기다렸다가 바뀐 잔액(20,000)을 읽고 거절됐다.

### 실험 2: 카드사를 트랜잭션을 연 채로 기다리면 (`npm run exp:card`)

연결 5개짜리 풀, 승인 10건 동시, 카드사 3초. 0.5초 뒤 다른 요청이 `SELECT 1`.

| | 승인 10건 전체 | 그동안 들어온 `SELECT 1` |
| --- | --- | --- |
| (A) 트랜잭션을 연 채로 카드사 대기 | **6.1초** | **5,531ms** |
| (B) 실제 API (IN_PROGRESS 커밋 후 트랜잭션 밖에서 대기) | 3.1초 | 1ms |

(A)는 연결 5개가 3초씩 붙잡혀 승인이 두 번에 나눠 처리됐고(3초 + 3초), 그 사이 아무 상관 없는 조회도 연결을 못 받아 5.5초를 기다렸다. 실제 서비스라면 카드사 하나가 느려지는 순간 조회 API까지 같이 멈춘다. (B)는 연결을 상태를 바꾸는 순간에만 잠깐 쓴다.

### 실험 3: 인덱스 (결제 1,000,000건, `npm run db:explain`)

| 인덱스 | ① 한 달, 최신 20건 | ② ① + 승인만 | ③ OFFSET 100,000 | ④ cursor 같은 위치 |
| --- | --- | --- | --- | --- |
| 없음 | 63ms (전체 읽기) | 60ms | 161ms | 67ms |
| `(requested_at)` | 0.07ms | 0.04ms | 76ms | 0.05ms |
| `(requested_at, payment_key)` | 0.11ms | 0.05ms | 62ms | 0.03ms |
| `(status, requested_at)` | 22ms ⚠️ | 0.10ms | 133ms ⚠️ (전체 읽기) | 62ms ⚠️ (전체 읽기) |
| `(requested_at, status)` | 0.08ms | 0.11ms | 77ms | 0.07ms |
| **고른 것** `(requested_at DESC, payment_key DESC)` | 0.25ms | 0.09ms | 102ms | **0.035ms** |

- 인덱스 하나로 약 1,000배(63ms → 0.07ms). 인덱스가 없으면 100만 건을 다 읽고 정렬한다.
- `(status, requested_at)`은 상태를 지정한 ②만 빠르고, 상태 조건이 없는 ①③④는 다시 전체를 읽는다. **복합 인덱스는 앞 컬럼 조건이 있어야 쓴다.**
- **OFFSET은 인덱스가 있어도 느리다**(62~102ms). 100,020건을 읽고 100,000건을 버린다. cursor는 같은 위치를 0.03ms로, 약 2,000배 빠르다.
- 고른 인덱스: 쿼리의 정렬과 cursor 조건이 쓰는 `(requested_at, payment_key)` 순서 그대로. B-tree는 앞뒤 어느 쪽으로도 읽을 수 있어 두 컬럼 방향이 같으면 `ASC`여도 같지만, 쿼리와 똑같이 `DESC`로 적었다. 실행 시간은 캐시 상태에 따라 수십 ms씩 흔들린다(③ 62 ↔ 102ms).

### 최종 리뷰에서 찾은 구멍: COMMIT 뒤의 에러

처음 `runIdempotent`는 `work()`에서 어떤 에러가 나든 키 행을 지웠다. 「처리 전 거절은 저장하지 않는다」를 그렇게 구현한 것이다. 그런데 취소는 COMMIT한 **뒤에** 응답을 만들려고 결제를 다시 조회했다.

```
취소 COMMIT(잔액 차감) → 응답용 조회에서 DB 연결 끊김 → 키 행 삭제, 500
→ 클라이언트가 같은 키로 다시 → 처음 온 키로 보임 → 한 번 더 차감
```

멱등성 키가 막으려던 바로 그 일이다. 세 가지를 고쳤다.

1. 취소 응답을 COMMIT **전에** 같은 연결로 만든다. 승인은 `UPDATE … RETURNING *`로 바뀐 행을 바로 받아 응답을 만든다. 상태를 바꾼 뒤 따로 조회하는 지점을 없앴다.
2. 키 행은 `HttpError`(처리 전 거절)일 때만 지운다. 모르는 에러는 「처리 중」으로 남겨, 두 번 처리되는 쪽보다 409가 나는 쪽을 택했다. 테스트 `error after the side effect → key kept`.
3. 트랜잭션 중 연결이 죽으면 ROLLBACK도 실패한다. 원래 에러를 가리지 않게 ROLLBACK 에러는 삼키고, 망가진 연결은 `release(err)`로 버린다.

남는 한계: 「처리 중」으로 남은 키는 지금은 영원히 남는다. 실제로는 만료 시간(TTL)을 두고, 오래된 `processing` 키는 결제 상태를 확인해 정리하는 작업이 필요하다.

그 밖에 리뷰에서 고친 것: 조작한 cursor(`requestedAt: 'abc'`)와 100kb 넘는 본문이 500이던 것을 400·413으로, 시간대 없는 시각(`2026-01-01T00:00`)은 서버 시간대에 따라 범위가 달라져서 400으로.

### 그 밖에 배운 것

- **금액 타입**: 처음에 `numeric(10, 0)`으로 했다. `pg`는 `numeric`·`bigint`를 문자열로 돌려줘서 `50000 === '50000'`이 거짓이 된다. 원화 한 건은 `integer`(약 21억)로 충분하다.
- **이미 적용된 마이그레이션 파일을 고치면** 다시 실행되지 않는다(파일 이름으로 적용 여부를 기록). 개발 DB라 지우고 다시 만들었지만, 운영이라면 `002_...sql`로 `ALTER TABLE`을 새로 쓴다.
- **supertest는 `await`(또는 `.then`)를 해야 요청을 보낸다.** 「처리 중에 같은 키」 테스트에서 첫 요청을 기다리지 않고 만들기만 했더니 출발하지 않아서, 두 번째 요청이 먼저 승인됐다. 동시 요청 테스트는 정말 동시에 출발했는지부터 확인해야 한다.
- **테스트 기대값을 나온 결과에 맞추면 버그가 숨는다.** cursor 비교를 `>`로 잘못 썼을 때 기대값을 결과(`[10, 9]`, 9개 중 서로 다른 것 5개)에 맞춰 적었다. 문제 조건으로 먼저 계산하면(25건 = 10 + 10 + 5) 바로 드러난다.
- **macOS에서 Docker가 Desktop 폴더를 마운트하면** 권한 때문에 컨테이너가 멈출 수 있다. 테스트 DB 생성 SQL을 마운트하는 대신 코드(`test/globalSetup.ts`)에서 만들었다.

## 🔁 커머스 주문서와 연결할 때

- 커머스 주문서의 가짜 결제창(`/fake-pg`)이 이 서버의 `POST /v1/payments`(READY) → 승인 `POST /v1/payments/confirm`을 부르게 바꾼다. 쇼핑몰 쪽 주문·포인트·장바구니는 Next에 그대로 둔다.
- 쇼핑몰의 승인 멱등성 키(`confirm_${orderId}_${paymentKey}`)를 그대로 이 서버의 `Idempotency-Key`로 넘기면, 새로고침·StrictMode 중복 요청이 PG 쪽에서도 한 번만 처리된다.
- 아직 하지 않았다(선택 단계).

## 🔗 참고 링크

- [PostgreSQL: Explicit Locking (SELECT FOR UPDATE)](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL: INSERT … ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT)
- [PostgreSQL: Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- [PostgreSQL: Multicolumn Indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [node-postgres: Transactions](https://node-postgres.com/features/transactions)
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
