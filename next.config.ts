import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Memudahkan migrasi dari Vercel ke Docker / VPS kapan saja
  output: 'standalone',
  poweredByHeader: false,
};

export default nextConfig;
