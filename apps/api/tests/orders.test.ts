import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import type { Pool } from "mysql2/promise";
import { createPool } from "mysql2/promise";
import { setupTestDb, getTestPool, teardownTestDb, resetToSeed } from "./setup";
import { buildApp } from "../src/app";
import { adminToken, ADMIN_COOKIE } from "../src/lib/auth";
import { memberToken, MEMBER_COOKIE } from "../src/lib/member-session";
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

type ProductRow = { id: number; name: string; price: number; stock: number; is_active: number };

async function getProducts(): Promise<ProductRow[]> {
  const [rows] = await pool.query<ProductRow[]>(
    "SELECT id, name, price, stock, is_active FROM products ORDER BY id"
  );
  return rows;
}

const validCustomer = {
  customerName: "Budi Santoso",
  customerEmail: "budi@example.com",
  customerPhone: "081234567890",
  shippingAddress: "Jl. Melati No. 10, Bandung, Jawa Barat",
};

describe("POST /api/orders", () => {
  test("valid order -> 201, server-computed totals, item snapshots", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const a = products[0]!;
    const b = products[2]!;

    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        items: [
          { productId: a.id, qty: 2 },
          { productId: b.id, qty: 1 },
        ],
      }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { code: string };
    expect(body.code).toMatch(/^ORD-[A-Z0-9]{8}$/);

    // lookup
    const lookup = await app.request(`/api/orders/${body.code}`);
    expect(lookup.status).toBe(200);
    const order = (await lookup.json()) as {
      code: string;
      status: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      items: { productName: string; unitPrice: number; qty: number; lineTotal: number }[];
      createdAt: string;
      paidAt: string | null;
      payment: { bankName: string; accountNumber: string; accountHolder: string };
      customerEmail?: string;
      customerPhone?: string;
    };
    const expectedSubtotal = a.price * 2 + b.price * 1;
    expect(order.subtotal).toBe(expectedSubtotal);
    expect(order.shippingFee).toBe(env.shippingFlatFee);
    expect(order.total).toBe(expectedSubtotal + env.shippingFlatFee);
    expect(order.status).toBe("pending");
    expect(new Date(order.createdAt).toISOString()).toBe(order.createdAt);
    expect(order.paidAt).toBeNull();
    expect(order.items).toEqual([
      { productName: a.name, unitPrice: a.price, qty: 2, lineTotal: a.price * 2 },
      { productName: b.name, unitPrice: b.price, qty: 1, lineTotal: b.price * 1 },
    ]);
    expect(order.payment).toEqual({
      bankName: env.bankName,
      accountNumber: env.bankAccountNumber,
      accountHolder: env.bankAccountHolder,
    });
    // data sensitif tidak bocor di endpoint publik
    expect(order.customerEmail).toBeUndefined();
    expect(order.customerPhone).toBeUndefined();
  });

  test("guest order saves memberId as null and paidAt becomes ISO string after approve", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        items: [{ productId: products[0]!.id, qty: 1 }],
      }),
    });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };

    const [rows] = await pool.query<{ id: number; member_id: number | null }[]>(
      "SELECT id, member_id FROM orders WHERE code = ?",
      [code]
    );
    expect(rows.length).toBe(1);
    expect(rows[0]!.member_id).toBeNull();

    const approveRes = await app.request(`/api/admin/orders/${rows[0]!.id}/approve`, {
      method: "POST",
      headers: { cookie: `${ADMIN_COOKIE}=${adminToken(env.adminSessionSecret)}` },
    });
    expect(approveRes.status).toBe(200);

    const lookup = await app.request(`/api/orders/${code}`);
    expect(lookup.status).toBe(200);
    const order = (await lookup.json()) as { status: string; createdAt: string; paidAt: string | null };
    expect(order.status).toBe("paid");
    expect(new Date(order.createdAt).toISOString()).toBe(order.createdAt);
    expect(typeof order.paidAt).toBe("string");
    expect(new Date(order.paidAt!).toISOString()).toBe(order.paidAt!);
  });

  test("order code collision (ER_DUP_ENTRY) retries and succeeds", async () => {
    const collideCode = "ORD-COLLIDE1";
    const retryCode = "ORD-RETRY222";
    await pool.query(
      "INSERT INTO orders (code, customer_name, customer_email, customer_phone, shipping_address, subtotal, shipping_fee, total, status) VALUES (?, 'Existing', 'ex@test.dev', '081234', 'Jl. Existing No. 1', 10000, 15000, 25000, 'pending')",
      [collideCode]
    );

    try {
      const products = await getProducts();
      const sequence = [collideCode, collideCode, retryCode];
      let calls = 0;
      const app = buildApp({
        pool,
        env,
        generateOrderCode: () => sequence[calls++] ?? retryCode,
      });

      const res = await app.request("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...validCustomer,
          items: [{ productId: products[0]!.id, qty: 1 }],
        }),
      });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { code: string };
      expect(body.code).toBe(retryCode);
      expect(calls).toBe(3);

      const lookup = await app.request(`/api/orders/${retryCode}`);
      expect(lookup.status).toBe(200);
    } finally {
      await pool.query("DELETE FROM orders WHERE code IN (?, ?)", [collideCode, retryCode]);
    }
  });

  test("order code collision exhausting 3 attempts returns 500", async () => {
    const collideCode = "ORD-COLLIDE2";
    await pool.query(
      "INSERT INTO orders (code, customer_name, customer_email, customer_phone, shipping_address, subtotal, shipping_fee, total, status) VALUES (?, 'Existing', 'ex@test.dev', '081234', 'Jl. Existing No. 1', 10000, 15000, 25000, 'pending')",
      [collideCode]
    );

    try {
      const products = await getProducts();
      let calls = 0;
      const app = buildApp({
        pool,
        env,
        generateOrderCode: () => {
          calls++;
          return collideCode;
        },
      });

      const res = await app.request("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...validCustomer,
          items: [{ productId: products[0]!.id, qty: 1 }],
        }),
      });
      expect(res.status).toBe(500);
      expect(calls).toBe(3);
    } finally {
      await pool.query("DELETE FROM orders WHERE code = ?", [collideCode]);
    }
  });

  test("member session links order to member", async () => {
    const demoId = await resetToSeed();
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: `${MEMBER_COOKIE}=${memberToken(env.adminSessionSecret, demoId)}`,
      },
      body: JSON.stringify({
        ...validCustomer,
        items: [{ productId: products[0]!.id, qty: 1 }],
      }),
    });
    expect(res.status).toBe(201);
    const [rows] = await pool.query<{ member_id: number | null }[]>(
      "SELECT member_id FROM orders ORDER BY id DESC LIMIT 1"
    );
    expect(rows[0]!.member_id).toBe(demoId);
  });

  test("unknown product -> 400 PRODUCT_UNAVAILABLE", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        items: [{ productId: 9999, qty: 1 }],
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("PRODUCT_UNAVAILABLE");
  });

  test("inactive product -> 400 PRODUCT_UNAVAILABLE", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const p = products[0]!;
    await pool.query("UPDATE products SET is_active = 0 WHERE id = ?", [p.id]);
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        items: [{ productId: p.id, qty: 1 }],
      }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("PRODUCT_UNAVAILABLE");
    await pool.query("UPDATE products SET is_active = 1 WHERE id = ?", [p.id]);
  });

  test("qty exceeds stock -> 409 OUT_OF_STOCK with available list", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const p = products[0]!;
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        items: [{ productId: p.id, qty: p.stock + 10 }],
      }),
    });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; items: { productId: number; available: number }[] };
    expect(body.error).toBe("OUT_OF_STOCK");
    expect(body.items).toEqual([{ productId: p.id, available: p.stock }]);
  });

  test("invalid body -> 400 VALIDATION (price fields stripped)", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const res = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...validCustomer,
        customerName: "",
        items: [{ productId: products[0]!.id, qty: 1, unitPrice: 1 }],
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("VALIDATION");
  });

  test("qty 99 is accepted when stock is sufficient", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const p = products[0]!;
    await pool.query("UPDATE products SET stock = 100 WHERE id = ?", [p.id]);
    try {
      const res = await app.request("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...validCustomer,
          items: [{ productId: p.id, qty: 99 }],
        }),
      });
      expect(res.status).toBe(201);
      const { code } = (await res.json()) as { code: string };
      const lookup = await app.request(`/api/orders/${code}`);
      expect(lookup.status).toBe(200);
      const order = (await lookup.json()) as { subtotal: number; items: { qty: number; lineTotal: number }[] };
      expect(order.items[0]!.qty).toBe(99);
      expect(order.subtotal).toBe(p.price * 99);
    } finally {
      await pool.query("UPDATE products SET stock = ? WHERE id = ?", [p.stock, p.id]);
    }
  });

  test("qty 100, qty <= 0, and non-positive productId -> 400 VALIDATION", async () => {
    const app = buildApp({ pool, env });
    const products = await getProducts();
    const validId = products[0]!.id;
    const invalidCases = [
      { productId: validId, qty: 100 },
      { productId: validId, qty: 0 },
      { productId: validId, qty: -1 },
      { productId: 0, qty: 1 },
      { productId: -5, qty: 1 },
    ];

    for (const item of invalidCases) {
      const res = await app.request("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...validCustomer,
          items: [item],
        }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("VALIDATION");
    }
  });

  test("unknown code -> 404", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/orders/ORD-UNKNOWNX");
    expect(res.status).toBe(404);
  });
});
