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
  // Optimasi gambar dimatikan: semua gambar sudah `unoptimized`, sedangkan
  // endpoint /_next/image di Next < 15.5.28 punya celah eksekusi kode.
  images: { unoptimized: true },
  // Halaman depan = feed. Di sini, bukan redirect() di app/page.jsx: halaman
  // statis itu dibalas 307 tanpa header Location (preview link & healthcheck gagal).
  async redirects() {
    return [{ source: "/", destination: "/home", permanent: false }];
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
