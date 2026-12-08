-- Only fulfillment fields are retained. The event insert and projection commit together.
CREATE TABLE payment_events (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL,
  checkout_ref TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('order.completed', 'refund.succeeded', 'chargeback.filed')),
  email TEXT NOT NULL CHECK (email = lower(trim(email))),
  product_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid', 'refunded', 'chargeback')),
  event_time INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  order_id TEXT PRIMARY KEY NOT NULL,
  checkout_ref TEXT UNIQUE,
  email TEXT NOT NULL CHECK (email = lower(trim(email))),
  product_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid', 'revoked')),
  paid_at INTEGER,
  revoked_at INTEGER,
  updated_at INTEGER NOT NULL,
  CHECK ((status = 'paid' AND paid_at IS NOT NULL AND revoked_at IS NULL)
      OR (status = 'revoked' AND revoked_at IS NOT NULL))
);

CREATE TRIGGER project_payment AFTER INSERT ON payment_events
BEGIN
  INSERT INTO orders (order_id, checkout_ref, email, product_id, status, paid_at, revoked_at, updated_at)
  SELECT
    NEW.order_id, NEW.checkout_ref, NEW.email, NEW.product_id,
    CASE WHEN NEW.status = 'paid' THEN 'paid' ELSE 'revoked' END,
    CASE WHEN NEW.status = 'paid' THEN NEW.event_time END,
    CASE WHEN NEW.status <> 'paid' THEN NEW.event_time END,
    NEW.event_time
  WHERE NEW.status <> 'paid' OR NOT EXISTS (
    SELECT 1 FROM orders WHERE order_id = NEW.order_id AND status = 'revoked'
  )
  ON CONFLICT(order_id) DO UPDATE SET
    checkout_ref = COALESCE(orders.checkout_ref, excluded.checkout_ref),
    status = excluded.status,
    paid_at = COALESCE(excluded.paid_at, orders.paid_at),
    revoked_at = COALESCE(excluded.revoked_at, orders.revoked_at),
    updated_at = max(orders.updated_at, excluded.updated_at)
  WHERE (excluded.status = 'revoked' AND
           (orders.status = 'paid' OR excluded.revoked_at > orders.revoked_at))
     OR (excluded.status = 'paid' AND orders.status = 'paid' AND excluded.updated_at > orders.updated_at);
END;

-- A late payment or manual correction can never reopen a revoked entitlement.
CREATE TRIGGER prevent_order_reactivation BEFORE UPDATE ON orders
WHEN OLD.status = 'revoked' AND (NEW.status <> 'revoked' OR NEW.order_id <> OLD.order_id)
BEGIN
  SELECT RAISE(ABORT, 'order revocation is permanent');
END;

CREATE TRIGGER prevent_revoked_order_deletion BEFORE DELETE ON orders
WHEN OLD.status = 'revoked'
BEGIN
  SELECT RAISE(ABORT, 'revoked orders must be retained');
END;

CREATE TRIGGER prevent_revoked_order_replacement BEFORE INSERT ON orders
WHEN NEW.status <> 'revoked' AND EXISTS (
  SELECT 1 FROM orders WHERE order_id = NEW.order_id AND status = 'revoked'
)
BEGIN
  SELECT RAISE(ABORT, 'order revocation is permanent');
END;
