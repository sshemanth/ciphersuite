export interface DealGraphState { dealId: string; requestId: string; originalStage: string; status: string }
export interface GraphRollback { dealId: string; requestId: string; compensated: boolean }

export class GraphClient {
  private readonly endpoint: URL;
  constructor(url: string, private readonly token: () => string | Promise<string>) {
    this.endpoint = new URL(url);
    if (this.endpoint.username || this.endpoint.password || !['https:', 'http:'].includes(this.endpoint.protocol)) throw new Error('Invalid graph client URL.');
    if (this.endpoint.protocol === 'http:' && !['localhost','127.0.0.1','[::1]','graph'].includes(this.endpoint.hostname)) throw new Error('Graph client requires HTTPS outside its private service network.');
    this.endpoint.pathname = '/rpc'; this.endpoint.search = ''; this.endpoint.hash = '';
  }
  async call<T>(method: string, params: unknown): Promise<T> {
    const response = await fetch(this.endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await this.token()}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: crypto.randomUUID(), method, params }),
    });
    if (!response.ok) throw new Error('Graph tool service rejected the request.');
    const raw = await response.text(); if (raw.length > 2_000_000) throw new Error('Graph tool response exceeds limit.');
    const body = JSON.parse(raw) as { result?: T; error?: unknown };
    if (body.error || !Object.hasOwn(body, 'result')) throw new Error('Graph tool operation failed.');
    return body.result as T;
  }
  markDealWon(dealId: string, requestId: string): Promise<DealGraphState> {
    return this.call('graph.closeDeal', { dealId, requestId });
  }
  closeDeal(dealId: string, requestId: string): Promise<DealGraphState> { return this.markDealWon(dealId, requestId); }
  restoreDeal(dealId: string, requestId: string): Promise<GraphRollback> {
    return this.call('graph.restoreDeal', { dealId, requestId });
  }
}
