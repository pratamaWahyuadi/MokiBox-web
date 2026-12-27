import Link from "next/link";
import Logo from "@/components/common/Logo.jsx";

export default function SharedVideoNotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo size={56} />
      <div>
        <h1 className="text-base font-bold text-moki-text">Video tidak tersedia</h1>
        <p className="mt-1 text-sm text-moki-mute max-w-xs">
          Video ini mungkin sudah dihapus, atau akun pemiliknya privat. Kalau kamu
          mengikuti akunnya, masuk dulu untuk menonton.
        </p>
      </div>
      <Link
        href="/login"
        className="rounded-full bg-moki-accent text-moki-bg px-5 py-2.5 text-sm font-semibold hover:brightness-110"
      >
        Masuk ke MokiBox
      </Link>
    </main>
  );
}
