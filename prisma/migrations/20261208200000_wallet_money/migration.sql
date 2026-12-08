BEGIN;

-- Use the shortest round-trip decimal spelling of each legacy float.
SET LOCAL extra_float_digits = 3;
LOCK TABLE "users", "accounts", "transactions" IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    invalid_transaction_id integer;
BEGIN
    SELECT id INTO invalid_transaction_id
    FROM (
        SELECT id, amount::text::numeric AS decimal_amount
        FROM "transactions"
    ) AS legacy
    WHERE NOT (
        decimal_amount > 0
        AND decimal_amount <= 9999999999999999.99
        AND decimal_amount = trunc(decimal_amount, 2)
    )
    ORDER BY id
    LIMIT 1;

    IF FOUND THEN
        RAISE EXCEPTION 'Transaction % cannot be converted to a positive NUMERIC(18,2) without rounding', invalid_transaction_id;
    END IF;
END;
$$;

ALTER TABLE "transactions"
    ALTER COLUMN "amount" TYPE NUMERIC(18,2) USING "amount"::text::numeric,
    ADD CONSTRAINT "transactions_amount_positive_finite"
        CHECK ("amount" > 0 AND "amount" < 'Infinity'::numeric),
    ADD CONSTRAINT "transactions_has_account"
        CHECK ("account_from" IS NOT NULL OR "account_to" IS NOT NULL);

CREATE INDEX "accounts_user_id_idx" ON "accounts" ("user_id");
CREATE INDEX "transactions_account_from_created_at_id_idx"
    ON "transactions" ("account_from", "created_at" DESC, "id" DESC);
CREATE INDEX "transactions_account_to_created_at_id_idx"
    ON "transactions" ("account_to", "created_at" DESC, "id" DESC);
CREATE INDEX "transactions_parent_id_idx" ON "transactions" ("parent_id");

CREATE TABLE "idempotency_keys" (
    "key" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "transaction_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("key"),
    CONSTRAINT "idempotency_keys_transaction_id_fkey"
        FOREIGN KEY ("transaction_id") REFERENCES "transactions" ("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "idempotency_keys_transaction_id_key"
    ON "idempotency_keys" ("transaction_id");

-- Keep an already advanced sequence ahead of the rows, including on an empty table.
-- RESTART WITH participates in the transaction and sets the next value itself.
DO $$
DECLARE
    relation_name text;
    sequence_name regclass;
    next_after_rows bigint;
    next_from_sequence bigint;
BEGIN
    FOREACH relation_name IN ARRAY ARRAY['users', 'accounts', 'transactions']
    LOOP
        sequence_name := pg_get_serial_sequence(
            format('%I.%I', current_schema(), relation_name),
            'id'
        )::regclass;
        EXECUTE format('SELECT COALESCE(max(id)::bigint, 0) + 1 FROM %I', relation_name)
            INTO next_after_rows;
        EXECUTE format('SELECT last_value + is_called::int FROM %s', sequence_name)
            INTO next_from_sequence;
        EXECUTE format(
            'ALTER SEQUENCE %s RESTART WITH %s',
            sequence_name,
            greatest(next_after_rows, next_from_sequence)
        );
    END LOOP;
END;
$$;

COMMIT;
