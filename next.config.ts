import type { NextConfig } from 'next';
import { SECURITY_HEADERS } from './lib/fc/http';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['postgres'],
  // Security headers on static files too (js, css, fonts), as build 8's Express app sent them.
  async headers() {
    return [{ source: '/:path*', headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }];
  },
};
export default nextConfig;
