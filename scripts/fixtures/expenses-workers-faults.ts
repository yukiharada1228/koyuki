// Test-only typed decorator: the write still executes against real D1.
export function loseCommitResponse(db: D1Database, receiptUnavailable: boolean) {
  const evidence = { writes: 0, commits: 0, failedLookups: 0 };
  function decorate(statement: D1PreparedStatement, sql: string): D1PreparedStatement {
    const isCommit = sql.startsWith('INSERT INTO receipts');
    const isReceipt = sql.startsWith('SELECT operation, fingerprint');
    const first: D1PreparedStatement['first'] = async <T>(column?: string) => {
      if (isReceipt && receiptUnavailable && evidence.commits) { evidence.failedLookups++; throw new Error('InjectedReceiptUnavailable'); }
      return column === undefined ? statement.first<T>() : statement.first<T>(column);
    };
    return {
      bind: (...values: unknown[]) => decorate(statement.bind(...values), sql),
      first,
      all: statement.all.bind(statement),
      raw: statement.raw.bind(statement),
      async run<T>() {
        if (isCommit) evidence.writes++;
        const result = await statement.run<T>();
        if (isCommit) { evidence.commits++; throw new Error('InjectedCommitResponseLost'); }
        return result;
      },
    };
  }
  const database: D1Database = {
    prepare: sql => decorate(db.prepare(sql), sql),
    batch: db.batch.bind(db), exec: db.exec.bind(db), dump: db.dump.bind(db), withSession: db.withSession.bind(db),
  };
  return { database, evidence };
}
