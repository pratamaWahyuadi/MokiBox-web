# Deploy Frontend MokiBox Web — mokibox.my.id (VPS)

Target: frontend Next.js jalan di VPS yang sama dengan backend, di-proxy
aaPanel nginx dengan pola yang sudah terbukti (`mokiboxapi.binery.my.id`).

```
Browser
  │  https://mokibox.my.id
  ▼
aaPanel nginx (edge, TLS acme.sh)
  │  proxy_pass http://127.0.0.1:3000
  ▼
Docker container mokibox-web (next start standalone)
  │  /api-proxy/* (route handler server-side)
  ▼
https://mokiboxapi.binery.my.id  (api-gateway backend — tidak berubah)
```

## 0. Prasyarat

- [ ] **Rotasi kredensial** (lihat HANDOFF.md backend): password VPS ubuntu +
      Cloudflare API token. Setelah token CF di-roll, sinkronkan ke acme.sh
      di VPS — dipakai untuk renew TLS (renewal window ~Nov 2026).
- [ ] Repo ter-commit (git dikelola manual oleh owner).
- [ ] Docker + Docker Compose terpasang di VPS (sudah ada karena backend).

## 1. DNS (Cloudflare)

| Record | Type | Content | Proxy |
|---|---|---|---|
| `mokibox` | A | `43.157.227.130` | **DNS only** (grey) |

Ikuti pola record yang sudah ada (`mokiboxapi`, `auth`) — DNS-only supaya
TLS dikelola acme.sh, bukan Cloudflare edge.

## 2. Zitadel — daftarkan 2 URI baru

Console → Project MokiBox → app **mokibox_spa**:

| Jenis | URI |
|---|---|
| Redirect URI (login) | `https://mokibox.my.id/auth/callback` |
| Post-logout redirect URI | `https://mokibox.my.id/login` |

`lib/zitadel.js` memakai `post_logout_redirect_uri = origin/login`, jadi
dua-duanya wajib. Tanpa ini login gagal `invalid_redirect_uri`
(pesan Zitadel: "The requested redirect_uri is missing in the client
configuration").

Untuk dev, daftarkan juga (dan pastikan **Dev Mode ON** — wajib supaya
URI `http://` non-TLS diterima):

| Jenis | URI |
|---|---|
| Redirect URI (login) | `http://localhost:3000/auth/callback` |
| Post-logout redirect URI | `http://localhost:3000/login` |

## 3. Cloudflare R2 — CORS origin frontend

Dua alur browser mengakses R2 **langsung** (bukan lewat proxy):

1. **Upload video** — browser `PUT` file ke presigned URL R2
   (`lib/api.js putPresigned`).
2. **Playback HLS** — variant playlist berisi URL segment `.ts` presigned
   R2 yang di-fetch hls.js via XHR (CORS wajib).

Tambahkan ke CORS policy bucket (Cloudflare Dashboard → R2 → bucket →
Settings → CORS policy):

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://mokibox.my.id"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

Tanpa ini: upload gagal diblokir browser (CORS error di console) dan
video buffering terus (segment `.ts` diblokir — playlist/variant sendiri
sudah aman karena lewat proxy same-origin).

## 4. Build & jalankan

Di VPS, repo frontend di-clone/sinkron ke mis. `/www/wwwroot/mokibox-web`:

```bash
cd /www/wwwroot/mokibox-web
docker compose up -d --build
docker logs -f mokibox-web          # verifikasi ready
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/   # harus 200
```

Env yang dipakai (semua punya default yang sudah benar untuk prod):

| Variabel | Default | Fungsi |
|---|---|---|
| `API_BACKEND_HOST` | `mokiboxapi.binery.my.id` | Host backend untuk proxy `/api-proxy` (runtime) |
| `NEXT_PUBLIC_OIDC_ISSUER` | `https://auth.mokibox.my.id` | Issuer Zitadel (bake saat build) |
| `NEXT_PUBLIC_OIDC_CLIENT_ID` | `392147271476703235` | Client `mokibox_spa` (bake saat build) |
| `NEXT_PUBLIC_OIDC_REDIRECT_URI` | kosong = `origin/auth/callback` | Override kalau perlu (bake saat build) |
| `DEV_API_IP` | kosong | Dev-only, biarkan kosong di prod |

Override via file `.env` sejajar `docker-compose.yml` (`chmod 600`), lalu
`docker compose up -d --build` (env NEXT_PUBLIC butuh rebuild; per HANDOFF
env container beku — `--force-recreate` kalau hanya env runtime yang berubah).

## 5. TLS acme.sh (pola sama dengan backend)

```bash
acme.sh --issue --dns dns_cf -d mokibox.my.id \
  -d www.mokibox.my.id   # opsional
# CF_Token di-pass via stdin (pola yang sama dengan issuance binery.my.id).
```

Pasang cert hasil issue ke path vhost aaPanel, ikonfigurasi auto-renew.
⚠️ Renewal memakai token Cloudflare — pastikan token BARU (post-rotasi)
yang terpasang di sini.

## 6. vhost aaPanel nginx

Buat vhost `mokibox.my.id` (pola file
`/www/server/panel/vhost/nginx/mokiboxapi.binery.my.id.conf`):

```nginx
server {
    listen 443 ssl http2;
    server_name mokibox.my.id;

    ssl_certificate     /www/server/panel/vhost/cert/mokibox.my.id/fullchain.pem;
    ssl_certificate_key /www/server/panel/vhost/cert/mokibox.my.id/privkey.pem;

    # Header keamanan sama dengan vhost backend
    add_header Strict-Transport-Security "max-age=63072000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name mokibox.my.id;
    return 301 https://$host$request_uri;
}
```

Catatan: upload video TIDAK lewat nginx ini (browser langsung ke R2),
jadi tidak perlu `client_max_body_size` besar di vhost frontend.
Reload nginx, lalu verifikasi:

- `https://mokibox.my.id` → halaman landing
- Login → `auth.mokibox.my.id` → callback → masuk feed
- Feed jalan (cek network tab: request `/api-proxy/...` 200)
- Upload video end-to-end (uji CORS R2)

## 7. Update berikutnya

```bash
cd /www/wwwroot/mokibox-web
git pull            # atau sinkron manual sesuai alur owner
docker compose up -d --build
```

## Alternatif tanpa Docker (PM2)

Jika memilih tanpa container: pasang Node 20, `npm ci && npm run build`,
jalankan `npm run start` via PM2 (`pm2 start npm --name mokibox-web --
run start`, port 3000, `pm2 startup` agar auto-start). Sisanya
(DNS/TLS/vhost/Zitadel/R2) identik. `.dockerignore` tidak berpengaruh.
