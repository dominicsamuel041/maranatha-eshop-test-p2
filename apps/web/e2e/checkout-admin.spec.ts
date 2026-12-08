import { expect, test } from '@playwright/test';

test.describe('Checkout & Admin Approve', () => {
	test('checkout order berstatus pending lalu berubah paid setelah di-approve admin', async ({ page }) => {
		await page.goto('/products');
		await page.locator('main a[href^="/products/"]').first().click();
		await page.getByRole('button', { name: 'Tambah ke Cart' }).click();

		await page.locator('header').getByRole('link', { name: /Cart/ }).click();
		await expect(page).toHaveURL('/cart');
		await page.getByRole('link', { name: 'Lanjut ke Checkout' }).click();
		await expect(page).toHaveURL('/checkout');

		await page.getByLabel('Nama').fill('Budi E2E');
		await page.getByLabel('Email').fill('budi.e2e@example.com');
		await page.getByLabel('Telepon').fill('081234567890');
		await page.getByLabel('Alamat Pengiriman').fill('Jl. Surya Sumantri No. 65, Bandung');
		await page.getByRole('button', { name: 'Buat Pesanan' }).click();

		await expect(page).toHaveURL(/\/order\/ORD-[A-Z0-9]{8}$/);
		const orderUrl = page.url();
		const orderCode = orderUrl.split('/').pop()!;

		await expect(page.getByRole('heading', { name: `Pesanan ${orderCode}` })).toBeVisible();
		await expect(page.getByText('Menunggu Pembayaran')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Instruksi Pembayaran' })).toBeVisible();
		await expect(page.getByText(/Transfer.*ke:/)).toBeVisible();
		await expect(page.getByTestId('cart-badge')).toHaveCount(0);

		await page.goto('/admin');
		await page.getByLabel('Password Admin').fill(process.env.ADMIN_PASSWORD ?? 'admin123');
		await page.getByRole('button', { name: 'Masuk' }).click();

		const orderCard = page.locator('div.p-4', { hasText: orderCode });
		await expect(orderCard).toBeVisible();
		await orderCard.getByRole('button', { name: 'Approve' }).click();
		await expect(orderCard).toHaveCount(0);

		await page.goto(orderUrl);
		await expect(page.getByText('Sudah Dibayar')).toBeVisible();
		await expect(page.getByText(/Pembayaran diterima/)).toBeVisible();
	});
});
