import type { NextConfig } from 'next';
const erp = process.env.ERP_SERVICE_URL ?? 'http://ciphersuite:3000';
const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: new URL('../..', import.meta.url).pathname,
  poweredByHeader: false,
  async headers() {
    return [{source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
      {key:'Cross-Origin-Opener-Policy',value:'same-origin'},
      {key:'Cross-Origin-Embedder-Policy',value:'require-corp'},
      {key:'Cache-Control',value:'no-store'},
    ]}];
  },
  async rewrites() {
    return { afterFiles:[
      {source:'/legacy',destination:erp+'/'},
      {source:'/legacy/:path*',destination:erp+'/:path*'},
      {source:'/assets/:path*',destination:erp+'/assets/:path*'},
      {source:'/api/auth/:path*',destination:erp+'/api/auth/:path*'},
    ], fallback:[{source:'/api/:path*',destination:erp+'/api/:path*'}] };
  },
};
export default nextConfig;
