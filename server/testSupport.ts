import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import type { Express } from 'express';

// Exercise the complete Express middleware stack without binding a listening socket.
// This does not replace staging checks of TLS, HTTP parsing or reverse proxies.
const applications = new Map<string, Express>();
let sequence = 0;
export function registerTestApp(app: Express) {
  const baseUrl = `http://ciphersuite-test-${++sequence}.invalid`;
  applications.set(baseUrl, app);
  return { baseUrl, unregister: () => applications.delete(baseUrl) };
}

export async function testFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const app = applications.get(url.origin);
  if (!app) throw new Error(`Test attempted an unregistered external request: ${url.origin}`);
  const body = Buffer.from(await request.arrayBuffer());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Express test request timed out')), 5000);
    const socket = new Duplex({ read() {}, write(_chunk, _encoding, done) { done(); } });
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
    const req = new IncomingMessage(socket as any);
    req.method = request.method;
    req.url = `${url.pathname}${url.search}`;
    req.headers = Object.fromEntries(request.headers.entries());
    req.headers.host = url.host;
    if (body.length) req.headers['content-length'] = String(body.length);
    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];
    res.write = ((chunk: any) => { chunks.push(Buffer.from(chunk)); return true; }) as any;
    res.end = ((chunk?: any) => {
      clearTimeout(timer);
      if (chunk) chunks.push(Buffer.from(chunk));
      const headers = new Headers();
      for (const [key, value] of Object.entries(res.getHeaders())) {
        if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
        else if (value !== undefined) headers.set(key, String(value));
      }
      resolve(new Response(res.statusCode === 204 ? null : Buffer.concat(chunks), { status: res.statusCode, headers }));
      return res;
    }) as any;
    try {
      app(req, res);
      if (body.length) req.push(body);
      req.push(null);
    } catch (error) { clearTimeout(timer); reject(error); }
  });
}
