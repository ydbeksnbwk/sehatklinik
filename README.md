# SehatKlinik — Sistem Informasi Manajemen Layanan dan Antrean Klinik

**SehatKlinik** adalah aplikasi web *full-stack* berbasis **Next.js 15 (App Router)**, **PostgreSQL (Supabase)**, **Drizzle ORM**, **Row-Level Security (RLS)**, dan **Web Push Notification (BullMQ / Outbox Worker)** untuk mengelola pendaftaran kunjungan pasien, antrean poli secara *real-time*, pencatatan rekam pemeriksaan medis, serta administrasi operasional klinik.

- **Repositori Kode**: `https://github.com/alnafs23/sehatklinik`
- **Aplikasi Produksi (Vercel)**: `https://sehatklinik.vercel.app` *(sesuaikan apabila menggunakan domain kustom)*

---

## 1. Arsitektur dan Keamanan Sistem

- **Kontrol Akses Berbasis Peran (RBAC) & Row-Level Security (RLS)**: Pemisahan hak akses ketat untuk empat peran utama (`Admin`, `Petugas`, `Dokter`, dan `Pasien`) yang divalidasi pada lapisan *middleware*/*route handler* maupun langsung pada tingkat kebijakan baris basis data PostgreSQL (`denganRls`).
- **Autentikasi Sesi Standar**: Menggunakan mekanisme masuk berbasis kredensial email dan kata sandi (`POST /api/auth/login`), registrasi mandiri pasien (`POST /api/auth/daftar`), serta manajemen token sesi (`me`, `refresh`, `logout`) tanpa celah *bypass* login demo pada lingkungan produksi.
- **Arsitektur Fail-Open Ber-log**: Apabila koneksi Redis belum tersedia atau terputus, seluruh transaksi bisnis utama tetap berjalan normal secara *fail-open*—pembatasan laju (*rate limiting*) otomatis beralih ke *cache* memori lokal dan antrean notifikasi tersimpan aman di dalam tabel outbox PostgreSQL untuk diproses ulang oleh *worker*.

---

## 2. Ringkasan Fitur Berdasarkan Peran

| Peran | Cakupan Fungsionalitas Utama |
| :--- | :--- |
| **Publik** | Menampilkan profil klinik, katalog layanan poli, jadwal praktik dokter aktif, peta lokasi klinik interaktif (Leaflet), serta pendaftaran akun pasien baru. |
| **Pasien** | Pendaftaran kunjungan mandiri sesuai kuota dan hari praktik dokter, pemantauan status nomor antrean, riwayat pemeriksaan medis, serta pusat notifikasi interaktif (tandai dibaca, hapus satuan, dan hapus semua notifikasi) dengan dukungan notifikasi peramban (*Web Push*). |
| **Petugas** | Pendaftaran pasien *walk-in*, verifikasi kedatangan, pengelolaan transisi status antrean (`Menunggu` -> `Dipanggil` -> `Diperiksa` -> `Selesai` / `Dibatalkan`), serta koreksi data identitas pasien. |
| **Dokter** | Pemantauan daftar antrean pasien sesuai jadwal praktik dokter yang bersangkutan serta pengisian hasil pemeriksaan klinis (keluhan, diagnosis, tindakan, dan resep). |
| **Administrator** | Pengelolaan master data dokter, layanan klinik, jadwal praktik (dilengkapi validasi bentrok jam praktik dan sinkronisasi hari), manajemen akun pengguna internal, rekapitulasi laporan kunjungan beserta ekspor Excel (`.xlsx`), serta pemantauan antrean tugas Web Push (`Pekerjaan Notifikasi`). |

---

## 3. Tumpukan Teknologi (*Tech Stack*)

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Leaflet
- **Backend & Validasi**: Next.js Route Handlers (`src/app/api`), Zod, Pino Logger
- **Basis Data & ORM**: PostgreSQL (Supabase), Drizzle ORM, Drizzle Kit
- **Antrean & Notifikasi**: Web Push API (`web-push`), BullMQ, Redis (`ioredis`), Outbox Worker (`worker/index.mjs`)
- **Pelaporan**: ExcelJS (`exceljs`)
- **CI/CD & Infrastruktur**: GitHub Actions (`tsc`, `eslint`, `next build`), Vercel, Supabase Storage, Upstash Redis

---

## 4. Struktur Direktori Proyek

```text
sehatklinik/
├── .github/workflows/       # Pipeline Continuous Integration (typecheck, lint, build)
├── db/migrations/           # Berkas migrasi skema SQL berurutan (01 s.d. 12)
├── docs/                    # Dokumentasi teknis (PRD, ERD, Arsitektur, Kontrak API, Uji Deploy)
├── public/                  # Aset publik, ikon aplikasi, dan Service Worker Web Push
├── scripts/
│   ├── db/                  # Skrip migrasi, seeding idempoten, pembersihan outbox, & verifikasi SQL
│   └── uji/                 # Skrip pengujian otomatis API, RLS, concurrency, Web Push, & audit rute
├── src/
│   ├── app/
│   │   ├── api/             # REST API Route Handlers (admin, auth, kunjungan, notifikasi, pasien, public, push)
│   │   ├── daftar/          # Halaman registrasi pasien baru
│   │   ├── dashboard/       # Ruang kerja terpadu seluruh peran terautentikasi
│   │   └── login/           # Halaman autentikasi pengguna
│   ├── components/          # Komponen antarmuka (ClinicWorkspace, NotificationDrawer, PublicSite, GenderAvatar)
│   ├── context/             # Manajemen state global & sinkronisasi real-time (ClinicContext)
│   ├── db/                  # Definisi skema Drizzle ORM dan koneksi pool PostgreSQL
│   ├── lib/                 # Utilitas autentikasi, pembungkus transaksi RLS, tanggal, & penanganan error API
│   └── utils/               # Klien HTTP API frontend, ekspor Excel rekap, & cetak ringkasan kunjungan
└── worker/                  # Background worker pengiriman Web Push Notification
```

---

## 5. Daftar Endpoint REST API Utama

| Kelompok | Method & Path | Keterangan |
| :--- | :--- | :--- |
| **Publik & Kesehatan** | `GET /api/health`, `/api/public/klinik`, `layanan`, `dokter`, `jadwal` | Pemeriksaan status layanan dan pengambilan data profil klinik, poli, dokter, serta jadwal aktif. |
| **Autentikasi** | `POST /api/auth/login`, `daftar`, `register`, `logout`, `refresh`; `GET /api/auth/me` | Manajemen sesi pengguna, registrasi pasien, pembaruan token, dan verifikasi profil aktif. |
| **Kunjungan & Antrean** | `GET/POST /api/kunjungan`; `POST /api/kunjungan/[id]/transition`, `pemeriksaan` | Pendaftaran kunjungan, perpindahan status antrean, dan penyimpanan rekam pemeriksaan dokter. |
| **Pasien & Riwayat** | `GET /api/pasien`, `GET /api/riwayat`, `PATCH /api/petugas/pasien/[id]`, `PATCH /api/profil` | Pencarian pasien, riwayat kunjungan pasien, koreksi identitas pasien, dan pembaruan profil akun. |
| **Notifikasi & Push** | `GET/PATCH/DELETE /api/notifikasi`, `PATCH/DELETE /api/notifikasi/[id]`, `GET /api/push/kunci`, `POST/DELETE /api/push/langganan` | Pengambilan daftar notifikasi, tandai dibaca, penghapusan notifikasi satuan/massal, serta registrasi Web Push. |
| **Administrasi** | `/api/admin/layanan`, `jadwal`, `pengguna`, `profil-klinik`, `rekap`, `pekerjaan-notifikasi` | Pengelolaan master klinik, anti-bentrok jadwal, akun staf, laporan rekapitulasi, dan antrean *worker*. |

---

## 6. Instalasi dan Konfigurasi Lingkungan

### 6.1 Prasyarat Sistem
- **Node.js** versi 20 atau lebih baru
- **Git** untuk kloning repositori
- **PostgreSQL / Supabase** beserta kredensial proyek (`DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- **Redis** (opsional; digunakan untuk antrean *worker* BullMQ)

### 6.2 Kloning Repositori dan Instalasi Dependensi
```bash
git clone [https://github.com/alnafs23/sehatklinik.git](https://github.com/alnafs23/sehatklinik.git)
cd sehatklinik
npm install
```

### 6.3 Konfigurasi Variabel Lingkungan
Salin berkas `.env.example` menjadi `.env.local` dan lengkapi seluruh nilai variabel yang dibutuhkan:
```bash
cp .env.example .env.local
```

Untuk menghasilkan pasangan kunci VAPID Web Push baru, jalankan:
```bash
npx web-push generate-vapid-keys
```

Daftar variabel pada `.env.example`:
- `NEXT_PUBLIC_SUPABASE_URL` — URL proyek Supabase
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Kunci publik *anonymous* Supabase
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Kunci *publishable* Supabase
- `DATABASE_URL` — String koneksi PostgreSQL (disarankan menggunakan *transaction pooler* port `6543` pada lingkungan serverless)
- `SUPABASE_SERVICE_ROLE_KEY` — Kunci *service role* server-side untuk operasi administratif dan penyimpanan
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` & `VAPID_PUBLIC_KEY` — Kunci publik VAPID untuk langganan Web Push peramban
- `VAPID_PRIVATE_KEY` — Kunci privat VAPID untuk penandatanganan *payload* Web Push
- `VAPID_SUBJECT` — Identitas pengirim notifikasi (contoh: `mailto:admin@sehatklinik.id`)
- `REDIS_URL` — URI koneksi Redis (opsional; mendukung protokol `redis://` maupun `rediss://`)

---

## 7. Migrasi Basis Data dan Data Awal (*Seed*)

### 7.1 Eksekusi Migrasi Skema
Menjalankan berkas migrasi SQL secara berurutan (`01` sampai `12`) untuk membentuk tabel utama (`profil_klinik`, `pengguna`, `pasien`, `dokter`, `layanan`, `jadwal_praktik`, `kunjungan`, `pemeriksaan`, `notifikasi`, `langganan_push`, dan `outbox_notifikasi`) beserta kebijakan RLS:
```bash
npm run db:migrate
```

### 7.2 Eksekusi Seed Data Idempoten
Mengisi master data profil klinik, katalog layanan poli, jadwal praktik terstandar, akun pengujian lintas peran, serta data kunjungan/antrean awal sesuai spesifikasi PRD:
```bash
npm run db:seed
```

### 7.3 Daftar Akun Pengujian Standar
Setelah proses *seeding* dijalankan, pengujian fungsional lintas peran dapat dilakukan menggunakan kredensial berikut:

| Peran | Email Akun | Kata Sandi Default |
| :--- | :--- | :--- |
| **Admin** | `admin@sehatklinik.id` | `Password123!` |
| **Petugas** | `petugas@sehatklinik.id` | `Password123!` |
| **Dokter 1** | `dokter1@sehatklinik.id` | `Password123!` |
| **Dokter 2** | `dokter2@sehatklinik.id` | `Password123!` |
| **Pasien 1** | `pasien1@sehatklinik.id` | `Password123!` |
| **Pasien 2** | `pasien2@sehatklinik.id` | `Password123!` |

---

## 8. Menjalankan Aplikasi

### 8.1 Server Web Next.js
**Mode Pengembangan:**
```bash
npm run dev
```
Akses aplikasi melalui peramban pada alamat `http://localhost:3000`.

**Mode Produksi:**
```bash
npm run build
npm run start
```

### 8.2 Background Worker Web Push
Buka terminal terpisah untuk menjalankan proses *worker* yang memproses pengiriman notifikasi *Web Push* dari antrean:
```bash
npm run worker
```

---

## 9. Eksekusi Pengujian dan Verifikasi Kualitas

Repositori ini dilengkapi skrip pengujian otomatis dan pemeriksaan kualitas kode untuk memastikan integritas sistem sebelum *deployment*:

```powershell
# 1. Master Suite Pengujian Alur Bisnis & Keamanan API
powershell -ExecutionPolicy Bypass -File scripts/uji/uji-suite.ps1

# 2. Verifikasi Integritas Constraint & Kebijakan RLS Basis Data
node --env-file=.env.local scripts/uji/uji-rls.mjs

# 3. Pemeriksaan Type Safety, Linting, dan Kompilasi Produksi (selaras dengan CI)
npx tsc --noEmit
npm run lint
npm run build
```

---

## 10. Panduan Deployment Produksi

1. **Aplikasi Web (Vercel)**:
   - Hubungkan repositori GitHub ke **Vercel**.
   - Konfigurasikan seluruh *environment variables* sesuai berkas `.env.example` pada pengaturan proyek Vercel.
   - Setiap *push* ke branch `main` akan menjalankan validasi otomatis melalui GitHub Actions (`.github/workflows/ci.yml`) dan memicu *deployment* produksi di Vercel.
2. **Background Worker & Redis (Railway / Render & Upstash)**:
   - Jalankan proses *worker* pada layanan persisten (seperti Railway atau Render) dengan perintah `npm run worker:prod`.
   - Gunakan layanan Redis terkelola (seperti Upstash Redis dengan protokol TLS `rediss://`) pada variabel `REDIS_URL`.
3. **Basis Data & Penyimpanan Objek (Supabase)**:
   - Gunakan PostgreSQL terkelola pada Supabase beserta bucket penyimpanan publik `foto-dokter` untuk berkas foto profil dokter.

---

## 11. Dokumentasi Teknis Terkait

Seluruh dokumen perancangan, spesifikasi kebutuhan, kontrak antarmuka, dan bukti pengujian tersimpan pada direktori `docs/`:

- [Dokumen Induk Proyek](docs/DOKUMEN_INDUK.md)
- [Product Requirements Document (PRD)](docs/PRD.md)
- [Arsitektur dan Keputusan Desain](docs/ARSITEKTUR.md)
- [Diagram Hubungan Entitas (ERD)](docs/ERD.md)
- [Kontrak API Sistem Informasi Klinik Kesehatan](docs/Kontrak%20API%20Sistem%20Informasi%20Klinik%20Kesehatan.md)
- [Daftar Fitur dan Panduan Uji Manual](docs/FITUR.md)
- [Status Implementasi Proyek](docs/STATUS.md)
- [Bukti Verifikasi Evaluasi](docs/BUKTI_VERIFIKASI.md)
- [Panduan Deployment dan Uji Produksi](docs/DEPLOYMENT.md) & [Log Uji Deploy](docs/UJI_DEPLOY.md)
