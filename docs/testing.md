# Panduan Testing Maranatha

Dokumentasi lengkap untuk menjalankan, menulis, dan memelihara seluruh suite test di repositori **Maranatha** (unit test, integration test API, E2E test web dengan Playwright, serta smoke test).

---

## 1. Peta Test

Suite test mengikuti **piramida testing**: banyak unit test terisolasi, integration test API terhadap MySQL nyata, dan beberapa skenario E2E utama di browser.

| File Test | Apa yang Diuji | Jenis | Kebutuhan (DB / Jaringan) |
|---|---|---|---|
| `apps/api/tests/unit/order-code.test.ts` | Format kode order `ORD-` + 8 karakter tanpa `I/O/0/1` | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/auth.test.ts` | `adminToken` (stabilitas & beda secret) dan `adminPasswordMatches` (termasuk panjang string berbeda) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/member-session.test.ts` | `memberToken` dan `memberIdFromCookie` (cookie valid, kosong, atau palsu) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/s3.test.ts` | `createS3Presigner` via mock `@aws-sdk/s3-presigned-post`: penolakan non-gambar & format key `products/<uuid>-<nama>` | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/env.test.ts` | `envFromProcess`: parsing `Env` lengkap & error `env <KEY> is required` jika variabel wajib hilang | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/shared-schema.test.ts` | `createOrderSchema`: email invalid, `qty > 99`, alamat `< 10` karakter, strip field harga dari client | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/db.test.ts` | Schema Drizzle, seed 8 produk & member demo, idempotensi seed, constraint unik `orders.code` | Integration | MySQL test (`:3308`) |
| `apps/api/tests/products.test.ts` | `GET /api/products`, `GET /api/products/:id` (aktif, arsip 404, unknown 404), dan `GET /health` | Integration | MySQL test (`:3308`) |
| `apps/api/tests/member-auth.test.ts` | `POST /api/auth/register`, `login`, `logout`, `GET /api/auth/me` (cookie `member_session`, duplicate email `409`) | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-auth.test.ts` | `POST /api/admin/login`, `logout`, `GET /api/admin/me` (cookie `admin_session` HttpOnly/SameSite, secret berbeda `401`) | Integration | MySQL test (`:3308`) |
| `apps/api/tests/orders.test.ts` | `POST /api/orders` & `GET /api/orders/:code`: hitung total server-side, relasi `memberId` / guest `null`, retry kolisi `ER_DUP_ENTRY`, edge `qty` & `productId`, timestamp ISO, non-PII | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-orders.test.ts` | Guard auth `/api/admin/orders*`, list + filter status, detail `:id`, `approve` (kurangi stok + `paidAt` ISO), `cancel`, error transisi status | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-products.test.ts` | Guard auth, CRUD admin produk (`POST`, `PATCH`, refleksi ke list/detail publik, arsip & aktifkan lagi), `POST /api/admin/uploads/presign` | Integration | MySQL test (`:3308`) |
| `apps/web/e2e/catalog-cart.spec.ts` | Home & `/products` render kartu produk (SSR), tambah ke cart → badge bertambah → qty tersimpan setelah reload (`localStorage`) | E2E (Playwright) | MySQL dev (`:3306`) + API (`:8787`) + Web (`:5173`) |
| `apps/web/e2e/checkout-admin.spec.ts` | Checkout → redirect `/order/:code` (`pending` + instruksi transfer) → login admin → approve → `/order/:code` tampil `paid` | E2E (Playwright) | MySQL dev (`:3306`) + API (`:8787`) + Web (`:5173`) |
| `apps/web/e2e/auth.spec.ts` | Register member baru → auto-login → logout → login ulang → logout | E2E (Playwright) | MySQL dev (`:3306`) + API (`:8787`) + Web (`:5173`) |
| `scripts/smoke.sh` | Smoke test `curl`: buat order → login admin → approve → cek status `paid` | E2E (Bash) | MySQL dev (`:3306`) + API + Web hidup, `python3` |

---

## 2. Konvensi Penamaan & Struktur

- **Unit test API:** diletakkan di `apps/api/tests/unit/<modul>.test.ts` (`*.test.ts`). Tidak boleh menyentuh database, jaringan, atau mengimpor `apps/api/src/index.ts` (karena `src/index.ts` langsung membaca `DATABASE_URL` dan `envFromProcess()` saat modul di-load).
- **Integration test API:** diletakkan di `apps/api/tests/<fitur>.test.ts` (`*.test.ts`). Memakai helper database test dari `apps/api/tests/setup.ts`.
- **E2E test web (Playwright):** diletakkan di `apps/web/e2e/<alur>.spec.ts` (`*.spec.ts`), sesuai `testDir: './e2e'` di `apps/web/playwright.config.ts`.
- **Framework & runner:**
  - API (unit + integration) menggunakan `bun:test`.
  - Web (E2E) menggunakan `@playwright/test`.

---

## 3. Cara Menjalankan Test

### Prasyarat Umum

1. **Bun ≥ 1.1** dan dependensi terpasang (`bun install` dari root repo).
2. **Docker** untuk menjalankan container MySQL.

### A. Unit Test API (tanpa database)

Jalankan dari direktori `apps/api`:

```bash
cd apps/api
bun test tests/unit
```

Untuk menjalankan satu file unit test saja:

```bash
cd apps/api
bun test tests/unit/order-code.test.ts
```

### B. Unit + Integration Test API (butuh MySQL test di port `3308`)

1. Nyalakan service `mysql-test` dari `docker-compose.yml`:

```bash
docker compose up -d mysql-test
```

2. Jalankan seluruh test dari direktori `apps/api` (penting: **harus dari `apps/api`**, lihat bagian pemecahan masalah):

```bash
cd apps/api
bun test
```

Filter hanya satu file integration test atau nama test tertentu:

```bash
cd apps/api
bun test tests/orders.test.ts
bun test -t "ER_DUP_ENTRY"
```

#### Variabel Environment Test API

- `apps/api/tests/setup.ts` menggunakan konstanta `TEST_URL = "mysql://root:root@localhost:3308/maranatha_test"` dan menuliskannya ke `process.env.DATABASE_URL` di dalam `setupTestDb()`.
- Di `.env.example`, tersedia variabel `DATABASE_URL_TEST=mysql://root:root@localhost:3308/maranatha_test` sebagai referensi port/database test (berbeda dari `DATABASE_URL` dev di port `3306` agar data dev tidak terhapus oleh `resetToSeed()`).
- Test API membangun objek `Env` literal sendiri di setiap file test sehingga tidak bergantung pada file `.env` lokal.

### C. E2E Test Web dengan Playwright

Playwright di `apps/web/playwright.config.ts` mengarah ke `baseURL: 'http://localhost:5173'` dan menyalakan `webServer` dengan perintah `bun run dev` dari root repo (yang menjalankan API di `:8787` dan Vite/SvelteKit di `:5173`).

1. Pastikan file `.env` sudah ada di root repo (salin dari `.env.example`) dan `mysql` dev hidup + sudah dimigrasi & di-seed:

```bash
cp .env.example .env          # jika belum ada
docker compose up -d mysql
bun run db:migrate && bun run db:seed
```

2. Install browser Playwright (cukup sekali per mesin):

```bash
cd apps/web
bunx playwright install
```

3. Jalankan test Playwright:

```bash
cd apps/web
bunx playwright test
```

Menjalankan satu file spec atau mode UI/headed:

```bash
cd apps/web
bunx playwright test e2e/checkout-admin.spec.ts
bunx playwright test --headed
```

> Catatan env untuk Playwright:
> - `API_INTERNAL_URL` (default `http://localhost:8787`) dipakai SSR SvelteKit.
> - `ADMIN_PASSWORD` (default `admin123` di `.env.example` dan di `e2e/checkout-admin.spec.ts`) harus cocok antara `.env` API dan proses Playwright jika diubah.

### D. Typecheck & Smoke Test

- **Typecheck API (`tsc --noEmit`):**

```bash
bun run typecheck
```

- **Typecheck Web (`svelte-check`):**

```bash
bun run check --filter web
```

- **Smoke test cepat (`curl`):** jalankan saat `bun run dev` sedang aktif dan `python3` tersedia:

```bash
scripts/smoke.sh http://localhost:5173
```

---

## 4. Cara Menulis Test Baru

### A. Pola Integration Test API (`bun:test`)

Setiap integration test API wajib mengikuti pola berikut (lihat contoh lengkap di `apps/api/tests/admin-auth.test.ts` dan `apps/api/tests/orders.test.ts`):

1. **Setup & Teardown DB:** panggil `setupTestDb()`, `getTestPool()`, dan `teardownTestDb()` dari `./setup`.
2. **Isolasi state:** panggil `await resetToSeed()` hanya pada test yang sensitif terhadap sisa state/jumlah baris atau butuh `id` member demo (`demo@maranatha.dev`). Jangan memanggilnya di setiap test jika tidak perlu agar durasi suite tetap cepat.
3. **Inisialisasi app:** gunakan `buildApp({ pool, env })` (atau sertakan `uploads: createS3Presigner(env)` / `generateOrderCode` saat diperlukan) lalu kirim request lewat `await app.request(path, init)` (in-process, tanpa server HTTP).
4. **Forging cookie auth:** jangan melakukan round-trip login di tiap test yang hanya butuh sesi terautentikasi. Gunakan helper `adminToken` + `ADMIN_COOKIE` atau `memberToken` + `MEMBER_COOKIE`.

Contoh salinan pola dari `apps/api/tests/admin-auth.test.ts`:

```ts
import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { setupTestDb, getTestPool, teardownTestDb } from "./setup";
import { buildApp } from "../src/app";
import { adminToken, ADMIN_COOKIE } from "../src/lib/auth";
import type { Env } from "../src/env";

let pool: ReturnType<typeof getTestPool>;

beforeAll(async () => {
  await setupTestDb();
  pool = getTestPool();
});

afterAll(async () => {
  await teardownTestDb();
});

const env: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "test-secret",
  shippingFlatFee: 15000,
  bankName: "BCA",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "PT Test",
  s3Bucket: "maranatha",
  s3Region: "us-east-1",
  s3PublicBaseUrl: "http://localhost:9000/maranatha",
  awsAccessKeyId: "test",
  awsSecretAccessKey: "test",
};

describe("contoh endpoint admin", () => {
  test("menolak request tanpa cookie (401 UNAUTHORIZED)", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/admin/me");
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("UNAUTHORIZED");
  });

  test("mengizinkan request dengan cookie admin valid", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/admin/me", {
      headers: { cookie: `${ADMIN_COOKIE}=${adminToken(env.adminSessionSecret)}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { role: string };
    expect(body.role).toBe("admin");
  });
});
```

### B. Pola Unit Test (`apps/api/tests/unit/`)

- Impor langsung fungsi murni / modul dari `../../src/...` atau `../../../../packages/shared/src/index`.
- Jika modul memakai SDK eksternal (seperti `@aws-sdk/s3-presigned-post`), mock menggunakan `mock.module(...)` dari `bun:test` sebelum `await import(...)` (lihat `apps/api/tests/unit/s3.test.ts`).
- Jika test memodifikasi `process.env`, simpan dan pulihkan nilai aslinya di `beforeEach` / `afterEach` (lihat `apps/api/tests/unit/env.test.ts`).

### C. Pola E2E Test Web (`apps/web/e2e/`)

- Gunakan `test` dan `expect` dari `@playwright/test`.
- Berinteraksi layaknya pengguna nyata (`page.goto`, `getByRole`, `getByLabel`, `getByTestId`, `click`, `fill`) dan hindari menguji detail internal store atau panggilan API langsung jika sudah diuji di API test.
- Untuk data yang dibuat selama test (misalnya email register atau kartu order di `/admin`), gunakan email unik (`Date.now()`) atau locator spesifik kode order (`page.locator('div.p-4', { hasText: orderCode })`) agar aman meski database dev berisi data dari sesi sebelumnya.
- Contoh referensi ada di `apps/web/e2e/catalog-cart.spec.ts`, `apps/web/e2e/checkout-admin.spec.ts`, dan `apps/web/e2e/auth.spec.ts`.

---

## 5. Kontrak Error API

Seluruh error API mengembalikan JSON berbentuk `{ "error": "CODE" }` dengan kode huruf kapital (plus field tambahan `items` khusus pada `OUT_OF_STOCK` saat checkout). Saat menulis assertion di test, periksa **status HTTP dan `body.error` persis** sesuai daftar berikut:

| Kode Error | HTTP Status | Endpoint / Konteks | Keterangan |
|---|---|---|---|
| `VALIDATION` | `400` | `POST /api/orders`, `POST/PATCH /api/admin/products`, `POST /api/admin/uploads/presign`, `POST /api/auth/register`, `POST /api/auth/login` | Payload JSON tidak valid atau melanggar skema zod |
| `PRODUCT_UNAVAILABLE` | `400` | `POST /api/orders` | `productId` tidak ada di DB atau produk nonaktif (`isActive = false`) |
| `INVALID_CONTENT_TYPE` | `400` | `POST /api/admin/uploads/presign` | Tipe file bukan `image/jpeg`, `image/png`, atau `image/webp` |
| `UNAUTHORIZED` | `401` | Semua `/api/admin/*` (kecuali login/logout), `GET /api/auth/me` | Cookie sesi tidak ada, kadaluarsa, atau signature HMAC tidak cocok |
| `WRONG_PASSWORD` | `401` | `POST /api/admin/login` | Password admin salah |
| `WRONG_CREDENTIALS` | `401` | `POST /api/auth/login` | Email tidak ditemukan atau password member salah |
| `NOT_FOUND` | `404` | `GET /api/products/:id`, `GET /api/orders/:code`, `GET /api/admin/orders/:id`, `POST /api/admin/orders/:id/approve\|cancel`, `PATCH /api/admin/products/:id` | Resource dengan ID/kode tersebut tidak ada (atau produk arsip di endpoint publik) |
| `EMAIL_TAKEN` | `409` | `POST /api/auth/register` | Email sudah terdaftar di tabel `members` |
| `OUT_OF_STOCK` | `409` | `POST /api/orders`, `POST /api/admin/orders/:id/approve` | Stok tidak cukup. Di `POST /api/orders` menyertakan `{ error: "OUT_OF_STOCK", items: [{ productId, available }] }` |
| `INVALID_STATE` | `409` | `POST /api/admin/orders/:id/approve`, `POST /api/admin/orders/:id/cancel` | Order bukan berstatus `pending` (sudah `paid` atau `cancelled`) |
| `INTERNAL` | `500` | `POST /api/orders` | Fallback jika loop retry insert kode unik keluar tanpa hasil |

---

## 6. Pemecahan Masalah Umum

### 1. Error migrasi tidak ditemukan (`Can't find meta/_journal.json` / `./drizzle` not found)

**Penyebab:** `runMigrations()` di `apps/api/src/db/migrate.ts` mencari folder `./drizzle` relatif terhadap working directory saat perintah dijalankan. Jika menjalankan `bun run test` dari root repo, path `./drizzle` tidak ditemukan.

**Solusi:** Selalu masuk ke `apps/api` sebelum menjalankan `bun test`:

```bash
cd apps/api && bun test
```

### 2. `ER_ACCESS_DENIED_ERROR` atau `ECONNREFUSED` ke `localhost:3308`

**Penyebab:** Container `mysql-test` belum menyala, masih dalam proses inisialisasi awal, atau ada instance MySQL lain di port `3308` dengan password root yang berbeda.

**Solusi:**
- Pastikan container berjalan dan healthy:
  ```bash
  docker compose up -d mysql-test
  docker compose ps
  ```
- Tunggu hingga healthcheck MySQL selesai (~5–15 detik saat pertama kali start) lalu ulangi `bun test`.

### 3. Port `3308` (atau `3306` / `5173` / `8787`) bentrok

**Penyebab:** Service lain atau container Docker dari proyek lain sudah memakai port tersebut.

**Solusi:**
- Cek proses/container yang memakai port (misalnya `docker ps` atau `lsof -i :3308` / `netstat -ano | findstr 3308`).
- Hentikan service yang bentrok, atau ubah mapping port di `docker-compose.yml` bila diperlukan (untuk test API, sesuaikan juga `TEST_URL` di `apps/api/tests/setup.ts` jika port host diubah).

### 4. Integration test terasa flaky atau gagal saat dijalankan berulang

**Penyebab:**
- File test yang mengubah data seed (misalnya menonaktifkan produk, menambah produk, atau menguji jumlah produk seed tepat `8`) tidak memanggil `resetToSeed()` atau tidak mengembalikan baris yang diubah.
- Member baru atau order baru bertabrakan dengan data tetap.

**Solusi:**
- Panggil `await resetToSeed()` di awal test yang mengasumsikan kondisi seed bersih (seperti di `products.test.ts`), atau gunakan `try ... finally` untuk membersihkan data uji/mengembalikan stok.
- Gunakan suffix acak (`crypto.randomUUID()`) untuk email member dan nama produk uji baru.

### 5. Playwright timeout atau gagal di `webServer` / `localhost:5173`

**Penyebab:**
- Database dev (`mysql` di `:3306`) belum nyala atau belum dijalankan `bun run db:migrate && bun run db:seed`, sehingga halaman `/` dan `/products` kosong (0 kartu produk).
- File `.env` belum dibuat dari `.env.example`, sehingga server API gagal start (`env <KEY> is required`).
- Browser Playwright belum di-install (`bunx playwright install`).

**Solusi:**
- Jalankan `cp .env.example .env`, nyalakan `docker compose up -d mysql`, lalu jalankan `bun run db:migrate && bun run db:seed`.
- Pastikan `bunx playwright install` sudah dijalankan di `apps/web`.
- Saat test gagal, periksa screenshot dan trace di `apps/web/test-results/` (dibuka dengan `bunx playwright show-trace <path-trace.zip>`).
