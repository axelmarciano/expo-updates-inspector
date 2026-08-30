import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The CLI ships a self-contained server, so the build has to trace its own
  // dependencies rather than expect node_modules next to it.
  output: 'standalone',
};

export default nextConfig;
