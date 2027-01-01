# BUNAWAN AI – TECHNICAL IMPLEMENTATION BLUEPRINT

**Dokumen:** Technical Implementation Blueprint (Disesuaikan dengan Infrastruktur Aktual)  
**Platform:** Bunawan Atelier / Bunawan AI (`https://ais-dev-zoiech5ujls4nkls7xylhq-51428074538.asia-northeast1.run.app` · Shared: `https://ais-pre-zoiech5ujls4nkls7xylhq-51428074538.asia-northeast1.run.app`)  
**Sumber Referensi Asli:** `/assets/aistudio/BUNAWAN_AI_TECHNICAL_IMPLEMENTATION_BLUEPRINT_e7bd2c04.md`  
**Status dokumen:** Disesuaikan berdasarkan audit aktual repository (per `2027-01-01`)  
**Stack aktual terkonfirmasi:**
- **Frontend:** React 19 + Vite 8 + TypeScript 7 + Tailwind CSS v4 + PWA (`vite-plugin-pwa`) + Capacitor (Android & iOS, `id.bunawanatelier.app`)
- **Backend & Real-Time:** Express 4 (`server.ts` via `tsx` di dev / `node server.ts` di prod) + WebSocket `ws` (`/api/ai/live`)
- **Database Utama:** Cloud SQL (PostgreSQL) dengan **Drizzle ORM** (`src/db/schema.ts`, `src/db/repository.ts`)
- **Autentikasi:** **Firebase Auth** (`firebase` client + `firebase-admin` server) + session auth admin/staff/mitra berbasis `scrypt`
- **Referensi Project Firebase:** Project `cobalt-router-86z7m` · Firestore Database ID `ai-studio-bunawan-4722f200-4b47-4b03-9892-5a46bfd97a92`
- **AI Providers (Server-side only):** **Google Gemini** (`@google/genai`) + **OpenRouter.ai** (serta opsional fallback `xAI`/`Grok`/`Groq`)
- **Kanal WhatsApp (Dual-mode):** **WhatsApp Business Cloud API (Meta)** resmi + opsional **Open-Source QR REST Gateway** (WAHA / Evolution API)

> **Catatan Audit Penting:** Draft awal menyebutkan Next.js, Supabase, dan OpenAI API. Seluruh dokumen ini telah diselaraskan dengan infrastruktur **aktual** repository Bunawan Atelier yang berjalan saat ini. Tidak ada fitur existing yang dihapus atau diubah; gunakan dokumen ini sebagai acuan resmi untuk pengembangan lanjutan dan hardening produksi.

---

## 1. Ringkasan Eksekutif

Bunawan AI berjalan di dalam ekosistem **Bunawan Atelier** sebagai platform butik interaktif, jastip resmi, preloved, POS kasir/mitra, hiburan streaming, dan kecerdasan buatan dengan **tiga AI Agent resmi** yang terkoordinasi:

1. **BUNA — AI Stylist** (`stylist`): membantu pengguna menemukan, memadukan, dan menyimpan kombinasi outfit sesuai acara, gaya, ukuran, anggaran, dan katalog aktual; membantu navigasi aplikasi, peta, hiburan, serta dukungan manajemen konten/agenda sesuai izin.
2. **BALQIS — AI Sales Agent** (`customer-care`): melayani pengunjung dan pelanggan, menjawab pertanyaan produk, merekomendasikan barang, memeriksa harga/varian/stok, membantu tambah ke keranjang, checkout, serta status pesanan dan eskalasi.
3. **Bunawan Customer Support — AI Customer Experience & Marketing**: pusat layanan pelanggan terpadu website/aplikasi/WhatsApp, manajemen keluhan & tiket, data pelanggan, kampanye pemasaran, follow-up dengan persetujuan (consent), dan laporan performa komunikasi.

Ketiganya berbagi sumber data bisnis tunggal melalui backend Express (`server.ts`) dan Cloud SQL (PostgreSQL). AI tidak pernah menjadi sumber kebenaran akhir untuk harga, stok, pembayaran, atau status pesanan; setiap data transaksi selalu diverifikasi oleh backend.

> **Kebijakan UI:** Informasi nama *engine* / penyedia model AI (seperti Google Gemini, OpenRouter.ai, atau `engineProvider`) **disembunyikan** dari tampilan pelanggan di halaman Buna (`MyAiAssistantScreen.tsx`) agar antarmuka tetap fokus pada pengalaman layanan **BUNA** dan **BALQIS**.

---

## 2. Tujuan dan Ruang Lingkup

### 2.1 Tujuan

- Menyelaraskan arsitektur tiga AI Agent (**BUNA**, **BALQIS**, **Bunawan Customer Support**) dengan stack React + Vite + Express + Cloud SQL (PostgreSQL) + Firebase Auth yang berjalan saat ini.
- Mempertahankan dan memperluas integrasi AI ke katalog produk, preloved, stok cabang, pelanggan, keranjang, checkout, pesanan, tiket keluhan, agenda harian, dan kanal WhatsApp.
- Mengelola *routing*, *persona switching*, serta **handoff visual dan percakapan** antara **BUNA ↔ BALQIS** (termasuk avatar animasi hidup di halaman utama, frame mengambang lintas halaman, chat, dan suara standby).
- Menyediakan panel admin (`DasborAdminScreen.tsx`, `AiAgentProfilesPanel.tsx`, `WhatsAppAdminPanel.tsx`, `MarketingManagementPanel.tsx`) untuk konfigurasi, pemantauan, dan persetujuan.
- Menjaga keamanan kredensial server-side, isolasi data antar pengguna/mitra, serta stabilitas fitur existing.

### 2.2 Di luar cakupan otomatis (memerlukan keputusan & persetujuan produk)

- Migrasi ke Next.js atau Supabase (tidak diperlukan; gunakan stack Express + Cloud SQL + Firebase Auth yang sudah berjalan).
- Penggantian *payment gateway* otomatis di luar alur Transfer Bank / QRIS & validasi bukti bayar existing.
- Pengiriman pesan WhatsApp massal tanpa *consent* / melewati aturan jendela layanan 24 jam Meta.
- Eksekusi SQL, shell, atau kode arbitrer oleh AI.
- Perubahan harga, diskon, stok, atau penghapusan data bisnis tanpa validasi backend dan otorisasi admin.

---

## 3. Arsitektur Sistem Aktual

### 3.1 Diagram arsitektur

```text
Pengunjung / Pelanggan / Mitra / Admin
(Web PWA · Capacitor Android / iOS)
                 |
                 v
React 19 + Vite 8 SPA (src/screens/*, src/components/*)
  - Halaman Utama (HomeShowcaseScreen + embedded avatar BUNA/BALQIS)
  - Halaman AI (MyAiAssistantScreen + tab BUNA / BALQIS)
  - Floating Avatar (BalqisSpeakingAvatar) & Voice Standby (StylistStandbyController)
  - Dasbor Admin, Kasir POS, Panel Mitra, Map, Hiburan, My Diary, Agenda
                 |
                 +-----------------------------------+
                 |                                   |
                 v                                   v
Express 4 Server (server.ts)              WhatsApp Platforms
  - REST API (/api/*)                     - Meta Cloud API Webhook
  - WebSocket Live Voice (/api/ai/live)   - Opsional QR REST Gateway (WAHA/Evolution)
  - Stream/TikTok/YouTube/Songs Proxy                |
                 |                                   |
                 +<----------------------------------+
                 |
                 v
  AI Engine & Orchestration Layer (src/lib/*)
  - stylistChatEngine.ts (BUNA & BALQIS role blocks, guardrails, builtin fallback)
  - aiAgentProfiles.ts (profil karakter & gaya bicara)
  - whatsappBalqisEngine.ts & whatsappQrGateway.ts (CS, tiket, produk WA)
  - productRecommendationMatcher.ts & buildCatalogSummary.ts
  - balqisActions.ts & voiceCommands.ts (structured actions & handoff detectors)
                 |
    +------------+------------+------------+
    |                         |            |
    v                         v            v
Cloud SQL (PostgreSQL)   Firebase Auth   AI Providers (Server-only)
  via Drizzle ORM        (firebase +     - Google Gemini (@google/genai)
  src/db/schema.ts       firebase-admin)   Chat, Transcribe, TTS, Live WS
  - users, orders,       + Admin/Staff/  - OpenRouter.ai (BALQIS / CS)
    comments, favorites, Mitra scrypt    - Opsional fallback:
    ai_chat_messages,    session auth      xAI / Grok / Groq
    store_snapshots
```

### 3.2 Prinsip desain yang diterapkan

- **Server-side execution:** seluruh pemanggilan LLM, TTS, transkripsi, WhatsApp API, dan operasi database sensitif dijalankan di `server.ts`.
- **Single source of truth:** tabel PostgreSQL (`orders`, `users`, `store_snapshots` scope `public_catalog`, dll.) menjadi sumber kebenaran resmi; `localStorage` hanya digunakan untuk *cache*/preferensi UI/antrean offline kasir (`offlineKasirQueue.ts`).
- **Least privilege & auth berlapis:** middleware `requireAuth` (verifikasi Firebase ID Token di `src/middleware/auth.ts`) untuk endpoint `/api/db/*`, sesi terverifikasi untuk `/api/admin/*`, dan autentikasi terpisah untuk `/api/mitra/*`.
- **No secret leakage:** tidak ada API key AI atau kredensial WhatsApp yang dikirim ke bundle browser (`VITE_` hanya digunakan untuk `VITE_GOOGLE_MAPS_API_KEY`).
- **Backward compatibility & graceful fallback:** tersedia `generateBuiltinFreeStylistReply` bila kuota/provider AI sedang sibuk, serta dukungan ganda Cloud API + QR Gateway untuk WhatsApp.

### 3.3 Pemetaan komponen aktual

| Komponen Target Blueprint | Implementasi Aktual di Repository |
|---|---|
| Frontend UI | React 19 + Vite 8 + Tailwind CSS v4 (`src/screens/*`, `src/components/*`) |
| Mobile App Wrapper | Capacitor (`capacitor.config.ts`, `android/`, `ios/`, `DownloadApkScreen.tsx`, `/api/apk/status`) |
| API & Webhook Server | Express 4 dalam `server.ts` |
| Realtime Voice | `ws` WebSocketServer di path `/api/ai/live` |
| AI Orchestrator & Prompts | `src/lib/stylistChatEngine.ts`, `src/lib/aiAgentProfiles.ts`, `src/utils/balqisActions.ts`, `src/utils/voiceCommands.ts` |
| Avatar & Handoff UI | `src/components/BalqisSpeakingAvatar.tsx`, `src/components/StylistStandbyController.tsx`, `src/utils/stylistSpeech.ts` |
| Database & ORM | Cloud SQL (PostgreSQL) + Drizzle ORM (`src/db/schema.ts`, `src/db/repository.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`) |
| Auth & Identity | Firebase Auth (`src/lib/firebase-admin.ts`, `src/middleware/auth.ts`) + admin/staff/mitra `scrypt` auth di `server.ts` |
| AI Providers | `@google/genai` (Gemini), OpenRouter.ai, opsional xAI/Grok/Groq (server-side di `server.ts`) |
| WhatsApp Engine | `src/lib/whatsappBalqisEngine.ts`, `src/lib/whatsappQrGateway.ts`, route `/api/whatsapp/*` & `/api/admin/whatsapp/*` |
| Admin Command Center | `src/screens/DasborAdminScreen.tsx`, `src/components/AiAgentProfilesPanel.tsx`, `WhatsAppAdminPanel.tsx`, `MarketingManagementPanel.tsx` |
| Maps & Lokasi | Leaflet.js (`NavigationLeafletMap.tsx`, `OpenSourceMap.tsx`) + Google Maps (`GoogleMapsView.tsx`), `/api/map/*` |
| Hiburan & Media | `HiburanScreen.tsx`, `hls.js`, `/api/stream-proxy`, `/api/tiktok/*`, `/api/youtube/search`, `/api/songs/search` |
| POS & Mitra | `KasirScreen.tsx`, `KasirQrPosModule.tsx`, `PanelMitraScreen.tsx`, `/api/mitra/*`, `/api/admin/mitra/*` |

---

## 4. Definisi AI Agent (Sudah Diimplementasikan & Terintegrasi)

### 4.1 BUNA — AI Stylist (`stylist`)

- **Identitas & Prompt:** `BUNA_STYLIST_ROLE_BLOCK` di `src/lib/stylistChatEngine.ts` + profil karakter di `src/lib/aiAgentProfiles.ts`.
- **Avatar & Animasi:** Portrait anime BUNA (`BUNA_PORTRAIT_IMG`) dengan rig `anime-ink` (napas, goyangan kepala, kedipan mata + anak kucing, wink, lip-sync, kilau pink/champagne).
- **Tanggung jawab:** rekomendasi outfit terstruktur (`A. STYLE CONCEPT`, `B. OUTFIT COMPOSITION`, `C. STYLING REASON`, `D. TOTAL ESTIMATION`, `E. ALTERNATIVE LOOK`, `F. PURCHASE HANDOFF`), navigasi webapp, peta, hiburan, agenda harian, dan handoff ke BALQIS untuk pembelian/checkout.
- **Integrasi aksi:** tag `[[BALQIS_ACTION:...]]` diparsing oleh `src/utils/balqisActions.ts` (navigasi, cari produk, tambah ke keranjang, kontrol home, buat agenda, `handoff_to_balqis`).

### 4.2 BALQIS — AI Sales Agent (`customer-care`)

- **Identitas & Prompt:** `BALQIS_CUSTOMER_CARE_ROLE_BLOCK` di `src/lib/stylistChatEngine.ts` + logika penjualan WA di `src/lib/whatsappBalqisEngine.ts`.
- **Avatar & Animasi:** Portrait BALQIS (`/assets/aistudio/Screenshot_20270101_194628_ChatGPT_c791344e.jpg`) dengan rig `photoreal-lip-rig` (potongan tekstur bibir atas/bawah asli dengan kurva senyum presisi, rongga mulut bergradasi hangat, gigi atas natural, ujung lidah halus, tanpa mengganggu mikrofon headset, aura royal indigo).
- **Tanggung jawab:** *consultative selling*, info produk/varian/stok/harga aktual, perbandingan produk, tambah ke keranjang, panduan & proses checkout, cek status pesanan terverifikasi, tiket bantuan, eskalasi manusia, serta handoff kembali ke BUNA (`handoff_to_buna`).
- **Suara:** voice preset `Kore` (terpisah dari preset BUNA `Zephyr`/konfigurasi admin).

### 4.3 Bunawan Customer Support — AI Customer Experience & Marketing

- **Implementasi:** terpadu pada `src/lib/whatsappBalqisEngine.ts`, `src/components/WhatsAppAdminPanel.tsx`, `WhatsAppComplaintsTab.tsx`, `WhatsAppCustomersTab.tsx`, dan `MarketingManagementPanel.tsx`.
- **Tanggung jawab:** penanganan keluhan & tiket dengan status transisi (`/api/admin/whatsapp/complaints/:ticketId/transition`), manajemen pelanggan WA, validasi bukti pembayaran (`/api/admin/whatsapp/proofs/:proofId/validate`), draft kampanye & materi marketing, follow-up sesuai consent & opt-out, serta pengarahan ke BUNA atau BALQIS.

---

## 5. AI Orchestrator, Routing, dan Handoff BUNA ↔ BALQIS

### 5.1 Alur Routing & Handoff Aktual

1. **Tab Switcher di Halaman Buna (`MyAiAssistantScreen.tsx`)**:
   - Tab `Buna · AI Stylist` (`agentRole: 'stylist'`)
   - Tab `BALQIS · AI Sales Agent` (`agentRole: 'customer-care'`)
   - Dilengkapi foto profil bulat masing-masing agen tanpa mengekspos nama engine AI.
2. **Handoff Otomatis dari BUNA → BALQIS**:
   - Melalui action tag `[[BALQIS_ACTION:{"type":"handoff_to_balqis","reason":"..."}]]`.
   - Melalui deteksi teks `detectBunaToBalqisHandoffText(...)` (mis. bagian `F. PURCHASE HANDOFF`, *"arahkan ke BALQIS"*, *"panggilkan BALQIS"*).
   - Melalui panggilan langsung pengguna (`detectUserCallBalqisText(...)`), baik di chat teks maupun suara standby (mis. *"panggil balqis"*, *"ganti ke balqis"*, *"halo balqis"*, *"balqis"*).
3. **Kemunculan Visual BALQIS**:
   - **Halaman Utama (`HomeShowcaseScreen.tsx`):** kartu avatar hero yang tertanam (`BalqisSpeakingAvatar` mode `mobile-hero` / `desktop-hero`) otomatis berganti ke **BALQIS** lengkap dengan aura indigo, judul & keterangan hero yang ikut berubah, serta tombol **BALQIS ⇄** untuk kembali ke BUNA.
   - **Lintas Halaman (Floating Avatar):** frame mengambang otomatis tampil dengan badge `BUNA → BALQIS` dan animasi bibir asli saat berbicara.
   - **Halaman Buna (`MyAiAssistantScreen.tsx`):** otomatis berpindah ke tab **BALQIS · AI Sales Agent** dan menambahkan pesan sapaan pembuka resmi BALQIS.
4. **Kembali ke BUNA**:
   - Action `handoff_to_buna`, deteksi teks `detectBalqisToBunaHandoffText(...)`, panggilan langsung `detectUserCallBunaText(...)` (*"panggil buna"*, *"kembali ke buna"*), atau tombol **BALQIS ⇄** pada kartu hero.

---

## 6. Struktur Repository Aktual

```text
/
├── server.ts                         # Express 4 server + WebSocket /api/ai/live + Vite dev middleware
├── package.json                      # Scripts: dev, build, start, lint (tsc --noEmit)
├── vite.config.ts                    # Vite + Tailwind v4 + PWA
├── capacitor.config.ts               # Native wrapper Android/iOS (id.bunawanatelier.app)
├── metadata.json                     # Name, description, permissions & capabilities
├── firebase-applet-config.json       # Konfigurasi project Firebase (bukan secret server)
├── .env.example                      # Daftar nama environment variable (tanpa nilai secret)
├── BUNAWAN_AI_TECHNICAL_IMPLEMENTATION_BLUEPRINT.md
├── public/assets/aistudio/           # Aset portrait BUNA, BALQIS & lampiran blueprint asli
├── android/ & ios/ & apk/            # Build native & distribusi APK
└── src/
    ├── App.tsx                       # Root routing SPA + mount BalqisSpeakingAvatar & StylistStandbyController
    ├── context/AtelierContext.tsx    # State global, cart, katalog, AI action executor (executeBalqisAction)
    ├── db/
    │   ├── drizzle.config.ts         # Konfigurasi Drizzle Kit
    │   ├── index.ts                  # Koneksi PostgreSQL pool
    │   ├── schema.ts                 # Skema tabel relasional Drizzle
    │   └── repository.ts             # Fungsi query & upsert store_snapshots
    ├── middleware/auth.ts            # requireAuth (verifikasi Firebase ID Token)
    ├── lib/
    │   ├── firebase-admin.ts         # Firebase Admin SDK
    │   ├── aiAgentProfiles.ts        # Profil karakter & voice hints BUNA/BALQIS/Support
    │   ├── stylistChatEngine.ts      # Prompt sistem, guardrails, role blocks, fallback lokal
    │   ├── buildCatalogSummary.ts    # Ringkasan katalog aktual untuk konteks AI
    │   ├── bunawanProductKnowledge.ts# Knowledge produk Bunawan Atelier
    │   ├── externalFashionSearch.ts  # Referensi tren eksternal
    │   ├── productRecommendationMatcher.ts
    │   ├── styleProfile.ts           # Profil gaya pengguna
    │   ├── whatsappBalqisEngine.ts   # Mesin CS/sales/tiket/receipt WhatsApp
    │   └── whatsappQrGateway.ts      # Adapter QR REST Gateway (WAHA/Evolution)
    ├── utils/
    │   ├── balqisActions.ts          # Parser action tag + handoff & user-call regex detectors
    │   ├── stylistSpeech.ts          # TTS/STT, WebAudio lip-sync telemetry, handoff state pub-sub
    │   ├── voiceCommands.ts          # Perintah suara deterministik
    │   ├── speechTextNormalizer.ts   # Normalisasi pelafalan TTS
    │   ├── commentModeration.ts      # Moderasi komentar otomatis
    │   └── ...                       # Utilitas QR, printer, ongkir, penjualan, YouTube, lagu
    ├── screens/                      # 25 layar SPA (Home, MyAi, Etalase, Keranjang, DasborAdmin, Kasir, Mitra, dll.)
    ├── components/                   # 43 komponen (Avatar, Standby, WhatsApp, Marketing, Map, Holiday, BottomSheet, dll.)
    ├── data/initialData.ts           # Data seed & preset awal
    ├── hooks/                        # Custom React hooks
    └── types/                        # Definisi TypeScript
```

---

## 7. Desain Database Aktual (Cloud SQL PostgreSQL + Drizzle ORM)

### 7.1 Tabel relasional existing (`src/db/schema.ts`)

| Tabel | Kolom Utama | Fungsi |
|---|---|---|
| `users` | `id`, `uid` (unik), `email`, `display_name`, `photo_url`, `created_at`, `updated_at` | Identitas pengguna (terhubung ke Firebase Auth UID) |
| `orders` | `id`, `order_code` (unik), `user_uid` (FK `users.uid`), `status`, `customer_name`, `wa`, `email`, `address`, `payment`, `proof`, `total`, `items` (JSONB), `created_at_label`, `created_at` | Pesanan pelanggan yang terhubung ke akun |
| `comments` | `id`, `comment_key` (unik), `showcase_key`, `user_uid` (FK), `author_name`, `time_label`, `text`, `created_at` | Komentar publik & ulasan |
| `user_favorites` | `id`, `user_uid` (FK), `item_key` (unique composite index), `created_at` | Favorit/wishlist pengguna |
| `ai_chat_messages` | `id`, `msg_key` (unik), `user_uid` (FK), `role`, `text`, `model_used`, `time_label`, `created_at` | Riwayat percakapan AI pengguna |
| `store_snapshots` | `id`, `scope` (unik), `payload` (JSONB), `updated_at` | Penyimpanan state terstruktur lintas modul |

### 7.2 Scope JSONB existing pada `store_snapshots`

| Scope | Isi / Kegunaan |
|---|---|
| `public_catalog` | Katalog produk, kategori, varian, promo, konfigurasi toko publik |
| `admin_private` | Konfigurasi privat admin & integrasi |
| `admin_auth` & `admin_session_secret` | Kredensial hash `scrypt` admin & secret sesi |
| `admin_staff_accounts` | Akun staf & peran |
| `admin_notifications` & `admin_activity_logs` | Notifikasi dan audit log admin |
| `admin_app_requests` | Permintaan aplikasi/fitting/layanan |
| `admin_mitra_accounts`, `mitra_cashiers`, `mitra_products`, `mitra_orders` | Ekosistem Mitra & Kasir |
| `account_daily_agendas` | Agenda harian tim/staff (non-Mitra Kasir) |
| `visitor_analytics` | Statistik kunjungan & interaksi |
| `whatsapp_settings` | Konfigurasi WhatsApp & BALQIS |
| `whatsapp_customers` | Profil pelanggan, nomor WA, consent/opt-out |
| `whatsapp_conversations` | Riwayat percakapan WhatsApp |
| `whatsapp_complaints` | Tiket keluhan & status eskalasi |
| `whatsapp_proofs` | Bukti pembayaran yang menunggu/sudah divalidasi |

### 7.3 Usulan evolusi schema lanjutan (opsional — belum dijalankan)

Saat volume percakapan, kampanye, dan analitik bertumbuh, `store_snapshots` untuk AI & WhatsApp dapat dinormalisasi secara bertahap menjadi tabel terindeks di Drizzle (`src/db/schema.ts`):
- `ai_agents` & `ai_agent_permissions` (versi prompt, tool allowlist, batas biaya)
- `ai_tool_executions` (audit pemanggilan tool, latensi, error code, input ter-redact)
- `ai_handoffs` (riwayat handoff BUNA ↔ BALQIS ↔ Human Queue)
- `ai_approval_requests` (antrean persetujuan admin untuk kampanye massal / perubahan sensitif)
- `ai_campaigns` (jadwal, target segmen, delivery/read/reply metrics)

> Perubahan skema dilakukan lewat `src/db/schema.ts` dan prosedur Drizzle migration setelah audit dampak, tanpa mengganggu data existing.

### 7.4 Catatan Firebase / Firestore

- Aplikasi menggunakan **Firebase Auth** untuk login akun pengguna (`firebase` + `firebase-admin`).
- Referensi project: `cobalt-router-86z7m`, Firestore Database ID: `ai-studio-bunawan-4722f200-4b47-4b03-9892-5a46bfd97a92`.
- Saat ini **tidak terdapat** file `firestore.rules` maupun `firebase-blueprint.json` lokal di repository karena penyimpanan aplikasi terpusat di **Cloud SQL (PostgreSQL)**. Bila di kemudian hari fitur client-side Firestore diaktifkan, wajib menambahkan `firestore.rules` ketat & pengujian akses lintas pengguna terlebih dahulu.

---

## 8. Daftar Endpoint API & WebSocket Aktual (`server.ts`)

### 8.1 AI, Suara, & Katalog Publik

| Method & Path | Fungsi |
|---|---|
| `GET /api/ai/status` | Status ketersediaan layanan AI, TTS, dan Live Voice |
| `POST /api/ai/chat` | Orkestrasi chat untuk `stylist` (BUNA) dan `customer-care` (BALQIS) |
| `POST /api/ai/transcribe` | Transkripsi audio ke teks |
| `POST /api/ai/tts` | Sintesis suara (TTS) server-side |
| `WS /api/ai/live` | WebSocket dua arah untuk live voice streaming |
| `GET /api/products/search` | Pencarian katalog produk aktual |
| `GET /api/store/public` | Snapshot katalog & konfigurasi publik |
| `POST /api/orders/submit` | Pengajuan pesanan dari halaman publik/keranjang |
| `POST /api/app-requests/submit` | Permintaan layanan / booking / aplikasi |

### 8.2 Database Terautentikasi (`requireAuth` — Firebase ID Token)

- `POST /api/db/me` · `GET /api/db/bootstrap`
- `POST /api/db/orders` · `PATCH /api/db/orders/:orderCode`
- `GET /api/db/comments` · `POST /api/db/comments` · `POST /api/comments/submit`
- `POST /api/db/favorites/toggle`
- `POST /api/db/ai-history` · `DELETE /api/db/ai-history`

### 8.3 WhatsApp Business Cloud API & QR Gateway

- `GET /api/whatsapp/webhook` (verifikasi challenge Meta)
- `POST /api/whatsapp/webhook` (event pesan & status dari Meta Cloud API)
- `POST /api/whatsapp/gateway-webhook` (event dari QR REST Gateway opsional)
- `GET /api/admin/whatsapp/gateway/status` · `POST /api/admin/whatsapp/gateway/start` · `GET /api/admin/whatsapp/gateway/qr` · `POST /api/admin/whatsapp/gateway/logout`
- `GET /api/admin/whatsapp/state`
- `GET/POST /api/admin/whatsapp/customers` · `PUT/DELETE /api/admin/whatsapp/customers/:phone`
- `GET/POST /api/admin/whatsapp/complaints` · `POST /api/admin/whatsapp/complaints/:ticketId/transition`
- `PUT /api/admin/whatsapp/settings`
- `POST /api/admin/whatsapp/conversations/:phone/reply` · `send-product` · `DELETE`
- `POST /api/admin/whatsapp/simulate-inbound`
- `POST /api/admin/whatsapp/proofs/:proofId/validate`

### 8.4 Admin, Staff, Mitra, Presence, Agenda, Media & Peta

- **Admin & Staff:** `/api/admin/{login,session,logout,bootstrap,change-password,store-sync,analytics,activity-log,notifications,app-requests,apk,staff,comments,trip-posts,songs}`
- **Mitra:** `/api/mitra/{register,login,me,profile,cashiers,products,orders}` & `/api/admin/mitra/{accounts,products,orders}`
- **Presence & Agenda:** `/api/presence/{heartbeat,logout,online}` & `/api/agenda/{items,assist}`
- **Peta, Hiburan & Health:** `/api/map/{geocode,destinations}`, `/api/youtube/search`, `/api/public/playlist/add`, `/api/songs/search`, `/api/public/songs/add`, `/api/stream-proxy`, `/api/tiktok/{live-status,stream-proxy}`, `/api/apk/status`, `/healthz`, `/api/health`

---

## 9. Guardrails, Keamanan, dan Kebijakan Eksekusi Tool

1. **Verifikasi backend wajib:** harga, stok, ongkir, pajak, total checkout, dan status pembayaran harus selalu dibaca & dihitung ulang di `server.ts`.
2. **Privasi UI & Secret:** nama engine AI disembunyikan di halaman pelanggan (`MyAiAssistantScreen.tsx`); seluruh API key hanya dibaca dari `process.env` di server.
3. **Anti prompt injection & scope strict:** aturan `STRICT_SCOPE_RULES` di `src/lib/stylistChatEngine.ts` membatasi AI pada domain Bunawan Atelier dan melarang SQL/shell/kode arbitrer.
4. **Otorisasi berlapis:** endpoint `/api/db/*` wajib Firebase ID Token (`requireAuth`), `/api/admin/*` wajib sesi admin/staff terverifikasi, `/api/mitra/*` terisolasi per akun mitra.
5. **WhatsApp compliance:** hormati *consent*, mekanisme *opt-out* (`STOP`), jendela layanan 24 jam Meta, validasi signature webhook (`WHATSAPP_APP_SECRET` / `WHATSAPP_GATEWAY_WEBHOOK_SECRET`), serta idempotency event.
6. **Human approval:** kampanye massal, perubahan harga/diskon besar, perubahan permission agen, dan penghapusan data harus disetujui admin.

---

## 10. Environment Variables Aktual (`.env.example` — Tanpa Nilai Secret)

```env
# AI Providers (Server-side only)
GEMINI_API_KEY=
OPENROUTER_API_KEY=
XAI_API_KEY=
GROK_API_KEY=
GROQ_API_KEY=

# Application URL & Maps
APP_URL=
VITE_GOOGLE_MAPS_API_KEY=

# Cloud SQL (PostgreSQL) runtime & Drizzle schema credentials
SQL_HOST=
SQL_DB_NAME=
SQL_USER=
SQL_PASSWORD=
SQL_ADMIN_USER=
SQL_ADMIN_PASSWORD=

# Admin & Firebase ID Token verification
ADMIN_PASSCODE=
FIREBASE_PROJECT_ID=

# Official WhatsApp Business Cloud API (Meta) — server-side only
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=

# Optional Open-Source WhatsApp QR REST Gateway (WAHA / Evolution API) — server-side only
WHATSAPP_GATEWAY_URL=
WHATSAPP_GATEWAY_API_KEY=
WHATSAPP_GATEWAY_SESSION=
WHATSAPP_GATEWAY_WEBHOOK_SECRET=
```

---

## 11. Status Implementasi & Gap Analysis terhadap Blueprint Awal

### Sudah Selesai & Berjalan ✅
- Arsitektur full-stack React 19 + Vite 8 + Express 4 (`server.ts`) + WebSocket `/api/ai/live`.
- Cloud SQL (PostgreSQL) + Drizzle ORM + Firebase Auth + session admin/staff/mitra.
- Tiga AI Agent resmi (**BUNA**, **BALQIS**, **Bunawan Customer Support**) dengan prompt terstruktur dan profil karakter.
- Engine AI server-side (Gemini + OpenRouter.ai + fallback lokal) dengan UI pelanggan bersih tanpa menampilkan nama engine.
- Avatar animasi hidup **BUNA** & **BALQIS** (termasuk rig bibir tekstur asli untuk BALQIS), *hand off* otomatis **BUNA ↔ BALQIS** di halaman utama, frame mengambang lintas halaman, chat teks, dan suara standby.
- Integrasi WhatsApp dual-mode (Cloud API Meta + opsional QR Gateway), tiket keluhan, data pelanggan, validasi bukti bayar, dan panel admin.
- Modul bisnis lengkap: Katalog/Etalase, Bottom Sheet detail produk, Keranjang, Checkout, Kasir POS QR, Mitra, Agenda harian, Map (Leaflet & Google Maps), Hiburan, dan tema animasi hari raya nasional.

### Gap / Prioritas Hardening Berikutnya 🔶
1. **Normalisasi tabel AI & Audit** (`ai_agents`, `ai_tool_executions`, `ai_handoffs`, `ai_approval_requests`, `ai_campaigns`) di `src/db/schema.ts` saat skala log & kampanye meningkat.
2. **Signature & Idempotency Enforcement** menyeluruh pada webhook WhatsApp Cloud API & QR Gateway, plus penyimpanan tabel dedup event ID.
3. **Consent & Opt-out Guard otomatis** sebelum setiap pengiriman broadcast/follow-up marketing terjadwal + antrean *approval* eksplisit admin.
4. **Rate limiting & budget guard** terukur per endpoint AI (`/api/ai/chat`, `/api/ai/tts`, `/api/ai/transcribe`, `/api/ai/live`) serta structured correlation ID di log server.
5. **Automated Test Suite** (unit test routing/handoff/parser, integration test checkout/stok/webhook, dan security test akses lintas user/mitra).
6. **Observability produksi** (latensi model, error rate, token/biaya per agen, status koneksi WA di dashboard admin tanpa menampilkan secret).

---

## 12. Checklist Verifikasi, Keamanan, & Rilis

- [ ] Verifikasi `npm run lint` (`tsc --noEmit`) dan `npm run build` (`vite build`) lulus.
- [ ] Seluruh variabel secret (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `SQL_*`, `WHATSAPP_*`, `ADMIN_PASSCODE`) hanya berada di environment server.
- [ ] Uji isolasi data: User A tidak dapat membaca `orders` atau `ai_chat_messages` User B; Mitra A tidak dapat mengakses data Mitra B.
- [ ] Uji webhook WhatsApp menolak signature tidak valid & tidak mengirim duplikat.
- [ ] Uji pelanggan yang opt-out (`STOP`) otomatis dikecualikan dari kampanye.
- [ ] Uji handoff **BUNA ↔ BALQIS** di halaman utama, halaman Buna, dan mode suara standby (termasuk harga & stok aktual).
- [ ] Pastikan backup/restore Cloud SQL PostgreSQL dan rollback plan tersedia sebelum rilis produksi.
- [ ] Tetapkan kebijakan retensi data percakapan dan kepatuhan UU PDP Indonesia bersama pemilik bisnis.

---

## 13. Keputusan Bisnis yang Masih Perlu Ditetapkan

1. Durasi retensi riwayat percakapan website dan WhatsApp (`ai_chat_messages`, `whatsapp_conversations`).
2. Batas nominal/jumlah kampanye WhatsApp massal & daftar tindakan yang wajib *approval* admin.
3. Jam operasional & PIC staf manusia yang menerima eskalasi dari BALQIS dan Bunawan Customer Support.
4. Target batas biaya bulanan / token budget per agen AI.
5. Jadwal aktivasi resmi nomor Meta WhatsApp Business Cloud API produksi (vs mode QR Gateway sementara).

**Akhir dokumen.**
