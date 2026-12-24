-- Append to the generated migration that creates the credit tables.
ALTER TABLE "CreditWallet" ADD CONSTRAINT credit_wallet_nonneg CHECK (available >= 0 AND reserved >= 0);
ALTER TABLE "CreditReservation" ADD CONSTRAINT credit_reservation_status CHECK (status IN ('HELD','SETTLED','RELEASED','REFUNDED'));
ALTER TABLE "CreditReservation" ADD CONSTRAINT credit_reservation_amounts CHECK (amount > 0 AND "settledAmount" >= 0 AND "settledAmount" <= amount);
ALTER TABLE "CreditLedger" ADD CONSTRAINT credit_ledger_after_nonneg CHECK ("availableAfter" >= 0 AND "reservedAfter" >= 0);

CREATE OR REPLACE FUNCTION credit_ledger_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'credit ledger is append-only'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER credit_ledger_no_update BEFORE UPDATE OR DELETE ON "CreditLedger" FOR EACH ROW EXECUTE FUNCTION credit_ledger_immutable();
