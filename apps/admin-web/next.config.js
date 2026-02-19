/** @type {import('next').NextConfig} */
const path = require('path');

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@explainme/shared'],
  webpack: (config, { isServer }) => {
    // Resolve modules from workspace root
    config.resolve.modules = [
      ...(config.resolve.modules || []),
      path.resolve(__dirname, '../../node_modules'),
    ];
    return config;
  },
};

module.exports = nextConfig;
