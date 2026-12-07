-- Queue legacy cancellations for review. This does not transfer money or change inventory.
-- Keep this migration safe when it is executed before the later refund-workflow migration.
IF COL_LENGTH('dbo.orders', 'refund_eligible') IS NULL
    ALTER TABLE dbo.orders ADD refund_eligible BIT NOT NULL CONSTRAINT DF_orders_refund_eligible DEFAULT (1);
GO

INSERT INTO dbo.refund_records (refund_code, order_id, amount, reason, status)
SELECT CONCAT('RF-CANCEL-', o.id), o.id, balance.amount,
    N'Đơn đã hủy trước khi có luồng hoàn tiền. Cần đối chiếu giao dịch gốc trước khi xác nhận.', 'PENDING'
FROM dbo.orders o
OUTER APPLY (
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM dbo.payment_transactions
    WHERE order_id = o.id AND status IN ('SUCCESS', 'OVERPAYMENT_OR_EXTRA', 'LATE_PAYMENT')
) received
OUTER APPLY (
    SELECT COALESCE(SUM(amount), 0) AS total FROM dbo.refund_records
    WHERE order_id = o.id AND status IN ('PENDING', 'CONFIRMED')
) refunds
CROSS APPLY (
    SELECT COALESCE(NULLIF(received.total, 0), CASE WHEN o.payment_status = 'PAID' THEN o.total_amount ELSE 0 END)
        - refunds.total AS amount
) balance
WHERE o.status = 'CANCELLED' AND COALESCE(o.refund_eligible, 1) = 1
    AND o.payment_status IN ('PAID', 'PARTIALLY_PAID')
    AND balance.amount > 0
    AND NOT EXISTS (
        SELECT 1 FROM dbo.refund_records existing WHERE existing.refund_code = CONCAT('RF-CANCEL-', o.id)
    );
