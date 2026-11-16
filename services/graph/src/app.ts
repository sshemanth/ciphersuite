import express, { type ErrorRequestHandler } from 'express';
import { ContractError, parseJsonRpcRequest } from '../../../packages/contracts/src/index';
import { verifyPrincipalToken } from '../../../packages/contracts/src/node';
import { GraphInputError } from './schema';
import { GraphConflictError, GraphToolService } from './service';
import type { GraphTransport } from './transport';

export function createGraphApp(transport: GraphTransport, signingKey: Uint8Array) {
  if (signingKey.byteLength < 32) throw new Error('Graph service requires a signing key of at least 32 bytes.');
  const app = express(); const service = new GraphToolService(transport);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'"); next();
  });
  app.use(express.json({ limit: '32kb', strict: true }));
  app.get('/healthz', async (_req, res) => {
    try {
      await transport.commit([{ statement: 'RETURN 1 AS ready' }]);
      res.json({ status: 'ready' });
    } catch { res.status(503).json({ status: 'unavailable' }); }
  });
  const rate = new Map<string, { start: number; count: number }>();
  app.post('/rpc', async (req, res) => {
    let principal;
    try {
      const authorization = req.headers.authorization;
      if (!authorization?.startsWith('Bearer ') || authorization.length > 8200) throw new Error();
      principal = verifyPrincipalToken(authorization.slice(7), signingKey);
    } catch { res.status(401).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Authentication required.' } }); return; }
    const now = Date.now(); const key = `${principal.tenantId}:${principal.subject}`;
    if (rate.size > 10_000) for (const [id, window] of rate) if (now - window.start >= 60_000) rate.delete(id);
    const window = rate.get(key);
    if (window && now - window.start < 60_000 && window.count >= 120) { res.setHeader('Retry-After', '60'); res.status(429).json({ error: 'Request rate exceeded.' }); return; }
    rate.set(key, window && now - window.start < 60_000 ? { ...window, count: window.count + 1 } : { start: now, count: 1 });
    let id: string | number | null = null;
    try {
      const rpc = parseJsonRpcRequest(req.body); id = rpc.id;
      const result = await service.execute(principal, rpc.method, rpc.params);
      res.json({ jsonrpc: '2.0', id, result });
    } catch (error) {
      if (error instanceof ContractError) {
        res.status(403).json({ jsonrpc: '2.0', id, error: { code: -32003, message: 'Permission or contract validation failed.' } });
      } else if (error instanceof GraphInputError) {
        res.status(400).json({ jsonrpc: '2.0', id, error: { code: -32602, message: error.message } });
      } else if (error instanceof GraphConflictError) {
        res.status(409).json({ jsonrpc: '2.0', id, error: { code: -32009, message: error.message } });
      } else {
        res.status(503).json({ jsonrpc: '2.0', id, error: { code: -32000, message: 'Graph operation is unavailable.' } });
      }
    }
  });
  app.use(((_error, _req, res, _next) => {
    res.status(400).json({ error: 'Invalid request body.' });
  }) as ErrorRequestHandler);
  return app;
}
