const { query } = require('../backend/src/config/db');

const sql = `
SELECT c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE,
       CASE WHEN pk.COLUMN_NAME IS NOT NULL THEN 1 ELSE 0 END AS is_pk,
       CASE WHEN fk.parent_column IS NOT NULL THEN 1 ELSE 0 END AS is_fk,
       fk.ref_table, fk.ref_column
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN (
  SELECT ku.TABLE_NAME, ku.COLUMN_NAME
  FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc
  JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE ku ON tc.CONSTRAINT_NAME = ku.CONSTRAINT_NAME
  WHERE tc.CONSTRAINT_TYPE = 'PRIMARY KEY'
) pk ON pk.TABLE_NAME = c.TABLE_NAME AND pk.COLUMN_NAME = c.COLUMN_NAME
LEFT JOIN (
  SELECT OBJECT_NAME(fk.parent_object_id) AS parent_table,
         pc.name AS parent_column,
         OBJECT_NAME(fk.referenced_object_id) AS ref_table,
         rc.name AS ref_column
  FROM sys.foreign_keys fk
  JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
  JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
  JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
) fk ON fk.parent_table = c.TABLE_NAME AND fk.parent_column = c.COLUMN_NAME
WHERE c.TABLE_NAME IN (
  'roles','users','user_sessions','categories','category_attributes','products','product_images',
  'product_variants','product_attribute_values','ai_image_embeddings','product_reviews','review_likes',
  'wishlists','product_interactions','orders','order_items','order_status_history','payment_transactions',
  'refund_records','sepay_checkout_sessions','sepay_checkout_transfers','sepay_unmatched_transactions',
  'inventory_imports','inventory_import_lines','inventory_units','inventory_unit_allocations',
  'inventory_unit_events','inventory_movements','ai_chat_sessions','ai_chat_messages','user_events',
  'user_search_history','user_behavior_daily','voucher_templates','voucher_campaigns',
  'voucher_issuance_batches','voucher_issuance_recipients','customer_vouchers','voucher_notifications',
  'voucher_email_deliveries','voucher_audit_logs','coupons','blogs','contact_inquiries','newsletter_subscribers',
  'tracking_consents','abandoned_carts','account_status_history','membership_history'
)
ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION;
`;

query(sql).then(result => {
  const grouped = {};
  for (const row of result.recordset) {
    (grouped[row.TABLE_NAME] ||= []).push(row);
  }
  console.log(JSON.stringify(grouped, null, 2));
  process.exit(0);
}).catch(error => { console.error(error); process.exit(1); });
