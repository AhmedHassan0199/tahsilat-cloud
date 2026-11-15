-- A serial charge belongs to the first-created invoice that uses a supply order.
-- Preserve the original charge values, remove duplicates, and recalculate invoice totals.
CREATE TABLE _serial_charge_backfill_0035 (
  supply_order_id INTEGER PRIMARY KEY,
  owner_invoice_id INTEGER NOT NULL,
  owner_item_id INTEGER NOT NULL,
  serial_color_price REAL NOT NULL,
  serial_colors_count REAL NOT NULL,
  serial_total REAL NOT NULL
);

INSERT INTO _serial_charge_backfill_0035(
  supply_order_id,owner_invoice_id,owner_item_id,serial_color_price,serial_colors_count,serial_total
)
SELECT
  linked.supply_order_id,
  (
    SELECT owner.invoice_id
    FROM invoice_items owner JOIN invoices owner_invoice ON owner_invoice.id=owner.invoice_id
    WHERE owner.supply_order_id=linked.supply_order_id
    ORDER BY owner_invoice.created_at,owner_invoice.id,owner.line_no,owner.id LIMIT 1
  ),
  (
    SELECT owner.id
    FROM invoice_items owner JOIN invoices owner_invoice ON owner_invoice.id=owner.invoice_id
    WHERE owner.supply_order_id=linked.supply_order_id
    ORDER BY owner_invoice.created_at,owner_invoice.id,owner.line_no,owner.id LIMIT 1
  ),
  COALESCE(MAX(CASE WHEN linked.serial_total>0 THEN linked.serial_color_price END),supply_orders.serial_color_price,0),
  COALESCE(MAX(CASE WHEN linked.serial_total>0 THEN linked.serial_colors_count END),1),
  COALESCE(MAX(CASE WHEN linked.serial_total>0 THEN linked.serial_total END),supply_orders.serial_color_price,0)
FROM invoice_items linked
JOIN supply_orders ON supply_orders.id=linked.supply_order_id
WHERE supply_orders.serial_color_price>0
GROUP BY linked.supply_order_id;

INSERT INTO audit_logs(username,action,table_name,record_id,before_data,after_data,created_at)
SELECT
  'system','SERIAL_ONCE_PER_SUPPLY_ORDER','invoices',invoices.id,
  json_object('serial_total',invoices.serial_total,'total',invoices.total),
  json_object(
    'serial_total',COALESCE((SELECT SUM(serial_total) FROM _serial_charge_backfill_0035 WHERE owner_invoice_id=invoices.id),0),
    'total',invoices.subtotal+invoices.delivery_charge+COALESCE((SELECT SUM(serial_total) FROM _serial_charge_backfill_0035 WHERE owner_invoice_id=invoices.id),0)
  ),
  datetime('now')
FROM invoices
WHERE invoices.id IN (
  SELECT invoice_id FROM invoice_items WHERE supply_order_id IN (SELECT supply_order_id FROM _serial_charge_backfill_0035)
)
AND (
  invoices.serial_total<>COALESCE((SELECT SUM(serial_total) FROM _serial_charge_backfill_0035 WHERE owner_invoice_id=invoices.id),0)
  OR invoices.total<>invoices.subtotal+invoices.delivery_charge+COALESCE((SELECT SUM(serial_total) FROM _serial_charge_backfill_0035 WHERE owner_invoice_id=invoices.id),0)
);

UPDATE invoice_items
SET serial_color_price=0,serial_colors_count=0,serial_total=0
WHERE supply_order_id IN (SELECT supply_order_id FROM _serial_charge_backfill_0035);

UPDATE invoice_items
SET
  serial_color_price=(SELECT serial_color_price FROM _serial_charge_backfill_0035 WHERE owner_item_id=invoice_items.id),
  serial_colors_count=(SELECT serial_colors_count FROM _serial_charge_backfill_0035 WHERE owner_item_id=invoice_items.id),
  serial_total=(SELECT serial_total FROM _serial_charge_backfill_0035 WHERE owner_item_id=invoice_items.id)
WHERE id IN (SELECT owner_item_id FROM _serial_charge_backfill_0035);

UPDATE invoices
SET
  serial_total=COALESCE((SELECT SUM(invoice_items.serial_total) FROM invoice_items WHERE invoice_items.invoice_id=invoices.id),0),
  total=subtotal+delivery_charge+COALESCE((SELECT SUM(invoice_items.serial_total) FROM invoice_items WHERE invoice_items.invoice_id=invoices.id),0),
  updated_at=datetime('now')
WHERE invoices.id IN (
  SELECT invoice_id FROM invoice_items WHERE supply_order_id IN (SELECT supply_order_id FROM _serial_charge_backfill_0035)
);

UPDATE collections
SET
  amount=(SELECT invoices.total FROM invoices WHERE invoices.collection_id=collections.id),
  updated_at=datetime('now')
WHERE id IN (SELECT collection_id FROM invoices WHERE collection_id IS NOT NULL);

DROP TABLE _serial_charge_backfill_0035;
