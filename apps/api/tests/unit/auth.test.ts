import { describe, expect, test } from "bun:test";
import { adminToken, adminPasswordMatches } from "../../src/lib/auth";

describe("auth", () => {
  describe("adminToken", () => {
    test("stabil untuk secret yang sama", () => {
      const token1 = adminToken("super-secret-123");
      const token2 = adminToken("super-secret-123");
      expect(token1).toBe(token2);
      expect(token1.length).toBeGreaterThan(0);
    });

    test("menghasilkan token berbeda untuk secret yang berbeda", () => {
      const token1 = adminToken("secret-A");
      const token2 = adminToken("secret-B");
      expect(token1).not.toBe(token2);
    });
  });

  describe("adminPasswordMatches", () => {
    test("mengembalikan true jika password sama persis", () => {
      expect(adminPasswordMatches("rahasia123", "rahasia123")).toBe(true);
    });

    test("mengembalikan false jika password salah dengan panjang sama", () => {
      expect(adminPasswordMatches("rahasia124", "rahasia123")).toBe(false);
    });

    test("resisten terhadap perbedaan panjang string (tidak throw error)", () => {
      expect(adminPasswordMatches("pendek", "password-yang-sangat-panjang")).toBe(false);
      expect(adminPasswordMatches("", "rahasia123")).toBe(false);
    });
  });
});