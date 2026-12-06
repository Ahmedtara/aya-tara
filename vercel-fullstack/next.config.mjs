/** @type {import('next').NextConfig} */
const nextConfig = {
  // The app itself is a single 26 MB exported HTML file served from /app.
  // Keep the build light; no image optimisation is needed for it.
  experimental: {
    serverActions: { enabled: false }
  }
};
export default nextConfig;
