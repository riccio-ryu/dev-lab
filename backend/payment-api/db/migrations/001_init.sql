-- ✍️ Task 2: 스키마. 테이블·컬럼 이름은 그대로 두고 ??? 를 채운다.

-- 결제 한 건 (PG사가 발급)
CREATE TABLE payments (
  payment_key    text PRIMARY KEY,
  order_id       text NOT NULL UNIQUE,                  -- 가맹점 주문번호: 같은 주문으로 결제를 두 번 만들 수 없게
  order_name     text NOT NULL,
  amount         integer NOT NULL CHECK (amount > 0),     -- integer: pg가 숫자로 돌려준다 (numeric·bigint는 문자열)
  balance_amount integer NOT NULL,                       -- 취소하고 남은 금액
  status         text NOT NULL CHECK (status IN ('READY', 'IN_PROGRESS', 'APPROVED', 'PARTIAL_CANCELED', 'CANCELED', 'ABORTED')),
  requested_at   timestamptz NOT NULL DEFAULT NOW(),     -- 시각 타입: timestamp / timestamptz 중?
  approved_at    timestamptz,                                     -- 승인 전에는 비어 있다
  CHECK (balance_amount >= 0 AND balance_amount <= amount) -- balance_amount는 0 이상, amount 이하
);

-- 취소 이력 (부분 취소는 여러 줄)
CREATE TABLE payment_cancels (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payment_key   text NOT NULL REFERENCES payments(payment_key), -- payments에 있는 결제만 (FK)
  cancel_amount integer NOT NULL CHECK (cancel_amount > 0), -- 1원 이상
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT NOW()
);

-- 멱등성 키 (승인·취소 요청이 두 번 와도 한 번만 처리)
CREATE TABLE idempotency_keys (
  key             text PRIMARY KEY,
  request_hash    text NOT NULL,
  status text NOT NULL CHECK (status IN ('processing', 'done')),
  response_status integer,                                    -- 처리 끝난 뒤에만 채운다 (비어 있어도 됨)
  response_body   jsonb,                                    -- 응답 JSON을 그대로 저장
  created_at      timestamptz NOT NULL DEFAULT NOW()
);
