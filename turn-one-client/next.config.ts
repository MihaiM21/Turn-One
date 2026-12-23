import type { NextConfig } from "next";

const PRODUCTION_SITE = 'https://turnonehub.com';
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || PRODUCTION_SITE;

const nextConfig: NextConfig = {
  output: 'standalone',
  
  // Production optimizations
  reactStrictMode: true,
  poweredByHeader: false, // Remove X-Powered-By header for security
  compress: true, // Enable gzip compression
  
  // Environment variables
  env: {
    NEXT_PUBLIC_BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL || 'https://backend.t1f1.com/api',
    NEXT_PUBLIC_SITE_URL: siteUrl,
  },
  
  // SEO optimizations
  generateEtags: true,
  
  // Experimental features for better performance
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  
  // Security headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // The dev site has the same pages: search engines must not list them beside the real ones.
          ...(siteUrl === PRODUCTION_SITE ? [] : [{ key: 'X-Robots-Tag', value: 'noindex' }]),
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          }
        ],
      },
      {
        // The 3D models and their pictures carry a hash in their names (scripts/rig).
        source: '/rig/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },

  async redirects() {
    return [
      // Redirect www subdomain to non-www canonical domain
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'www.turnonehub.com',
          },
        ],
        destination: 'https://turnonehub.com/:path*',
        permanent: true,
      },
      // Handle legacy auth routes
      {
        source: '/auth/register',
        destination: '/auth/signup',
        permanent: true,
      },
      {
        source: '/cdn-cgi/email-protection',
        destination: '/contact',
        permanent: false,
      },
      {
        source: '/cdn-cgi/l/email-protection',
        destination: '/contact',
        permanent: false,
      },
      // /home was the old hub page; the landing page at / replaced it (2026-09).
      // Permanent so search engines move its ranking to /.
      {
        source: '/home',
        destination: '/',
        permanent: true,
      },
      // /simracing ("Cockpit") merged into the one Home page (PBI-065, 2026-11).
      // Not permanent while the dashboard layout is still settling.
      {
        source: '/simracing',
        destination: '/dashboard',
        permanent: false,
      },
      // Retired after F1 put its timing archive behind F1 TV (2026-10): the public
      // API wishlist and the live-timing desktop app both depended on that feed.
      {
        source: '/api-launch',
        destination: '/',
        permanent: true,
      },
      {
        source: '/live-desktop-app',
        destination: '/live',
        permanent: true,
      },
      // The second live-timing prototype; same dead feed as /live.
      {
        source: '/live2',
        destination: '/live',
        permanent: true,
      },
      // The landing page once linked here; the route never existed. The
      // predictions UI is the first tab of the game hub.
      {
        source: '/dashboard/predictions',
        destination: '/games',
        permanent: true,
      },
      // Public page consolidation: services merged into features.
      {
        source: '/services',
        destination: '/features',
        permanent: true,
      },
      // Pages that 2.0 folded into another one.
      { source: '/about', destination: '/company', permanent: true },
      { source: '/how-it-works', destination: '/download', permanent: true },
      { source: '/news', destination: '/f1', permanent: true },
      { source: '/examples', destination: '/explore', permanent: true },
    ];
  },
  
  // Image optimization
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.formula1.com',
      },
      {
        protocol: 'https',
        hostname: 'media.api-sports.io',
      }
    ],
  },
};

export default nextConfig;
