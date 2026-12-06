import { test, expect } from '@playwright/test'

test('application loads and navigates', async ({ page }) => {
  await page.goto('/UGN-Radio/')
  await expect(page).toHaveTitle(/UGN Radio/)
  await expect(page.locator('body')).toContainText('UGN')
  await page.getByRole('button', { name: 'Radio Garage' }).click()
  await expect(page.getByRole('heading', { name: 'Radio Garage' })).toBeVisible()
  await page.getByRole('button', { name: 'Radio Room' }).click()
  await expect(page.getByRole('heading', { name: 'Cosmic X1' })).toBeVisible()
})

test('station directory loads search controls', async ({ page }) => {
  await page.goto('/UGN-Radio/')
  await page.getByRole('button', { name: 'Station Directory' }).click()
  await expect(page.getByPlaceholder('Search stations')).toBeVisible()
  await expect(page.getByPlaceholder('Country code')).toBeVisible()
})
