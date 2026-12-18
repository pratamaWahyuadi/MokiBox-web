// Kamus terjemahan MokiBox (ID/EN).
// Cakupan saat ini: halaman Pengaturan, modal profil/username/hapus akun,
// pemilih tema, dan halaman kebijakan. Halaman lain masih Bahasa Indonesia.
//
// Placeholder memakai format {nama} dan diganti oleh translate().

const id = {
  // ---------------- Halaman Pengaturan ----------------
  "settings.title": "Privasi dan Pengaturan",
  "settings.backToSettings": "Kembali ke pengaturan",
  "settings.backToProfile": "Kembali ke profil",

  "settings.group.account": "AKUN",
  "settings.group.general": "UMUM",
  "settings.group.support": "DUKUNGAN",
  "settings.group.about": "TENTANG",

  "settings.row.account": "Kelola akun",
  "settings.row.privacy": "Privasi",
  "settings.row.appearance": "Tampilan",
  "settings.row.language": "Bahasa",
  "settings.row.notifications": "Notifikasi",
  "settings.row.report": "Laporkan masalah",
  "settings.row.reportDesc": "Buka GitHub Issues MokiBox",
  "settings.row.about": "Tentang MokiBox",
  "settings.row.aboutDesc": "Versi {version}",
  "settings.row.logout": "Keluar",
  "settings.row.logoutDesc": "Akhiri sesi dan kembali ke halaman masuk.",
  "settings.accountFallback": "akun",

  "settings.privacy.private": "Akun privat",
  "settings.privacy.public": "Akun publik",

  "settings.notif.loading": "Memuat notifikasi…",
  "settings.notif.unreadCount": "{count} belum dibaca",
  "settings.notif.allRead": "Semua sudah dibaca",

  "settings.section.account": "Kelola akun",
  "settings.section.privacy": "Privasi",
  "settings.section.notifications": "Notifikasi",
  "settings.section.appearance": "Tampilan",
  "settings.section.language": "Bahasa",
  "settings.section.support": "Dukungan",
  "settings.section.about": "Tentang MokiBox",

  "settings.desktop.account": "Akun",
  "settings.desktop.accountDesc": "Profil, username, dan status akunmu.",
  "settings.desktop.privacy": "Privasi",
  "settings.desktop.privacyDesc": "Atur siapa yang dapat melihat kontenmu.",
  "settings.desktop.notifications": "Notifikasi",
  "settings.desktop.notificationsDesc": "Notifikasi dalam aplikasi MokiBox.",
  "settings.desktop.appearance": "Tampilan",
  "settings.desktop.appearanceDesc": "Sesuaikan tema MokiBox di perangkat ini.",
  "settings.desktop.language": "Bahasa",
  "settings.desktop.languageDesc": "Pilih bahasa untuk pengaturan, kebijakan, dan tema.",
  "settings.desktop.support": "Dukungan",
  "settings.desktop.supportDesc": "Bantuan dan pelaporan masalah.",
  "settings.desktop.about": "Tentang",
  "settings.desktop.aboutDesc": "Informasi aplikasi, kebijakan, dan penyimpanan data.",

  "settings.account.edit": "Edit profil",
  "settings.account.editDesc": "Nama tampilan, bio, dan foto profil",
  "settings.account.username": "Ganti username",
  "settings.account.usernameDesc": "Saat ini @{username}. Maksimal sekali per 7 hari.",
  "settings.account.delete": "Hapus akun",
  "settings.account.deleteDesc": "Hapus permanen profil dan seluruh video kamu.",

  "settings.privacy.title": "Akun privat",
  "settings.privacy.desc": "Bila aktif, hanya pengikut yang dapat melihat video dan profilmu. Perubahan langsung disimpan ke akun.",
  "settings.privacy.error": "Gagal menyimpan pengaturan privasi.",

  "settings.notifications.title": "Notifikasi dalam aplikasi",
  "settings.notifications.loading": "Memuat notifikasi…",
  "settings.notifications.failed": "Gagal memuat notifikasi",
  "settings.notifications.errorFallback": "Terjadi kesalahan.",
  "settings.notifications.retry": "Coba lagi",
  "settings.notifications.empty": "Belum ada notifikasi.",
  "settings.notifications.summaryUnread": "{unread} belum dibaca dari {total} notifikasi terbaru.",
  "settings.notifications.summaryRead": "{total} notifikasi terbaru, semua sudah dibaca.",
  "settings.notifications.markAll": "Tandai semua dibaca",
  "settings.notifications.markAllDescUnread": "Tandai seluruh notifikasi sebagai sudah dibaca.",
  "settings.notifications.markAllDescNone": "Tidak ada notifikasi yang perlu ditandai.",
  "settings.notifications.mark": "Tandai",
  "settings.notifications.markedOk": "Semua notifikasi ditandai sudah dibaca.",
  "settings.notifications.markError": "Gagal menandai notifikasi.",
  "settings.notifications.note": "Preferensi per jenis notifikasi belum tersedia di MokiBox. Notifikasi bisa dibuka lewat ikon lonceng di halaman Chat.",

  "settings.theme.note": "Tema disimpan di perangkat ini dan tidak mengubah pengaturan akun.",
  "settings.language.note": "Pilihan bahasa saat ini berlaku untuk halaman Pengaturan, kebijakan privasi, ketentuan layanan, dan pemilih tema. Halaman lain masih menggunakan Bahasa Indonesia.",
  "settings.language.indonesian": "Bahasa Indonesia",
  "settings.language.english": "English",
  "settings.language.codeId": "ID",
  "settings.language.codeEn": "EN",

  "settings.support.reportDesc": "Buka GitHub Issues MokiBox di tab baru.",
  "settings.support.note": "Pusat bantuan di dalam aplikasi belum tersedia. Laporkan bug atau masalah melalui GitHub Issues agar bisa ditindaklanjuti.",

  "settings.about.version": "Versi aplikasi",
  "settings.about.encryptedChat": "Chat terenkripsi",
  "settings.about.encryptedChatDesc": "Pesan dienkripsi di perangkat sebelum dikirim ke relay.",
  "settings.about.history": "Riwayat chat",
  "settings.about.historyDesc": "Disimpan di perangkat ini; relay hanya menahan pesan yang belum diterima.",
  "settings.about.footer": "MokiBox adalah aplikasi berbagi video pendek dengan chat terenkripsi ujung-ke-ujung. Riwayat chat tidak disimpan di server.",
  "settings.about.privacy": "Kebijakan Privasi",
  "settings.about.privacyDesc": "Cara MokiBox memproses dan melindungi datamu.",
  "settings.about.terms": "Ketentuan Layanan",
  "settings.about.termsDesc": "Aturan penggunaan MokiBox.",

  // ---------------- Tema ----------------
  "theme.warm": "Terang",
  "theme.warmDesc": "Tampilan cream klasik",
  "theme.mellow": "Gelap",
  "theme.mellowDesc": "Tampilan mellow gelap",
  "theme.system": "Ikuti Sistem",
  "theme.systemDesc": "Otomatis mengikuti pengaturan perangkat",
  "theme.pickerTitle": "Pilih Tema",
  "theme.pickerDesc": "Tentukan tampilan MokiBox. Bisa diganti nanti dari menu.",
  "theme.pickerSkip": "Esc atau klik luar untuk lewati (default: Ikuti Sistem).",
  "theme.pickerAria": "Pilih tema",
  "theme.toggle.warm": "Tema: Terang",
  "theme.toggle.mellow": "Tema: Gelap",
  "theme.toggle.system": "Tema: Ikuti Sistem",
  "theme.toggle.change": "Ganti tema",

  // ---------------- Modal umum ----------------
  "modal.cancel": "Batal",
  "modal.save": "Simpan",
  "modal.close": "Tutup",

  // ---------------- Edit profil ----------------
  "editProfile.title": "Edit profil",
  "editProfile.uploading": "Mengunggah…",
  "editProfile.changePhoto": "Ganti foto",
  "editProfile.imageOnly": "File harus berupa gambar (JPG/PNG/WebP).",
  "editProfile.maxSize": "Ukuran gambar maksimal 5 MB.",
  "editProfile.uploadFailed": "Upload gagal (status {status}).",
  "editProfile.profileLoadFailed": "Avatar terunggah, tetapi profil terbaru gagal dimuat.",
  "editProfile.photoFailed": "Gagal mengunggah foto.",
  "editProfile.saveFailed": "Gagal menyimpan.",
  "editProfile.displayName": "Nama tampilan",
  "editProfile.bio": "Bio",
  "editProfile.private": "Akun privat",

  // ---------------- Ganti username ----------------
  "username.title": "Ganti username",
  "username.hint": "Bisa mengandung huruf kecil, angka, titik, dan underscore. Server membatasi perubahan username maksimal sekali per 7 hari.",
  "username.unchanged": "Username belum berubah.",
  "username.invalid": "Username 3–30 karakter: huruf kecil, angka, titik, atau underscore.",
  "username.failed": "Gagal mengubah username.",
  "username.save": "Simpan username",

  // ---------------- Hapus akun ----------------
  "deleteAccount.title": "Hapus akun",
  "deleteAccount.body": "Menghapus akun akan menghapus profil dan seluruh video kamu secara permanen. Tindakan ini tidak bisa dibatalkan.",
  "deleteAccount.zitadelNote": "Data MokiBox dan file media dihapus. Identitas login Zitadel dikelola terpisah dan tidak ikut terhapus otomatis; hubungi dukungan untuk menghapusnya.",
  "deleteAccount.confirmLabel": "Ketik {word} untuk konfirmasi",
  "deleteAccount.confirmWord": "HAPUS",
  "deleteAccount.deleteButton": "Hapus akun permanen",
  "deleteAccount.deleting": "Menghapus…",
  "deleteAccount.failed": "Gagal menghapus akun.",

  // ---------------- Halaman legal ----------------
  "legal.lastUpdated": "Terakhir diperbarui: {date}",
  "legal.contactTitle": "Hubungi kami",
  "legal.contactBody": "Pertanyaan tentang dokumen ini atau permintaan terkait data pribadi dapat dikirim melalui GitHub Issues MokiBox.",
  "legal.contactLink": "Buka GitHub Issues",
  "legal.back": "Kembali ke pengaturan",

  // ---------------- Hashtag ----------------
  "hashtag.videosCount": "{count} video",
  "hashtag.empty": "Belum ada video dengan hashtag ini.",
  "hashtag.notFound": "Hashtag #{name} tidak ditemukan.",
  "hashtag.loadMore": "Muat lebih banyak",
  "hashtag.loadFailed": "Gagal memuat hashtag",
  "hashtag.retry": "Coba lagi",
  "hashtag.back": "Kembali",
  "hashtag.trending": "Hashtag trending",
  "hashtag.uploadHint": "Tulis hashtag langsung di deskripsi, mis. #fyp #kucing.",
  "hashtag.processing": "Sedang diproses…",
};

const en = {
  // ---------------- Settings page ----------------
  "settings.title": "Privacy and Settings",
  "settings.backToSettings": "Back to settings",
  "settings.backToProfile": "Back to profile",

  "settings.group.account": "ACCOUNT",
  "settings.group.general": "GENERAL",
  "settings.group.support": "SUPPORT",
  "settings.group.about": "ABOUT",

  "settings.row.account": "Manage account",
  "settings.row.privacy": "Privacy",
  "settings.row.appearance": "Appearance",
  "settings.row.language": "Language",
  "settings.row.notifications": "Notifications",
  "settings.row.report": "Report a problem",
  "settings.row.reportDesc": "Open MokiBox GitHub Issues",
  "settings.row.about": "About MokiBox",
  "settings.row.aboutDesc": "Version {version}",
  "settings.row.logout": "Log out",
  "settings.row.logoutDesc": "End your session and return to the sign-in page.",
  "settings.accountFallback": "account",

  "settings.privacy.private": "Private account",
  "settings.privacy.public": "Public account",

  "settings.notif.loading": "Loading notifications…",
  "settings.notif.unreadCount": "{count} unread",
  "settings.notif.allRead": "All caught up",

  "settings.section.account": "Manage account",
  "settings.section.privacy": "Privacy",
  "settings.section.notifications": "Notifications",
  "settings.section.appearance": "Appearance",
  "settings.section.language": "Language",
  "settings.section.support": "Support",
  "settings.section.about": "About MokiBox",

  "settings.desktop.account": "Account",
  "settings.desktop.accountDesc": "Your profile, username, and account status.",
  "settings.desktop.privacy": "Privacy",
  "settings.desktop.privacyDesc": "Control who can see your content.",
  "settings.desktop.notifications": "Notifications",
  "settings.desktop.notificationsDesc": "In-app notifications on MokiBox.",
  "settings.desktop.appearance": "Appearance",
  "settings.desktop.appearanceDesc": "Adjust the MokiBox theme on this device.",
  "settings.desktop.language": "Language",
  "settings.desktop.languageDesc": "Choose the language for settings, policies, and themes.",
  "settings.desktop.support": "Support",
  "settings.desktop.supportDesc": "Help and issue reporting.",
  "settings.desktop.about": "About",
  "settings.desktop.aboutDesc": "App information, policies, and data storage.",

  "settings.account.edit": "Edit profile",
  "settings.account.editDesc": "Display name, bio, and profile photo",
  "settings.account.username": "Change username",
  "settings.account.usernameDesc": "Currently @{username}. You can change it once every 7 days.",
  "settings.account.delete": "Delete account",
  "settings.account.deleteDesc": "Permanently delete your profile and all your videos.",

  "settings.privacy.title": "Private account",
  "settings.privacy.desc": "When on, only your followers can see your videos and profile. Changes are saved to your account immediately.",
  "settings.privacy.error": "Failed to save privacy settings.",

  "settings.notifications.title": "In-app notifications",
  "settings.notifications.loading": "Loading notifications…",
  "settings.notifications.failed": "Failed to load notifications",
  "settings.notifications.errorFallback": "Something went wrong.",
  "settings.notifications.retry": "Try again",
  "settings.notifications.empty": "No notifications yet.",
  "settings.notifications.summaryUnread": "{unread} unread out of {total} recent notifications.",
  "settings.notifications.summaryRead": "{total} recent notifications, all read.",
  "settings.notifications.markAll": "Mark all as read",
  "settings.notifications.markAllDescUnread": "Mark all notifications as read.",
  "settings.notifications.markAllDescNone": "No notifications to mark.",
  "settings.notifications.mark": "Mark",
  "settings.notifications.markedOk": "All notifications marked as read.",
  "settings.notifications.markError": "Failed to mark notifications.",
  "settings.notifications.note": "Per-type notification preferences aren't available in MokiBox yet. You can open notifications via the bell icon on the Chat page.",

  "settings.theme.note": "The theme is saved on this device and doesn't change your account settings.",
  "settings.language.note": "The language setting currently applies to Settings, the privacy policy, terms of service, and the theme picker. Other pages are still in Indonesian.",
  "settings.language.indonesian": "Bahasa Indonesia",
  "settings.language.english": "English",
  "settings.language.codeId": "ID",
  "settings.language.codeEn": "EN",

  "settings.support.reportDesc": "Open MokiBox GitHub Issues in a new tab.",
  "settings.support.note": "There's no in-app help center yet. Report bugs or issues via GitHub Issues so they can be followed up.",

  "settings.about.version": "App version",
  "settings.about.encryptedChat": "Encrypted chat",
  "settings.about.encryptedChatDesc": "Messages are encrypted on your device before being sent to the relay.",
  "settings.about.history": "Chat history",
  "settings.about.historyDesc": "Stored on this device; the relay only holds undelivered messages.",
  "settings.about.footer": "MokiBox is a short-video app with end-to-end encrypted chat. Chat history isn't stored on the server.",
  "settings.about.privacy": "Privacy Policy",
  "settings.about.privacyDesc": "How MokiBox processes and protects your data.",
  "settings.about.terms": "Terms of Service",
  "settings.about.termsDesc": "The rules for using MokiBox.",

  // ---------------- Theme ----------------
  "theme.warm": "Light",
  "theme.warmDesc": "Classic cream look",
  "theme.mellow": "Dark",
  "theme.mellowDesc": "Mellow dark look",
  "theme.system": "Follow system",
  "theme.systemDesc": "Automatically matches your device settings",
  "theme.pickerTitle": "Choose Theme",
  "theme.pickerDesc": "Choose how MokiBox looks. You can change this later in settings.",
  "theme.pickerSkip": "Press Esc or click outside to skip (default: Follow system).",
  "theme.pickerAria": "Choose theme",
  "theme.toggle.warm": "Theme: Light",
  "theme.toggle.mellow": "Theme: Dark",
  "theme.toggle.system": "Theme: Follow system",
  "theme.toggle.change": "Change theme",

  // ---------------- Shared modals ----------------
  "modal.cancel": "Cancel",
  "modal.save": "Save",
  "modal.close": "Close",

  // ---------------- Edit profile ----------------
  "editProfile.title": "Edit profile",
  "editProfile.uploading": "Uploading…",
  "editProfile.changePhoto": "Change photo",
  "editProfile.imageOnly": "The file must be an image (JPG/PNG/WebP).",
  "editProfile.maxSize": "Maximum image size is 5 MB.",
  "editProfile.uploadFailed": "Upload failed (status {status}).",
  "editProfile.profileLoadFailed": "Avatar uploaded, but the latest profile failed to load.",
  "editProfile.photoFailed": "Failed to upload photo.",
  "editProfile.saveFailed": "Failed to save.",
  "editProfile.displayName": "Display name",
  "editProfile.bio": "Bio",
  "editProfile.private": "Private account",

  // ---------------- Change username ----------------
  "username.title": "Change username",
  "username.hint": "May contain lowercase letters, numbers, dots, and underscores. The server limits username changes to once every 7 days.",
  "username.unchanged": "Username hasn't changed.",
  "username.invalid": "Username must be 3–30 characters: lowercase letters, numbers, dots, or underscores.",
  "username.failed": "Failed to change username.",
  "username.save": "Save username",

  // ---------------- Delete account ----------------
  "deleteAccount.title": "Delete account",
  "deleteAccount.body": "Deleting your account permanently removes your profile and all your videos. This action can't be undone.",
  "deleteAccount.zitadelNote": "MokiBox data and media files are deleted. Your Zitadel login identity is managed separately and is not deleted automatically; contact support to delete it.",
  "deleteAccount.confirmLabel": "Type {word} to confirm",
  "deleteAccount.confirmWord": "DELETE",
  "deleteAccount.deleteButton": "Delete account permanently",
  "deleteAccount.deleting": "Deleting…",
  "deleteAccount.failed": "Failed to delete account.",

  // ---------------- Legal pages ----------------
  "legal.lastUpdated": "Last updated: {date}",
  "legal.contactTitle": "Contact us",
  "legal.contactBody": "Questions about this document or requests regarding personal data can be sent via MokiBox GitHub Issues.",
  "legal.contactLink": "Open GitHub Issues",
  "legal.back": "Back to settings",

  // ---------------- Hashtag ----------------
  "hashtag.videosCount": "{count} videos",
  "hashtag.empty": "No videos with this hashtag yet.",
  "hashtag.notFound": "Hashtag #{name} was not found.",
  "hashtag.loadMore": "Load more",
  "hashtag.loadFailed": "Failed to load hashtag",
  "hashtag.retry": "Try again",
  "hashtag.back": "Back",
  "hashtag.trending": "Trending hashtags",
  "hashtag.uploadHint": "Type hashtags right in the description, e.g. #fyp #cats.",
  "hashtag.processing": "Processing…",
};

export const MESSAGES = { id, en };

export const LOCALE_NAMES = {
  id: "Bahasa Indonesia",
  en: "English",
};

export function normalizeLocale(value) {
  return value === "en" ? "en" : "id";
}

/**
 * Ambil teks terjemahan. Fallback ke Bahasa Indonesia lalu ke key itu sendiri.
 * @param {"id"|"en"} locale
 * @param {string} key
 * @param {Object<string, string|number>} [vars]
 * @returns {string}
 */
export function translate(locale, key, vars) {
  const table = MESSAGES[normalizeLocale(locale)] || MESSAGES.id;
  const template =
    table[key] ?? MESSAGES.id[key] ?? key;

  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}
