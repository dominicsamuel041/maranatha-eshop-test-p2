import { describe, expect, test } from "bun:test";
import { generateOrderCode } from "../../src/lib/order-code";

describe("generateOrderCode", () => {
  test("menghasilkan format ORD- diikuti 8 karakter tanpa I, O, 0, 1", () => {
    const pattern = /^ORD-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
    const forbidden = /[IO01]/;

    for (let i = 0; i < 500; i++) {
      const code = generateOrderCode();
      expect(code).toMatch(pattern);
      expect(code.slice(4)).not.toMatch(forbidden);
    }
  });
});