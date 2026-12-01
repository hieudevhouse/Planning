import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(__dirname, '..'),
  devIndicators: false,
  onDemandEntries: {
    maxInactiveAge: 5 * 60_000,
    pagesBufferLength: 10,
  },
  webpack(config, { nextRuntime }) {
    if (nextRuntime === 'nodejs') {
      // Keep Nest's compiled class names stable for Mongoose model tokens.
      config.externals = [
        { 'my-nest-project/http': 'commonjs my-nest-project/http' },
        ...config.externals,
      ];
    }
    return config;
  },
};
export default nextConfig;
