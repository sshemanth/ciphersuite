export interface CypherStatement {
  statement: string;
  parameters?: Record<string, unknown>;
}
export interface QueryResult {
  columns: string[];
  data: Array<{ row: unknown[] }>;
}
export interface GraphTransport {
  commit(statements: CypherStatement[]): Promise<QueryResult[]>;
}

/** A fixed administrator-configured Neo4j endpoint; callers never supply URLs or Cypher. */
export class Neo4jHttpTransport implements GraphTransport {
  private readonly endpoint: URL;
  private readonly authorization: string;
  constructor(url: string, username: string, password: string, database = 'neo4j') {
    this.endpoint = new URL(url);
    if (!['https:', 'http:'].includes(this.endpoint.protocol) || this.endpoint.username || this.endpoint.password ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(database) || !username || !password) {
      throw new Error('Invalid graph transport configuration.');
    }
    if (this.endpoint.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]', 'neo4j'].includes(this.endpoint.hostname)) {
      throw new Error('Graph transport requires HTTPS outside loopback or the private neo4j Compose service.');
    }
    this.endpoint.pathname = `/db/${database}/tx/commit`;
    this.endpoint.search = '';
    this.endpoint.hash = '';
    this.authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  }
  async commit(statements: CypherStatement[]): Promise<QueryResult[]> {
    if (!statements.length || statements.length > 32) throw new Error('Invalid graph transaction size.');
    const response = await fetch(this.endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: this.authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ statements }),
    });
    if (!response.ok) throw new Error('Graph transaction service is unavailable.');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Graph transaction response is empty.');
    const chunks: Uint8Array[] = []; let bytes = 0;
    try {
      for (;;) {
        const chunk = await reader.read(); if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 2_000_000) { await reader.cancel(); throw new Error('Graph response exceeds limit.'); }
        chunks.push(chunk.value);
      }
    } finally { reader.releaseLock(); }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { results?: QueryResult[]; errors?: unknown[] };
    if (!Array.isArray(body.results) || !Array.isArray(body.errors) || body.errors.length || body.results.length !== statements.length) {
      throw new Error('Graph transaction was rejected.');
    }
    return body.results;
  }
}

export function firstRow(result: QueryResult | undefined): Record<string, unknown> | undefined {
  if (!result?.data[0]) return undefined;
  return Object.fromEntries(result.columns.map((column, index) => [column, result.data[0].row[index]]));
}
