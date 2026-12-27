import { redirect } from "next/navigation";

/** Halaman depan = feed; tamu juga boleh menonton (lihat app/(main)/layout.jsx). */
export default function HomeEntry() {
  redirect("/home");
}
