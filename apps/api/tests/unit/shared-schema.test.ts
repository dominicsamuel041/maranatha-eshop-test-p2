import { describe, expect, test } from "bun:test";
import { createOrderSchema } from "../../../../packages/shared/src/index"; // sesuaikan jika nama workspace di packages/shared/package.json berbeda, atau pakai "../../../../packages/shared/src/index"

describe("createOrderSchema", () => {
  const validPayload = {
    customerName: "Budi Santoso",
    customerEmail: "budi@example.com",
    customerPhone: "08123456789",
    shippingAddress: "Jl. Surya Sumantri No. 65, Bandung",
    items: [{ productId: 1, qty: 2 }],
  };

  test("menerima payload yang valid", () => {
    const parsed = createOrderSchema.parse(validPayload);
    expect(parsed).toEqual(validPayload);
  });

  test("menolak email yang tidak valid", () => {
    const result = createOrderSchema.safeParse({
      ...validPayload,
      customerEmail: "bukan-email",
    });
    expect(result.success).toBe(false);
  });

  test("menolak qty > 99", () => {
    const result = createOrderSchema.safeParse({
      ...validPayload,
      items: [{ productId: 1, qty: 100 }],
    });
    expect(result.success).toBe(false);
  });

  test("menolak shippingAddress < 10 karakter", () => {
    const result = createOrderSchema.safeParse({
      ...validPayload,
      shippingAddress: "Pendek",
    });
    expect(result.success).toBe(false);
  });

  test("menghapus (strip) field harga yang dikirim client", () => {
    const parsed = createOrderSchema.parse({
      ...validPayload,
      price: 100,
      subtotal: 100,
      shippingFee: 0,
      total: 100,
      items: [{ productId: 1, qty: 2, unitPrice: 50, price: 50 }],
    });

    expect("price" in parsed).toBe(false);
    expect("subtotal" in parsed).toBe(false);
    expect("shippingFee" in parsed).toBe(false);
    expect("total" in parsed).toBe(false);
    expect("unitPrice" in parsed.items[0]!).toBe(false);
    expect("price" in parsed.items[0]!).toBe(false);
  });
});