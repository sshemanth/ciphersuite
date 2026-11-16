import { DatabaseSync } from 'node:sqlite';

/** Application-level append-only protection; database administrators remain trusted. */
export function ensureProofImmutability(db: DatabaseSync): void {
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS ai_proof_no_update
    BEFORE UPDATE ON ai_proof_receipts BEGIN
      SELECT RAISE(ABORT, 'Proof receipts are append-only');
    END;
    CREATE TRIGGER IF NOT EXISTS ai_proof_no_delete
    BEFORE DELETE ON ai_proof_receipts BEGIN
      SELECT RAISE(ABORT, 'Proof receipts are append-only');
    END;
  `);
}
