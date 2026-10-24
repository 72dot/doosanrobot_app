import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/fonts/:path*',
        destination: 'https://72dot.com/viewer/fonts/:path*',
      },
      {
        source: '/models/:path*',
        destination: 'https://72dot.com/viewer/models/:path*',
      },
      {
        source: '/img/:path*',
        destination: 'https://72dot.com/viewer/img/:path*',
      },
      {
        source: '/textures/:path*',
        destination: 'https://72dot.com/viewer/textures/:path*',
      },
    ];
  },
};

export default nextConfig;
