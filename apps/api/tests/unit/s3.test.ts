import { describe, expect, test, mock } from "bun:test";
import type { Env } from "../../src/env";

let capturedKey = "";

mock.module("@aws-sdk/s3-presigned-post", () => ({
  createPresignedPost: async (_client: unknown, params: { Key: string }) => {
    capturedKey = params.Key;
    return {
      url: "https://s3.mock.local/bucket",
      fields: { key: params.Key },
    };
  },
}));

const { createS3Presigner } = await import("../../src/lib/s3");

const mockEnv: Env = {
  adminPassword: "pass",
  adminSessionSecret: "secret",
  shippingFlatFee: 10000,
  bankName: "BCA",
  bankAccountNumber: "123456",
  bankAccountHolder: "Admin",
  s3Bucket: "eshop-bucket",
  s3Region: "ap-southeast-1",
  s3PublicBaseUrl: "https://cdn.example.com",
  awsAccessKeyId: "AKIA_TEST",
  awsSecretAccessKey: "SECRET_TEST",
};

describe("createS3Presigner", () => {
  test("menolak content-type selain gambar dengan INVALID_CONTENT_TYPE", async () => {
    const presigner = createS3Presigner(mockEnv);

    await expect(
      presigner.createPresignedUpload({
        filename: "dokumen.pdf",
        contentType: "application/pdf",
      })
    ).rejects.toThrow("INVALID_CONTENT_TYPE");

    await expect(
      presigner.createPresignedUpload({
        filename: "script.js",
        contentType: "application/javascript",
      })
    ).rejects.toThrow("INVALID_CONTENT_TYPE");
  });

  test("menghasilkan key berbentuk products/<uuid>-<nama> untuk gambar valid", async () => {
    const presigner = createS3Presigner(mockEnv);
    const result = await presigner.createPresignedUpload({
      filename: "sepatu-lari.webp",
      contentType: "image/webp",
    });

    const keyPattern =
      /^products\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-sepatu-lari\.webp$/i;

    expect(capturedKey).toMatch(keyPattern);
    expect(result.fields.key).toMatch(keyPattern);
    expect(result.publicUrl).toBe(`https://cdn.example.com/${capturedKey}`);
    expect(result.uploadUrl).toBe("https://s3.mock.local/bucket");
  });
});