# 커머스 주문서 실험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `frontend/commerce-checkout/`에 장바구니 → 주문서 → 가짜 결제창 → 승인 흐름을 만들고, 금액 계산·중복 결제 방지·실패 처리를 직접 구현하고 확인한다.

**Architecture:** Next 16 App Router 한 앱 안에 화면과 가짜 서버(Route Handler)를 같이 둔다. 서버 로직은 `src/server/`에 저장소를 인자로 받는 함수로 두어 Vitest로 바로 테스트하고, Route Handler는 요청을 풀어 이 함수를 부르기만 한다. 금액 계산 `calculateTotal`은 `src/lib/`에 두어 화면과 서버가 같이 쓴다.

**Tech Stack:** Node 24, npm, Next 16.5, React 19, TypeScript ~5.9.3, @tanstack/react-query 5, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-commerce-checkout-design.md`

## Global Constraints

- 폴더 `frontend/commerce-checkout/`, 브랜치 `feature/fe/commerce-checkout-01`.
- `package.json`: `"name": "commerce-checkout-lab"`, `"private": true`, `"type": "module"`, `"engines": { "node": ">=24" }`. `.nvmrc` `24.15.0`. 버전은 `frontend/ab-test`와 같게(next `^16.5.0`, react·react-dom `^19.3.1`, typescript `~5.9.3`, vitest는 ab-test 버전). 스크립트 `dev`·`build`·`start`·`test`(`vitest run`)·`typecheck`(`tsc --noEmit`).
- 가짜 데이터: 상품 `tshirt` 티셔츠 29,000 / `jeans` 청바지 59,000 / `socks` 양말 3,000. 처음 장바구니 tshirt 1, socks 2. 쿠폰 `FIX5000`(정액 5,000, 상품 합계 30,000 이상), `RATE10`(정률 10%, 최대 10,000, 상품 합계 50,000 이상). 보유 포인트 7,000.
- 금액 규칙: 쿠폰 할인 **후** 금액 50,000 이상이면 배송비 0, 아니면 3,000. 정률 할인은 원 단위 내림. 포인트 ≤ 보유, ≤ (할인 후 + 배송비 − 100). 최종 최소 100원.
- 저장소는 `globalThis`에 둔다(개발 서버가 모듈을 다시 불러와도 유지).
- 주문 상태 `READY` → `PAID` | `FAILED`. 포인트 차감·쿠폰 사용·장바구니 비우기는 **승인 성공 때만**.
- 멱등성 저장: 처리를 끝낸 결과만. 처리 전 거절과 `IN_PROGRESS` 409는 저장하지 않는다.
- 담당: ✍️ = **사용자**(`calculateTotal`과 테스트, `createOrder`·`confirmPayment`의 멱등성 부분과 테스트, 결제 버튼 잠금, 승인 키 선택, 낙관적 업데이트 되돌리기, README 「해본 것」「결과 & 배운 점」). ✍️ 단계는 Claude가 `???` 빈칸 뼈대와 「이것들을 다 쓰세요」 목록으로 안내한다. 나머지는 Claude.
- ✍️ 함수는 사용자가 채우기 전까지 `throw new Error('TODO: ✍️ <함수 이름>')`, 테스트는 `it.todo`로 두어 `typecheck`·`test`가 항상 통과하게 한다.
- 커밋은 사용자가 직접 한다. Claude는 커밋 메시지와 `git add` 대상만 제안한다.
- 공개 저장소: 회사 이름·지원 동기는 어떤 파일에도 쓰지 않는다.

## Review Focus

1. **StrictMode에서 성공 페이지 effect가 두 번 돈다** → 승인 요청 2개가 동시에 온다. 승인은 한 번만, 포인트 차감도 한 번만이어야 한다. → Task 5 테스트 `concurrent confirm`.
2. **주문 생성 때 포인트·쿠폰을 깎는 실수** → 결제창을 닫으면 포인트가 사라진다. → Task 4 테스트 `does not deduct point on create`.
3. **주문 생성 뒤 장바구니가 바뀌는 경우**(다른 탭에서 수량 변경) → 승인은 주문에 저장된 금액으로 판단해야 한다. 장바구니를 다시 계산하면 정상 결제가 거절된다. → Task 5 테스트 `uses order total, not current cart`.
4. **타임아웃 뒤 화면이 새 키로 다시 승인을 보내는 것** → 서버는 늦게라도 처리를 끝낸다. 화면은 재요청 대신 주문 상태를 조회해야 한다. → Task 2(Claude가 만드는 성공 페이지), Task 7 시나리오 8.
5. **개발 서버가 Route Handler 모듈을 다시 불러와 저장소가 비는 것** → 새로고침 실험이 거짓으로 통과/실패한다. → Task 1 `globalThis` 저장소 + 테스트 `getStore returns same instance`.

---

## File Structure

```
frontend/commerce-checkout/
├── package.json · .nvmrc · tsconfig.json · next.config.ts · vitest.config.ts · README.md
└── src/
    ├── lib/
    │   ├── types.ts            타입 전부
    │   ├── format.ts(+test)    formatPrice (pnpm-turborepo-vitest에서 복사, -0원 수정)
    │   ├── pricing.ts(+test)   ✍️ calculateTotal, PricingError
    │   ├── confirmKey.ts       ✍️ getConfirmKey
    │   └── api.ts              화면이 부르는 fetch 함수
    ├── server/
    │   ├── store.ts(+test)     getStore, resetStore, 시드 데이터
    │   ├── cart.ts             getCart, setQuantity
    │   ├── orders.ts(+test)    ✍️ createOrder, authorize, ✍️ confirmPayment, getOrder
    │   └── respond.ts          ApiResult → NextResponse
    └── app/
        ├── layout.tsx · providers.tsx (QueryClientProvider) · ResetButton.tsx
        ├── page.tsx (→ /cart 링크) · cart/page.tsx · checkout/page.tsx
        ├── fake-pg/page.tsx · checkout/success/page.tsx · checkout/fail/page.tsx
        └── api/ cart/route.ts · cart/items/[productId]/route.ts · orders/route.ts
                 orders/[orderId]/route.ts · fake-pg/authorize/route.ts
                 payments/confirm/route.ts · dev/reset/route.ts
.github/workflows/commerce-checkout.yml
```

## Shared Interfaces (`src/lib/types.ts`, Task 1에서 만든다)

```ts
export type ProductId = 'tshirt' | 'jeans' | 'socks'
export type Product = { id: ProductId; name: string; price: number }
export type CartLine = { productId: ProductId; name: string; price: number; quantity: number }
export type CouponCode = 'FIX5000' | 'RATE10'
export type Coupon = { code: CouponCode; kind: 'fixed' | 'rate'; value: number; minSubtotal: number; maxDiscount: number | null; used: boolean }
export type AmountBreakdown = { subtotal: number; couponDiscount: number; shippingFee: number; pointUsed: number; total: number }
export type OrderStatus = 'READY' | 'PAID' | 'FAILED'
export type Order = { orderId: string; orderName: string; status: OrderStatus; breakdown: AmountBreakdown; couponCode: CouponCode | null; approvedAt: string | null }
export type ApiResult = { status: number; body: unknown }
export type PricingErrorCode = 'COUPON_MIN_NOT_MET' | 'COUPON_USED' | 'POINT_INVALID' | 'POINT_EXCEEDS_OWNED' | 'POINT_EXCEEDS_LIMIT'
```

`Store` (`src/server/store.ts`):

```ts
type Store = {
  products: Map<ProductId, Product>
  cart: Map<ProductId, number>                 // 수량
  ownedPoint: number
  coupons: Map<CouponCode, Coupon>
  orders: Map<string, Order>
  payments: Map<string, { orderId: string; amount: number }>   // paymentKey → 승인 대기
  orderKeys: Map<string, { fingerprint: string; result: ApiResult }>
  confirmKeys: Map<string, { state: 'processing' } | { state: 'done'; result: ApiResult }>
}
```

에러 응답 본문은 모두 `{ code: string, message: string }`.

---

### Task 1: 앱 뼈대·저장소·formatPrice·CI (Claude)

**Files:**
- Create: `package.json`, `.nvmrc`, `tsconfig.json`(ab-test와 같게, `@/*` → `./src/*`), `next.config.ts`(빈 설정), `vitest.config.ts`(ab-test와 같게 + `@` 별칭)
- Create: `src/lib/types.ts`(위 Shared Interfaces 그대로), `src/lib/format.ts`, `src/lib/format.test.ts`, `src/server/store.ts`, `src/server/store.test.ts`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`(제목 「커머스 주문서 실험」)
- Create: `.github/workflows/commerce-checkout.yml` — `eslint-rules.yml`을 본떠 `paths: ['frontend/commerce-checkout/**', '.github/workflows/commerce-checkout.yml']`, `working-directory: frontend/commerce-checkout`, `npm ci` → `npm run typecheck` → `npm test`. 맨 위 주석에 「필수 검사 아님(paths가 걸려 있어서)」.

**Interfaces:**
- Produces: `formatPrice(amount: number): string`, `getStore(): Store`, `resetStore(): void`, 위 타입 전부.

- [ ] **Step 1: 테스트 먼저**

```ts
// format.test.ts
it('formats with comma and 원', () => expect(formatPrice(35000)).toBe('35,000원'))
it('rounds -0.4 to 0원, not -0원', () => expect(formatPrice(-0.4)).toBe('0원'))
it('throws on NaN', () => expect(() => formatPrice(NaN)).toThrow(TypeError))
// store.test.ts
it('getStore returns same instance', () => expect(getStore()).toBe(getStore()))
it('seed: cart tshirt 1, socks 2, point 7000, coupons unused', ...)
it('resetStore restores seed after changes', ...)   // cart.set·ownedPoint 바꾼 뒤 reset → 시드와 같음
```

- [ ] **Step 2:** `npm install` 후 `npm test` → 위 테스트가 모듈 없음으로 FAIL.
- [ ] **Step 3:** `format.ts`(pnpm-turborepo-vitest의 `formatPrice` 복사, `Math.round(amount) || 0`), `store.ts`(`globalThis.__checkoutStore ??= createSeed()`) 구현.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run build` → 모두 통과.
- [ ] **Step 5: Commit** — `git add frontend/commerce-checkout .github/workflows/commerce-checkout.yml` / `feat(commerce-checkout): Next 앱 뼈대, 저장소, formatPrice, CI`

### Task 2: 가짜 서버 API·화면 (Claude)

**Files:**
- Create: `src/server/cart.ts`, `src/server/orders.ts`, `src/server/respond.ts`, `src/server/orders.test.ts`(Claude 몫 테스트만, ✍️ 테스트는 `it.todo`)
- Create: `src/lib/pricing.ts`(stub), `src/lib/pricing.test.ts`(`it.todo`만), `src/lib/confirmKey.ts`(stub), `src/lib/api.ts`
- Create: Route Handler 7개, 화면 6개, `providers.tsx`, `ResetButton.tsx`

**Interfaces:**
- Produces (Claude 구현):
  - `getCart(store): { lines: CartLine[]; ownedPoint: number; coupons: Coupon[] }`
  - `setQuantity(store, productId: string, quantity: number): ApiResult` — 1~10 정수만 200(`getCart` 결과), 10 초과 400 `OUT_OF_STOCK`, 0 이하·정수 아님 400 `INVALID_QUANTITY`, 없는 상품 404
  - `authorize(store, input: { orderId: string; amount: number; result: 'success' | 'insufficient_balance' }): ApiResult` — 주문이 READY가 아니면 409 `ORDER_NOT_READY`, amount ≠ 주문 total이면 400 `AMOUNT_MISMATCH`. success: `paymentKey`(`pay_` + uuid) 발급, `payments`에 저장, 200 `{ redirectUrl: '/checkout/success?orderId=…&paymentKey=…&amount=…' }`. insufficient_balance: 주문 FAILED, 200 `{ redirectUrl: '/checkout/fail?code=INSUFFICIENT_BALANCE&orderId=…' }`
  - `getOrder(store, orderId): ApiResult` — 200 `Order` | 404
  - `POST /api/dev/reset` → `resetStore()`, 204
- Produces (stub, ✍️ 나중 Task):
  - `calculateTotal(lines: CartLine[], coupon: Coupon | null, point: number, ownedPoint: number): AmountBreakdown` + `class PricingError extends Error { code: PricingErrorCode }` (Task 3)
  - `createOrder(store, idempotencyKey: string, input: { couponCode: CouponCode | null; point: number; expectedTotal: number }): ApiResult` (Task 4)
  - `confirmPayment(store, idempotencyKey: string, input: { orderId: string; paymentKey: string; amount: number }, opts?: { delayMs?: number }): Promise<ApiResult>` (Task 5)
  - `getConfirmKey(params: { orderId: string; paymentKey: string }): string` (Task 5)
- Route Handler: 헤더 `Idempotency-Key`가 없으면 400 `IDEMPOTENCY_KEY_REQUIRED`. `POST /api/payments/confirm?scenario=timeout`이면 `delayMs: 10000`. stub이 던진 TODO 에러는 501 `{ code: 'TODO' }`로 돌려준다.

화면 동작 (Claude):
- `/cart`: `useQuery(['cart'])`, ± 버튼은 `useMutation`(PATCH). 낙관적 업데이트 자리는 `onMutate`/`onError`에 `// ✍️ Task 6` 주석만, 지금은 성공 후 `invalidateQueries`.
- `/checkout`: 쿠폰 select(사용됨은 disabled), 포인트 input, `calculateTotal`로 금액 내역(PricingError면 메시지 표시, TODO면 「✍️ calculateTotal 미구현」). 키는 `useState(() => crypto.randomUUID())`. 「결제하기」 → `POST /api/orders` → `/fake-pg?orderId&amount`로 이동. 버튼 잠금 자리는 `// ✍️ Task 4`.
- `/fake-pg`: 주문명·금액, 버튼 3개(성공/잔액 부족 → authorize 후 `location.assign(redirectUrl)`, 창 닫기 → `/checkout`).
- `/checkout/success`: 쿼리에서 orderId·paymentKey·amount, `scenario`. 마운트 시 `useMutation`으로 confirm(`AbortSignal.timeout(5000)`). TimeoutError면 「확인 중」 + `useQuery(['order', orderId], { refetchInterval: 2000 })`로 PAID까지 조회(**재승인 요청 안 함**). 성공하면 금액·승인 시각, `invalidateQueries(['cart'])`.
- `/checkout/fail`: code·orderId, 장바구니 링크.
- 모든 화면 구석에 `ResetButton`(reset 후 `queryClient.clear()`).

- [ ] **Step 1: Claude 몫 서버 테스트 먼저** (`orders.test.ts`, `beforeEach(resetStore)`; 주문은 테스트 안에서 `store.orders.set`으로 직접 넣는다)

```ts
it('setQuantity: 11 → 400 OUT_OF_STOCK, cart unchanged')
it('setQuantity: 0 / 1.5 → 400 INVALID_QUANTITY')
it('authorize success: issues paymentKey, redirectUrl has orderId, paymentKey, amount')
it('authorize insufficient_balance: order FAILED, redirect to /checkout/fail, point and cart unchanged')
it('authorize amount mismatch → 400 AMOUNT_MISMATCH')
it('authorize on PAID order → 409 ORDER_NOT_READY')
it('getOrder unknown → 404')
it.todo('✍️ Task 4 / Task 5 tests')
```

- [ ] **Step 2:** `npm test` → 새 테스트 FAIL(함수 없음).
- [ ] **Step 3:** 서버 함수·stub·Route Handler·화면 구현.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run build` 통과. `npm run dev` → `/cart`에 티셔츠 1·양말 2, `/checkout`에 「✍️ calculateTotal 미구현」, 수량 11 → 에러 표시 후 원래대로(invalidate).
- [ ] **Step 5: Commit** — `feat(commerce-checkout): 가짜 주문·결제창·승인 API와 화면 (✍️ 자리는 TODO)`

### Task 3: 금액 계산 (✍️ 사용자)

**Files:** Modify `src/lib/pricing.ts`, `src/lib/pricing.test.ts`

Claude가 빈칸 뼈대(`it('…', () => { const r = calculateTotal(???); expect(???).toBe(???) })`)를 주고, 사용자가 **이 테스트를 다 쓴다** (`L = { tshirt: 29000, jeans: 59000, socks: 3000 }`, 보유 7,000):

| 테스트 | 입력 | 기대 |
| --- | --- | --- |
| 상품 합계·배송비 | tshirt 1, socks 2, 쿠폰 없음, 포인트 0 | subtotal 35,000, shipping 3,000, total 38,000 |
| 배송비 경계 | tshirt 1, socks 7, 없음 | subtotal 50,000, shipping 0, total 50,000 |
| 할인 **후** 기준 배송비 | tshirt 1, socks 7, FIX5000 | discount 5,000, shipping 3,000, total 48,000 |
| FIX5000 최소 금액 | tshirt 1 (29,000), FIX5000 | `PricingError` `COUPON_MIN_NOT_MET` |
| RATE10 내림 | jeans 1, socks 1 (62,000), RATE10 | discount 6,200, shipping 0, total 55,800 |
| RATE10 최대 | jeans 2 (118,000), RATE10 | discount 10,000 |
| 사용된 쿠폰 | FIX5000 `used: true` | `COUPON_USED` |
| 포인트 정상 | tshirt 1, socks 2, 포인트 3,000 | pointUsed 3,000, total 35,000 |
| 포인트 형식 | −1, 1.5 | `POINT_INVALID` |
| 보유 초과 | 포인트 7,001 | `POINT_EXCEEDS_OWNED` |
| 최소 결제 100원 | socks 1 (3,000 + 배송 3,000), 포인트 5,900 → total 100 / 포인트 6,000 → | 100 / `POINT_EXCEEDS_LIMIT` |

- [ ] **Step 1 (✍️):** 위 테스트를 쓰고 `npm test` → FAIL(TODO 에러) 확인.
- [ ] **Step 2 (✍️):** `calculateTotal`·`PricingError` 구현 → `npm test` 통과.
- [ ] **Step 3 (Claude 확인):** `npm run typecheck`, `/checkout` 금액 내역이 쿠폰·포인트에 따라 바뀌는지.
- [ ] **Step 4: Commit** — `feat(commerce-checkout): 쿠폰·포인트·배송비 금액 계산과 테스트`

### Task 4: 주문 생성 멱등성·결제 버튼 잠금 (✍️ 사용자)

**Files:** Modify `src/server/orders.ts`(`createOrder`), `src/server/orders.test.ts`, `src/app/checkout/page.tsx`

`createOrder` 동작 (Claude가 빈칸 뼈대 제공):
1. 같은 키가 `orderKeys`에 있으면: 본문 fingerprint(`JSON.stringify({ couponCode, point, expectedTotal })`)가 같으면 저장된 결과 그대로, 다르면 422 `IDEMPOTENCY_KEY_REUSED`.
2. 장바구니가 비었으면 400 `EMPTY_CART`. 쿠폰 코드가 없는 코드면 400 `COUPON_NOT_FOUND`.
3. `calculateTotal`(PricingError → 400 `{ code: err.code }`) 결과 total ≠ expectedTotal → 409 `TOTAL_MISMATCH`.
4. 주문 READY 저장(`orderName`: 「티셔츠 외 1건」 형식), 201 `{ orderId, total, orderName }`, `orderKeys`에 저장(성공만).

사용자가 **이 테스트를 다 쓴다**:
- `same key twice → same orderId, orders.size === 1`
- `same key, different point → 422 IDEMPOTENCY_KEY_REUSED`
- `wrong expectedTotal → 409 TOTAL_MISMATCH, no order created`
- `different key → new order (2 orders)`
- `empty cart → 400 EMPTY_CART`
- `does not deduct point on create` — 포인트 3,000으로 생성 뒤 `ownedPoint === 7000`, 쿠폰 `used === false`, 장바구니 그대로 (Review Focus 2)

- [ ] **Step 1 (✍️):** `it.todo`를 위 테스트로 바꾸고 FAIL 확인.
- [ ] **Step 2 (✍️):** `createOrder` 구현 → 통과.
- [ ] **Step 3 (✍️):** `/checkout` 「결제하기」 잠금: 요청 중(`mutation.isPending`)이거나 성공 후 이동 중이면 `disabled`, 문구 「결제 진행 중…」.
- [ ] **Step 4 (Claude 확인):** `npm test && npm run typecheck`, 브라우저에서 결제하기 → `/fake-pg`까지 이동.
- [ ] **Step 5: Commit** — `feat(commerce-checkout): 주문 생성 멱등성 키와 결제 버튼 잠금`

### Task 5: 승인 멱등성·승인 키 (✍️ 사용자)

**Files:** Modify `src/server/orders.ts`(`confirmPayment`), `src/server/orders.test.ts`, `src/lib/confirmKey.ts`

`confirmPayment` 동작 (Claude가 빈칸 뼈대 제공):
1. `confirmKeys`에 `done`이면 저장된 결과, `processing`이면 409 `IN_PROGRESS`(저장 안 함).
2. 검사(실패해도 저장 안 함): 주문 없음 404, READY 아님 409 `ORDER_NOT_READY`, `payments.get(paymentKey)?.orderId !== orderId` → 400 `INVALID_PAYMENT_KEY`, amount ≠ **주문의** total → 400 `AMOUNT_MISMATCH`.
3. `processing` 표시 → `delayMs`만큼 대기 → 주문 PAID·`approvedAt`, `ownedPoint -= pointUsed`, 쿠폰 used, 장바구니 비움, `payments`에서 삭제 → 200 `{ orderId, status: 'PAID', total, approvedAt }` → `done`으로 저장.

사용자가 **이 테스트를 다 쓴다** (주문은 `createOrder` + `authorize`로 만든다):
- `success → PAID, cart empty, point deducted, coupon used`
- `same key again → same body, point deducted once`
- `amount mismatch → 400, then correct request → 200` (스펙 시나리오 5)
- `wrong paymentKey → 400 INVALID_PAYMENT_KEY`
- `FAILED order → 409 ORDER_NOT_READY`
- `concurrent confirm` — `Promise.all`로 같은 키 2번(`delayMs: 50`) → 하나 200, 하나 409 `IN_PROGRESS`, 포인트 한 번만 차감 (Review Focus 1)
- `uses order total, not current cart` — 주문 생성 뒤 `setQuantity`로 장바구니 변경 → 주문 total로 승인 200 (Review Focus 3)

- [ ] **Step 1 (✍️):** 테스트 쓰고 FAIL 확인.
- [ ] **Step 2 (✍️):** `confirmPayment` 구현 → 통과.
- [ ] **Step 3 (✍️):** `getConfirmKey` — 새로고침해도 같은 값. 무엇으로 했는지와 이유를 README 「해본 것」에 메모.
- [ ] **Step 4 (Claude 확인):** `npm test && npm run typecheck && npm run build`, 브라우저로 결제 성공까지.
- [ ] **Step 5: Commit** — `feat(commerce-checkout): 승인 멱등성 (새로고침·동시 요청)`

### Task 6: 수량 변경 낙관적 업데이트 (✍️ 사용자)

**Files:** Modify `src/app/cart/page.tsx`

- [ ] **Step 1 (✍️):** `useMutation`에 채운다 (Claude가 `???` 뼈대 제공):
  - `onMutate`: `cancelQueries(['cart'])` → 이전 값 `getQueryData` 보관 → `setQueryData`로 수량 바로 바꿈 → `{ previous }` 반환
  - `onError`: `setQueryData(['cart'], context.previous)` + 에러 메시지
  - `onSettled`: `invalidateQueries(['cart'])`
- [ ] **Step 2 (Claude 확인):** `npm run typecheck`. 브라우저에서 수량 10 → 11: 숫자가 11로 바뀌었다가 10으로 돌아오고 「재고 부족」. Network 탭 느린 3G로 보면 더 잘 보인다.
- [ ] **Step 3: Commit** — `feat(commerce-checkout): 수량 변경 낙관적 업데이트와 되돌리기`

### Task 7: 시나리오 확인·README·로드맵 (Claude 구성, ✍️ 결과)

**Files:**
- Create: `frontend/commerce-checkout/README.md` — 다른 실험과 같은 구성: 왜 / 개념(서버가 금액을 정하는 이유, 2단계 PG 흐름 그림, 멱등성 키, 버튼 잠금만으로 안 되는 이유, 낙관적 업데이트) / 실행 방법 / 구조(누가 무엇을 부르나 표) / 해본 것(✍️) / 결과 & 배운 점(✍️) / 13-1로 바꿀 때
- Modify: 루트 `README.md`(실험 목록·바로 가기), `ROADMAP.md`(커머스 주문서 「끝남」)

- [ ] **Step 1 (✍️):** `npm run build && npm start`(시나리오 4만 `npm run dev`)로 스펙 「확인 방법」 1~9를 하나씩 하고 결과를 메모. 시나리오 1·2·4는 Network 탭에서 요청 수와 응답 코드를 본다.
- [ ] **Step 2 (Claude):** README 뼈대·루트 문서. `npm test && npm run typecheck && npm run build` 통과.
- [ ] **Step 3 (✍️):** 「해본 것」「결과 & 배운 점」 작성.
- [ ] **Step 4: Commit** — `docs(commerce-checkout): 개념 정리·해본 것·배운 점, 로드맵 갱신`
