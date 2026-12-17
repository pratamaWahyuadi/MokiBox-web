// Copy @matrix-org/olm/olm.wasm ke public/ agar bisa dimuat browser
// (Olm.init({ locateFile: () => "/olm.wasm" })). Dijalankan otomatis via
// skrip predev/prebuild/postinstall.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, "node_modules", "@matrix-org/olm", "olm.wasm");
const destDir = join(root, "public");
const dest = join(destDir, "olm.wasm");

try {
  if (!existsSync(src)) {
    console.warn("[copy-olm-wasm] sumber tidak ada, lewati:", src);
    process.exit(0);
  }
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) {
    process.exit(0); // sudah mutakhir
  }
  copyFileSync(src, dest);
  console.log("[copy-olm-wasm] olm.wasm disalin ke public/");
} catch (err) {
  console.warn("[copy-olm-wasm] gagal:", err?.message);
}
