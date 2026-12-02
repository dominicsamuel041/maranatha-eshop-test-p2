import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { memberToken, memberIdFromCookie, MEMBER_COOKIE } from "../../src/lib/member-session";
import type { Env } from "../../src/env";

const mockEnv = {
  adminSessionSecret: "test-session-secret",
} as Env;

describe("member-session", () => {
  describe("memberToken", () => {
    test("konsisten untuk secret dan memberId yang sama", () => {
      expect(memberToken("secret-1", 42)).toBe(memberToken("secret-1", 42));
    });

    test("berbeda untuk memberId atau secret yang berbeda", () => {
      expect(memberToken("secret-1", 1)).not.toBe(memberToken("secret-1", 2));
      expect(memberToken("secret-1", 1)).not.toBe(memberToken("secret-2", 1));
    });
  });

  describe("memberIdFromCookie", () => {
    const createTestApp = () => {
      const app = new Hono();
      app.get("/check", (c) => {
        const id = memberIdFromCookie(c, mockEnv);
        return c.json({ id });
      });
      return app;
    };

    test("mengembalikan memberId yang benar jika cookie valid", async () => {
      const app = createTestApp();
      const validToken = memberToken(mockEnv.adminSessionSecret, 77);

      const res = await app.request("/check", {
        headers: { Cookie: `${MEMBER_COOKIE}=${validToken}` },
      });
      const body = await res.json();
      expect(body.id).toBe(77);
    });

    test("mengembalikan null jika cookie tidak ada atau tidak valid", async () => {
      const app = createTestApp();

      const resEmpty = await app.request("/check");
      expect((await resEmpty.json()).id).toBeNull();

      const resInvalid = await app.request("/check", {
        headers: { Cookie: `${MEMBER_COOKIE}=token-palsu-asal-asalan` },
      });
      expect((await resInvalid.json()).id).toBeNull();
    });
  });
});