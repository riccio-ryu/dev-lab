import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPool } from "../src/db.ts";
import { resetDb } from "./helpers.ts";

// ── 준비물 (그대로 쓰면 된다) ─────────────────────────────
const pool = createPool(process.env.DATABASE_URL_TEST!);
beforeEach(() => resetDb(pool));
afterAll(() => pool.end());

type PaymentInput = {
  paymentKey: string;
  orderId: string;
  amount: number;
  balanceAmount: number;
  status: string;
};
const base: PaymentInput = {
  paymentKey: "pay_1",
  orderId: "order_1",
  amount: 50000,
  balanceAmount: 50000,
  status: "APPROVED",
};

function insertPayment(over: Partial<PaymentInput> = {}) {
  const p = { ...base, ...over };
  return pool.query(
    "INSERT INTO payments (payment_key, order_id, order_name, amount, balance_amount, status) VALUES ($1, $2, $3, $4, $5, $6)",
    [
      p.paymentKey,
      p.orderId,
      "티셔츠 외 1건",
      p.amount,
      p.balanceAmount,
      p.status,
    ],
  );
}

// 쿼리가 실패하면 Postgres 에러 코드(SQLSTATE)를 돌려준다. 성공하면 undefined
async function errorCode(
  run: () => Promise<unknown>,
): Promise<string | undefined> {
  try {
    await run();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return undefined;
}
// ─────────────────────────────────────────────────────────

describe("schema", () => {
  it("accepts a valid payment", async () => {
    expect(await errorCode(() => insertPayment())).toBeUndefined();
  });

  it("rejects balance_amount greater than amount", async () => {
    expect(await errorCode(() => insertPayment({ balanceAmount: 60000 }))).toBe(
      "23514",
    );
  });

  it("rejects unknown status", async () => {
    expect(await errorCode(() => insertPayment({ status: "UNKNOWN" }))).toBe(
      "23514",
    );
  });

  it("rejects duplicate order_id", async () => {
    await insertPayment();
    expect(
      await errorCode(() =>
        insertPayment({ paymentKey: "pay_2", orderId: "order_1" }),
      ),
    ).toBe("23505");
  });

  it("rejects cancel for unknown payment_key", async () => {
    const run = () =>
      pool.query(
        "INSERT INTO payment_cancels (payment_key, cancel_amount, reason) VALUES ($1, $2, $3)",
        ["pay_unknown", 10000, "고객 요청"],
      );
    expect(await errorCode(run)).toBe("23503");
  });
});
