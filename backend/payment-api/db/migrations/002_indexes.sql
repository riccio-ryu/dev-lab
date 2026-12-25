-- ✍️ Task 7: 기간 검색용 인덱스. EXPLAIN 비교(README 표) 뒤 고른 것을 ??? 에 적는다.
-- 쿼리: WHERE requested_at 범위 [AND status = ?] [AND (requested_at, payment_key) < cursor]
--       ORDER BY requested_at DESC, payment_key DESC LIMIT n
CREATE INDEX payments_requested_at_idx ON payments (requested_at DESC, payment_key DESC);
