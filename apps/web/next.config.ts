import type { NextConfig } from 'next';
const config: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  poweredByHeader: false,
};
export default config;
