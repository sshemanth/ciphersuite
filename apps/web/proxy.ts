import { NextRequest, NextResponse } from 'next/server';
export function proxy(request:NextRequest) {
  const nonce=Buffer.from(crypto.randomUUID()).toString('base64');
  const development=process.env.NODE_ENV!=='production';
  const policy=["default-src 'self'",`script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'${development?" 'unsafe-eval'":''}`,"style-src 'self' 'unsafe-inline'","img-src 'self' data:","font-src 'self'","worker-src 'self' blob:","connect-src 'self' https://huggingface.co https://*.hf.co https://raw.githubusercontent.com","object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'"].join('; ');
  const requestHeaders=new Headers(request.headers);requestHeaders.set('x-nonce',nonce);requestHeaders.set('Content-Security-Policy',policy);
  const response=NextResponse.next({request:{headers:requestHeaders}});response.headers.set('Content-Security-Policy',policy);return response;
}
export const config={matcher:['/((?!api|_next/static|_next/image|favicon.ico|wasm|legacy|assets).*)']};
