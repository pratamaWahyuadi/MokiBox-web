// Isi dokumen legal MokiBox (ID/EN).
// Ditulis berdasarkan perilaku aplikasi & kontrak API yang benar-benar dipakai:
// - Login OIDC Zitadel, token di localStorage.
// - Media (video/avatar) di Cloudflare R2 via presigned URL.
// - Chat pribadi lewat server Matrix (chat.mokibox.my.id), login JWT dari API MokiBox;
//   pesan teks biasa (TIDAK E2EE) tersimpan di server chat; ada permintaan pesan
//   (terima/tolak). Browser hanya menyimpan token sesi Matrix di localStorage.
// - DELETE /api/users/me menghapus data lokal + file R2 async maks. 24 jam;
//   identitas Zitadel tidak ikut terhapus otomatis.
// - Font dimuat dari Google Fonts.

export const LEGAL_UPDATED = {
  id: "18 Desember 2026",
  en: "December 18, 2026",
};

export const LEGAL_DOCS = {
  privacy: {
    id: {
      title: "Kebijakan Privasi",
      intro:
        "MokiBox adalah layanan berbagi video pendek dengan fitur chat pribadi. Kebijakan ini menjelaskan data apa yang diproses saat kamu memakai MokiBox, mengapa data itu diproses, dan pilihan yang kamu miliki.",
      sections: [
        {
          heading: "1. Data yang kami proses",
          paragraphs: [
            "Kami memproses data yang diperlukan untuk menjalankan MokiBox:",
          ],
          bullets: [
            "Data akun: ID pengguna dari Zitadel, username, nama tampilan, bio, foto profil, status akun privat, serta waktu pembuatan dan perubahan.",
            "Konten dan interaksi: video, judul dan deskripsi, komentar, suka, pengikut, notifikasi, serta metadata siaran langsung.",
            "Data teknis: alamat IP, waktu permintaan, dan informasi perangkat atau browser yang diperlukan untuk keamanan, pemecahan masalah, dan pengiriman konten.",
            "Data chat: isi pesan teks, ID pengirim dan penerima, ID ruang percakapan, status permintaan pesan (undangan diterima atau ditolak), tanda sudah dibaca, ID perangkat sesi chat, serta waktu pesan. Pesan chat tidak dienkripsi ujung-ke-ujung sehingga dapat diakses oleh pengelola server chat.",
          ],
        },
        {
          heading: "2. Penyimpanan di perangkatmu",
          paragraphs: [
            "Sebagian data disimpan langsung di browser dan tidak dikirim ke server:",
          ],
          bullets: [
            "Token sesi Zitadel disimpan di localStorage (mokibox.token), status login di mokibox.auth, preferensi tema di mokibox.theme dan mokibox.theme.chosen, serta preferensi bahasa di mokibox.locale.",
            "Token sesi chat (Matrix) disimpan di localStorage (mokibox.matrix.session.<ID pengguna>). Riwayat chat tidak disimpan di browser; riwayat dimuat dari server chat setiap kali kamu membuka Chat.",
            "Data lokal dapat hilang jika kamu menghapus data browser, memakai mode privat, atau berganti perangkat. Kamu perlu login ulang, dan sesi chat akan dibuat kembali secara otomatis.",
          ],
        },
        {
          heading: "3. Chat pribadi",
          paragraphs: [
            "Chat MokiBox berjalan di server chat berbasis Matrix (chat.mokibox.my.id). Pesan berupa teks, tersimpan di server chat, dan tidak dienkripsi ujung-ke-ujung. Pengelola server chat secara teknis dapat mengakses isi pesan; kami hanya melakukannya bila diperlukan untuk keamanan, penanganan penyalahgunaan, atau kewajiban hukum. Jangan mengirim informasi yang sangat sensitif lewat chat.",
            "Kamu dapat mengirim pesan kepada pengguna mana pun tanpa harus saling mengikuti. Pesan pertama dikirim sebagai permintaan pesan: penerima dapat menerima atau menolaknya, dan penerima juga dapat memblokir pengguna. Setelah permintaan diterima, pesan yang sudah dikirim sebelumnya dapat dilihat oleh penerima.",
          ],
        },
        {
          heading: "4. Tujuan dan dasar pemrosesan",
          paragraphs: [
            "Kami memproses data untuk menyediakan layanan, mengautentikasi akun, menampilkan konten, mengirim notifikasi, menjaga keamanan, menangani penyalahgunaan, dan memberikan dukungan.",
            "Dasar pemrosesan meliputi persetujuanmu, pelaksanaan layanan yang kamu minta, kewajiban hukum, dan kepentingan sah MokiBox untuk menjaga keamanan layanan.",
          ],
        },
        {
          heading: "5. Berbagi data",
          paragraphs: ["Data dapat diproses oleh pihak yang membantu menjalankan layanan:"],
          bullets: [
            "Zitadel (auth.mokibox.my.id) untuk login dan pengelolaan identitas.",
            "Cloudflare R2 untuk menyimpan video, avatar, dan file media terkait.",
            "Server chat Matrix (chat.mokibox.my.id) untuk menyimpan dan mengirim pesan chat.",
            "Penyedia hosting, API, dan live media untuk menjalankan aplikasi, termasuk pengiriman siaran langsung.",
            "Google Fonts untuk memuat font antarmuka.",
          ],
        },
        {
          heading: "6. Konten publik dan akun privat",
          paragraphs: [
            "Profil publik, video, dan komentar dapat dilihat oleh pengguna lain. Jika akun privat diaktifkan, hanya pengikut yang dapat melihat video dan profilmu. Notifikasi dan data akun lain tidak ditampilkan kepada publik.",
            "Kami tidak menjual data pribadi kepada pihak lain.",
          ],
        },
        {
          heading: "7. Retensi dan penghapusan",
          bullets: [
            "Data akun dan konten disimpan selama akun aktif atau sampai kamu menghapusnya.",
            "Menghapus akun melalui Pengaturan akan menghapus profil, video, suka, komentar, pengikut, notifikasi, dan file R2 terkait. File R2 dihapus secara asinkron paling lama 1×24 jam.",
            "Penghapusan akun MokiBox tidak otomatis menghapus identitas login Zitadel. Identitas login dikelola terpisah; hubungi kami melalui GitHub Issues untuk menghapusnya.",
            "Pesan chat disimpan di server chat selama diperlukan untuk menjalankan layanan. Penghapusan akun MokiBox belum tentu otomatis menghapus pesan yang sudah tersimpan di server chat; hubungi kami melalui GitHub Issues untuk meminta penghapusannya.",
            "Log teknis disimpan sesuai kebutuhan operasional dan keamanan.",
          ],
        },
        {
          heading: "8. Keamanan",
          paragraphs: [
            "Kami menggunakan koneksi TLS, token akses, dan kontrol akses. Pesan chat tidak dienkripsi ujung-ke-ujung. Meski demikian, tidak ada sistem yang sepenuhnya aman. Lindungi perangkat dan kredensialmu serta segera hubungi kami jika mencurigai penyalahgunaan akun.",
          ],
        },
        {
          heading: "9. Hak kamu",
          paragraphs: [
            "Kamu dapat mengakses dan memperbarui data profil melalui Edit profil, menghapus akun melalui Hapus akun, serta meminta pembatasan, keberatan, portabilitas, atau penarikan persetujuan.",
            "Permintaan dapat dikirim melalui GitHub Issues. Kami dapat meminta verifikasi sebelum memproses permintaan yang menyangkut data pribadi.",
          ],
        },
        {
          heading: "10. Anak-anak",
          paragraphs: [
            "Layanan ini tidak ditujukan untuk anak-anak. Jika kamu mengetahui bahwa seorang anak memberikan data pribadi kepada MokiBox, hubungi kami agar data tersebut dapat ditindaklanjuti dan dihapus.",
          ],
        },
        {
          heading: "11. Transfer internasional",
          paragraphs: [
            "Penyedia seperti Zitadel, Cloudflare, dan Google, serta server chat, dapat memproses data di luar Indonesia. Kami berupaya memakai penyedia dengan pengamanan yang wajar untuk melindungi data.",
          ],
        },
        {
          heading: "12. Perubahan kebijakan",
          paragraphs: [
            "Kami dapat memperbarui kebijakan ini. Tanggal pembaruan tertera di bagian atas halaman. Perubahan material akan diumumkan melalui aplikasi.",
          ],
        },
      ],
    },
    en: {
      title: "Privacy Policy",
      intro:
        "MokiBox is a short-video service with a private chat feature. This policy explains what data is processed when you use MokiBox, why it is processed, and the choices you have.",
      sections: [
        {
          heading: "1. Data we process",
          paragraphs: ["We process the data needed to operate MokiBox:"],
          bullets: [
            "Account data: your Zitadel user ID, username, display name, bio, profile photo, private-account status, and creation/update timestamps.",
            "Content and interactions: videos, titles and descriptions, comments, likes, followers, notifications, and live-stream metadata.",
            "Technical data: IP address, request times, and device or browser information needed for security, troubleshooting, and content delivery.",
            "Chat data: text message contents, sender and recipient IDs, conversation room IDs, message-request status (invitation accepted or declined), read markers, chat-session device ID, and message timestamps. Chat messages are not end-to-end encrypted, so they can be accessed by the chat server operator.",
          ],
        },
        {
          heading: "2. Storage on your device",
          paragraphs: [
            "Some data is stored directly in your browser and is not sent to the server:",
          ],
          bullets: [
            "Your Zitadel session tokens are stored in localStorage (mokibox.token), login state in mokibox.auth, theme preferences in mokibox.theme and mokibox.theme.chosen, and language preference in mokibox.locale.",
            "Your chat (Matrix) session token is stored in localStorage (mokibox.matrix.session.<user ID>). Chat history is not stored in the browser; it is loaded from the chat server each time you open Chat.",
            "Local data may be lost if you clear browser data, use private browsing, or switch devices. You will need to sign in again, and a chat session is created again automatically.",
          ],
        },
        {
          heading: "3. Private chat",
          paragraphs: [
            "MokiBox chat runs on a Matrix-based chat server (chat.mokibox.my.id). Messages are text, are stored on the chat server, and are not end-to-end encrypted. The chat server operator can technically access message contents; we do so only when needed for security, abuse handling, or legal obligations. Do not send highly sensitive information through chat.",
            "You can message any user without mutually following each other. The first message is sent as a message request: the recipient can accept or decline it, and can also block users. Once a request is accepted, messages sent earlier become visible to the recipient.",
          ],
        },
        {
          heading: "4. Purposes and legal bases",
          paragraphs: [
            "We process data to provide the service, authenticate accounts, display content, send notifications, maintain security, address abuse, and provide support.",
            "Processing is based on your consent, performance of the service you request, legal obligations, and MokiBox's legitimate interest in keeping the service secure.",
          ],
        },
        {
          heading: "5. Sharing data",
          paragraphs: [
            "Data may be processed by providers that help operate the service:",
          ],
          bullets: [
            "Zitadel (auth.mokibox.my.id) for login and identity management.",
            "Cloudflare R2 for storing videos, avatars, and related media files.",
            "The Matrix chat server (chat.mokibox.my.id) for storing and delivering chat messages.",
            "Hosting, API, and live-media providers that run the application, including live-stream delivery.",
            "Google Fonts to load interface fonts.",
          ],
        },
        {
          heading: "6. Public content and private accounts",
          paragraphs: [
            "Public profiles, videos, and comments can be seen by other users. When a private account is enabled, only followers can see your videos and profile. Notifications and other account data are not shown publicly.",
            "We do not sell personal data to third parties.",
          ],
        },
        {
          heading: "7. Retention and deletion",
          bullets: [
            "Account data and content are retained while your account is active or until you delete them.",
            "Deleting your account in Settings removes your profile, videos, likes, comments, follows, notifications, and related R2 files. R2 files are deleted asynchronously within 24 hours.",
            "Deleting your MokiBox account does not automatically delete your Zitadel login identity. The login identity is managed separately; contact us via GitHub Issues to delete it.",
            "Chat messages are retained on the chat server for as long as needed to operate the service. Deleting your MokiBox account does not necessarily delete messages already stored on the chat server; contact us via GitHub Issues to request their deletion.",
            "Technical logs are retained as needed for operations and security.",
          ],
        },
        {
          heading: "8. Security",
          paragraphs: [
            "We use TLS connections, access tokens, and access controls. Chat messages are not end-to-end encrypted. However, no system is completely secure. Protect your device and credentials, and contact us immediately if you suspect account misuse.",
          ],
        },
        {
          heading: "9. Your rights",
          paragraphs: [
            "You can access and update profile data via Edit profile, delete your account via Delete account, and request restriction, objection, portability, or withdrawal of consent.",
            "Requests can be sent via GitHub Issues. We may ask for verification before processing requests involving personal data.",
          ],
        },
        {
          heading: "10. Children",
          paragraphs: [
            "This service is not intended for children. If you become aware that a child has provided personal data to MokiBox, contact us so it can be reviewed and deleted.",
          ],
        },
        {
          heading: "11. International transfers",
          paragraphs: [
            "Providers such as Zitadel, Cloudflare, and Google, as well as the chat server, may process data outside Indonesia. We aim to use providers with reasonable safeguards to protect data.",
          ],
        },
        {
          heading: "12. Changes to this policy",
          paragraphs: [
            "We may update this policy. The update date appears at the top of the page. Material changes will be announced in the app.",
          ],
        },
      ],
    },
  },

  terms: {
    id: {
      title: "Ketentuan Layanan",
      intro:
        "Ketentuan ini mengatur penggunaan MokiBox. Dengan membuat akun atau memakai layanan, kamu setuju untuk mematuhi ketentuan ini.",
      sections: [
        {
          heading: "1. Penerimaan ketentuan",
          paragraphs: [
            "Dengan mengakses atau memakai MokiBox, kamu menyetujui Ketentuan Layanan ini dan Kebijakan Privasi. Jika tidak setuju, jangan memakai layanan.",
          ],
        },
        {
          heading: "2. Akun dan keamanan",
          bullets: [
            "Akun dibuat dan diautentikasi melalui Zitadel. Kamu wajib memberikan informasi yang akurat dan menjaga kerahasiaan kredensial login.",
            "Kamu bertanggung jawab atas aktivitas yang terjadi melalui akunmu. Segera hubungi kami jika mencurigai akses tanpa izin.",
            "Username dapat diubah paling sering sekali setiap 7 hari.",
          ],
        },
        {
          heading: "3. Konten pengguna",
          paragraphs: [
            "Kamu tetap memiliki konten yang kamu unggah. Dengan mengunggah konten, kamu memberikan MokiBox izin non-eksklusif untuk menyimpan, memproses, mentranskode, menampilkan, dan mendistribusikan konten tersebut sejauh diperlukan untuk menjalankan layanan.",
            "Kamu bertanggung jawab memastikan bahwa kontenmu tidak melanggar hak cipta, hak privasi, atau hak pihak lain. Akun privat membatasi siapa yang dapat melihat konten, tetapi bukan jaminan bahwa konten tidak akan dibagikan ulang oleh orang lain.",
          ],
        },
        {
          heading: "4. Penggunaan yang dilarang",
          paragraphs: ["Kamu dilarang menggunakan MokiBox untuk:"],
          bullets: [
            "Konten atau aktivitas ilegal, termasuk materi pelecehan seksual terhadap anak dan konten intim tanpa persetujuan.",
            "Pelecehan, ancaman, ujaran kebencian, penindasan, atau intimidasi terhadap orang lain.",
            "Penipuan, spam, impersonasi, pelanggaran hak cipta atau merek, dan penyebaran malware.",
            "Mengakses layanan secara otomatis dengan cara yang membebani sistem, melakukan scraping, atau mencoba melewati kontrol keamanan.",
            "Menyalahgunakan fitur chat untuk aktivitas yang melanggar hukum, termasuk mengirim spam atau pesan yang mengganggu kepada pengguna lain.",
          ],
        },
        {
          heading: "5. Chat pribadi",
          paragraphs: [
            "Chat MokiBox tidak dienkripsi ujung-ke-ujung. Pesan disimpan di server chat dan dapat diakses oleh pengelola server bila diperlukan untuk keamanan, penanganan penyalahgunaan, atau kewajiban hukum, sebagaimana dijelaskan dalam Kebijakan Privasi. Jangan mengirim informasi yang sangat sensitif lewat chat.",
            "Kamu dapat mengirim pesan kepada pengguna mana pun. Pesan pertama dikirim sebagai permintaan pesan yang dapat diterima atau ditolak oleh penerima, dan penerima dapat memblokir pengguna. Kamu bertanggung jawab atas pesan yang kamu kirim dan konten yang kamu bagikan melalui chat.",
          ],
        },
        {
          heading: "6. Siaran langsung",
          paragraphs: [
            "Kamu bertanggung jawab atas isi siaran langsung dan memastikan kamu memiliki hak untuk menyiarkannya. Siaran langsung diproses melalui penyedia media live dan dapat berhenti atau tidak tersedia karena gangguan teknis. MokiBox tidak menjamin siaran akan direkam atau tersedia setelah berakhir.",
          ],
        },
        {
          heading: "7. Moderasi dan penangguhan",
          paragraphs: [
            "Kami dapat meninjau laporan, menghapus konten, atau membatasi akses akun jika terdapat pelanggaran ketentuan, risiko keamanan, atau kewajiban hukum. Laporkan masalah melalui GitHub Issues.",
            "Kami dapat bekerja sama dengan otoritas yang berwenang apabila diwajibkan oleh hukum.",
          ],
        },
        {
          heading: "8. Layanan pihak ketiga",
          paragraphs: [
            "MokiBox memakai layanan pihak ketiga seperti Zitadel untuk login, Cloudflare R2 untuk media, server chat Matrix untuk pesan, penyedia hosting dan live media, serta Google Fonts. Penggunaan layanan tersebut juga dapat tunduk pada ketentuan pihak ketiga masing-masing.",
          ],
        },
        {
          heading: "9. Kekayaan intelektual",
          paragraphs: [
            "Nama, logo, dan identitas visual MokiBox dilindungi hukum yang berlaku. Perangkat lunak MokiBox dilisensikan sesuai lisensi yang tercantum di repositori proyek. Ketentuan ini tidak memindahkan hak atas konten pribadimu kepada MokiBox.",
          ],
        },
        {
          heading: "10. Penafian dan batasan tanggung jawab",
          paragraphs: [
            "Layanan disediakan sebagaimana adanya dan sejauh diizinkan hukum. MokiBox tidak menjamin layanan selalu bebas gangguan atau bebas kesalahan. Sepanjang diizinkan hukum, MokiBox tidak bertanggung jawab atas kerugian tidak langsung yang timbul dari penggunaan layanan.",
          ],
        },
        {
          heading: "11. Penghentian",
          paragraphs: [
            "Kamu dapat berhenti memakai layanan kapan saja dan menghapus akun melalui Pengaturan. Kami dapat menangguhkan atau menghentikan akses jika terjadi pelanggaran ketentuan atau untuk melindungi layanan dan pengguna lain.",
          ],
        },
        {
          heading: "12. Perubahan ketentuan",
          paragraphs: [
            "Kami dapat memperbarui ketentuan ini. Tanggal pembaruan tertera di bagian atas halaman. Dengan terus memakai layanan setelah perubahan berlaku, kamu dianggap menyetujui versi terbaru.",
          ],
        },
        {
          heading: "13. Hukum yang berlaku",
          paragraphs: [
            "Ketentuan ini diatur oleh hukum Republik Indonesia. Sengketa akan diselesaikan melalui mekanisme yang berlaku di Indonesia, sejauh diizinkan hukum.",
          ],
        },
      ],
    },
    en: {
      title: "Terms of Service",
      intro:
        "These terms govern your use of MokiBox. By creating an account or using the service, you agree to comply with these terms.",
      sections: [
        {
          heading: "1. Acceptance of terms",
          paragraphs: [
            "By accessing or using MokiBox, you agree to these Terms of Service and the Privacy Policy. If you do not agree, do not use the service.",
          ],
        },
        {
          heading: "2. Accounts and security",
          bullets: [
            "Accounts are created and authenticated through Zitadel. You must provide accurate information and keep your login credentials confidential.",
            "You are responsible for activity that occurs through your account. Contact us immediately if you suspect unauthorized access.",
            "Usernames can be changed at most once every 7 days.",
          ],
        },
        {
          heading: "3. User content",
          paragraphs: [
            "You retain ownership of the content you upload. By uploading content, you grant MokiBox a non-exclusive license to store, process, transcode, display, and distribute that content as needed to operate the service.",
            "You are responsible for ensuring your content does not infringe copyright, privacy, or other rights. A private account limits who can see your content but does not guarantee that others will not reshare it.",
          ],
        },
        {
          heading: "4. Prohibited use",
          paragraphs: ["You may not use MokiBox for:"],
          bullets: [
            "Illegal content or activity, including child sexual abuse material and non-consensual intimate content.",
            "Harassment, threats, hate speech, oppression, or intimidation of others.",
            "Fraud, spam, impersonation, copyright or trademark infringement, or distributing malware.",
            "Automated access that burdens the system, scraping, or attempts to bypass security controls.",
            "Misusing the chat feature for unlawful activity, including sending spam or harassing messages to other users.",
          ],
        },
        {
          heading: "5. Private chat",
          paragraphs: [
            "MokiBox chat is not end-to-end encrypted. Messages are stored on the chat server and may be accessed by the server operator when needed for security, abuse handling, or legal obligations, as described in the Privacy Policy. Do not send highly sensitive information through chat.",
            "You can message any user. The first message is sent as a message request that the recipient can accept or decline, and recipients can block users. You are responsible for the messages you send and the content you share through chat.",
          ],
        },
        {
          heading: "6. Live streaming",
          paragraphs: [
            "You are responsible for the content of your live stream and must have the rights to broadcast it. Live streams are processed through a live-media provider and may stop or become unavailable due to technical issues. MokiBox does not guarantee that a stream will be recorded or available after it ends.",
          ],
        },
        {
          heading: "7. Moderation and suspension",
          paragraphs: [
            "We may review reports, remove content, or restrict account access if there is a violation of these terms, a security risk, or a legal obligation. Report issues via GitHub Issues.",
            "We may cooperate with competent authorities when required by law.",
          ],
        },
        {
          heading: "8. Third-party services",
          paragraphs: [
            "MokiBox uses third-party services such as Zitadel for login, Cloudflare R2 for media, the Matrix chat server for messages, hosting and live-media providers, and Google Fonts. Use of those services may also be subject to their respective third-party terms.",
          ],
        },
        {
          heading: "9. Intellectual property",
          paragraphs: [
            "The MokiBox name, logo, and visual identity are protected by applicable law. MokiBox software is licensed under the license stated in the project repository. These terms do not transfer ownership of your personal content to MokiBox.",
          ],
        },
        {
          heading: "10. Disclaimer and limitation of liability",
          paragraphs: [
            "The service is provided as is and to the extent permitted by law. MokiBox does not guarantee that the service will always be uninterrupted or error-free. To the extent permitted by law, MokiBox is not liable for indirect losses arising from use of the service.",
          ],
        },
        {
          heading: "11. Termination",
          paragraphs: [
            "You may stop using the service at any time and delete your account in Settings. We may suspend or terminate access if these terms are violated or to protect the service and other users.",
          ],
        },
        {
          heading: "12. Changes to these terms",
          paragraphs: [
            "We may update these terms. The update date appears at the top of the page. By continuing to use the service after changes take effect, you are deemed to accept the latest version.",
          ],
        },
        {
          heading: "13. Governing law",
          paragraphs: [
            "These terms are governed by the laws of the Republic of Indonesia. Disputes will be resolved through mechanisms applicable in Indonesia to the extent permitted by law.",
          ],
        },
      ],
    },
  },
};
