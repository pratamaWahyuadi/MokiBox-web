/** @type {import('next').NextConfig} */

// Backend API prod di-reach lewat route handler /api-proxy (app/api-proxy/[...path]/route.js),
// bukan Next rewrites — lihat komentar di file itu (DNS binery.my.id bermasalah di beberapa
// jaringan; proxy Node bisa konek ke IP dengan SNI/Host benar).

const nextConfig = {
  reactStrictMode: true,
  // Standalone output untuk deploy Docker: build menghasilkan
  // .next/standalone berisi server.js minimal + node_modules ter-prune.
  // Tidak mengubah perilaku `next dev` / `next start` biasa.
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
      { protocol: "https", hostname: "i.pravatar.cc" },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
