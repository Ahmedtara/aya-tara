/** @type {import('next').NextConfig} */
const nextConfig = {
  // The app itself is a small exported HTML file served from /app; its
  // audio and photos live as separate static files under /audio and
  // /images (fixed18) and load lazily, only when actually played/shown.
  // Keep the build light; no image optimisation is needed for it.
  experimental: {
    serverActions: { enabled: false }
  },
  async headers() {
    // Audio/image files are named by content hash, so they never change
    // under the same name: cache them immutably for a year so repeat
    // visits (and the kids' corner) load from the browser cache.
    const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
    return [
      { source: '/audio/:path*', headers: immutable },
      { source: '/images/:path*', headers: immutable }
    ];
  }
};
export default nextConfig;
