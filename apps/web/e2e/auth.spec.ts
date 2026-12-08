import { expect, test } from '@playwright/test';

test.describe('Member Auth', () => {
	test('register member, logout, login kembali, lalu logout', async ({ page }) => {
		const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.dev`;
		const name = 'Member E2E';
		const password = 'rahasia123';

		await page.goto('/login');
		await page.getByRole('link', { name: 'Daftar' }).click();
		await expect(page).toHaveURL('/register');

		await page.getByLabel('Nama').fill(name);
		await page.getByLabel('Email').fill(email);
		await page.getByLabel(/Password/).fill(password);
		await page.getByRole('button', { name: 'Daftar' }).click();

		await expect(page).toHaveURL('/');
		await expect(page.locator('header')).toContainText(name);
		await expect(page.locator('header').getByRole('button', { name: 'Logout' })).toBeVisible();

		await page.locator('header').getByRole('button', { name: 'Logout' }).click();
		await expect(page.locator('header').getByRole('link', { name: 'Login' })).toBeVisible();
		await expect(page.locator('header')).not.toContainText(name);

		await page.locator('header').getByRole('link', { name: 'Login' }).click();
		await expect(page).toHaveURL('/login');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Login' }).click();

		await expect(page).toHaveURL('/');
		await expect(page.locator('header')).toContainText(name);
		await expect(page.locator('header').getByRole('button', { name: 'Logout' })).toBeVisible();

		await page.locator('header').getByRole('button', { name: 'Logout' }).click();
		await expect(page.locator('header').getByRole('link', { name: 'Login' })).toBeVisible();
	});
});
