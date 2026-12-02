import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { envFromProcess } from "../../src/env";

const VALID_ENV: Record<string, string> = {
  ADMIN_PASSWORD: "admin123",
  ADMIN_SESSION_SECRET: "secret123",
  SHIPPING_FLAT_FEE: "15000",
  BANK_NAME: "Mandiri",
  BANK_ACCOUNT_NUMBER: "9876543210",
  BANK_ACCOUNT_HOLDER: "Toko Maranatha",
  S3_BUCKET: "my-bucket",
  S3_REGION: "ap-southeast-3",
  S3_ENDPOINT: "http://localhost:9000",
  S3_PUBLIC_BASE_URL: "http://localhost:9000/my-bucket",
  S3_ACCESS_KEY_ID: "minioadmin",
  S3_SECRET_ACCESS_KEY: "minioadmin",
};

describe("envFromProcess", () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    Object.assign(process.env, VALID_ENV);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  test("mengembalikan objek Env valid jika semua variabel lengkap", () => {
    const env = envFromProcess();
    expect(env).toEqual({
      adminPassword: "admin123",
      adminSessionSecret: "secret123",
      shippingFlatFee: 15000,
      bankName: "Mandiri",
      bankAccountNumber: "9876543210",
      bankAccountHolder: "Toko Maranatha",
      s3Bucket: "my-bucket",
      s3Region: "ap-southeast-3",
      s3Endpoint: "http://localhost:9000",
      s3PublicBaseUrl: "http://localhost:9000/my-bucket",
      awsAccessKeyId: "minioadmin",
      awsSecretAccessKey: "minioadmin",
    });
  });

  test("melempar error 'env <KEY> is required' jika ada variabel wajib yang hilang", () => {
    const requiredKeys = [
      "ADMIN_PASSWORD",
      "ADMIN_SESSION_SECRET",
      "BANK_NAME",
      "BANK_ACCOUNT_NUMBER",
      "BANK_ACCOUNT_HOLDER",
      "S3_BUCKET",
      "S3_PUBLIC_BASE_URL",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
    ];

    for (const key of requiredKeys) {
      Object.assign(process.env, VALID_ENV);
      delete process.env[key];
      expect(() => envFromProcess()).toThrow(`env ${key} is required`);
    }
  });
});