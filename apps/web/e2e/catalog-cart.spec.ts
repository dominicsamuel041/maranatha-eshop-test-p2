import { expect, test } from '@playwright/test';

test.describe('Katalog & Cart', () => {
	test('home dan halaman produk menampilkan kartu produk (SSR)', async ({ page }) => {
		await page.goto('/');

		await expect(page.getByRole('heading', { name: 'Produk Terbaru' })).toBeVisible();
		const homeCards = page.locator('main a[href^="/products/"]');
		await expect(homeCards).toHaveCount(4);
		await expect(homeCards.first()).toContainText('Rp');

		await page.getByRole('link', { name: 'Lihat Produk' }).click();
		await expect(page).toHaveURL('/products');
		await expect(page.getByRole('heading', { name: 'Semua Produk' })).toBeVisible();

		const productCards = page.locator('main a[href^="/products/"]');
		expect(await productCards.count()).toBeGreaterThanOrEqual(8);
		await expect(productCards.first()).toContainText('Rp');
	});

	test('tambah ke cart menambah badge dan qty tersimpan setelah reload', async ({ page }) => {
		await page.goto('/products');
		await page.locator('main a[href^="/products/"]').first().click();
		await expect(page).toHaveURL(/\/products\/\d+$/);

		await expect(page.getByTestId('cart-badge')).toHaveCount(0);

		await page.getByLabel('Jumlah').fill('2');
		await page.getByRole('button', { name: 'Tambah ke Cart' }).click();
		await expect(page.getByTestId('cart-badge')).toHaveText('2');

		await page.getByRole('button', { name: 'Tambah ke Cart' }).click();
		await expect(page.getByTestId('cart-badge')).toHaveText('4');

		await page.reload();
		await expect(page.getByTestId('cart-badge')).toHaveText('4');

		await page.locator('header').getByRole('link', { name: /Cart/ }).click();
		await expect(page).toHaveURL('/cart');
		await expect(page.locator('main input[type="number"]')).toHaveValue('4');
	});
});
