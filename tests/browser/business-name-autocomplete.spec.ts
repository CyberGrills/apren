import { expect, test } from '@playwright/test';
import { installApiMocks } from './mocks.ts';

const kiniz = {
  id: 'geoapify-kiniz-1',
  source: 'GEOAPIFY',
  name: 'Kiniz Hotel',
  kind: 'STAY',
  categoryLabel: 'hotel',
  address: '20 Basumoh Gas Road',
  city: 'Uyo',
  state: 'Akwa Ibom',
  countryCode: 'ng',
  latitude: 5.03,
  longitude: 7.92,
  websiteUrl: null,
  phone: null,
  description: null,
  distanceMeters: null,
  sourceUrl: 'https://www.openstreetmap.org/',
  isSevenBusiness: false,
  isSevenBookable: false,
} as const;

test('business name autocomplete supports keyboard selection and no-results feedback', async ({ page }) => {
  await installApiMocks(page);
  await page.route('**/api/discovery/search*', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('q') ?? '';
    await route.fulfill({
      json: {
        data: {
          provider: 'geoapify',
          configured: true,
          places: query.toLowerCase() === 'no-match' ? [] : [kiniz],
        },
      },
    });
  });

  await page.goto('/explore');
  await page.getByRole('button', { name: 'Filters' }).click();
  const nameMode = page.locator('.explore-search-mode button').nth(1);
  await expect(page.locator('.explore-search-mode')).toBeVisible();
  await expect(nameMode).toHaveText('Search by name');
  await nameMode.click();
  const input = page.getByRole('combobox', { name: 'Place or business name' });
  await input.fill('Kiniz');

  const option = page.getByRole('option', { name: /Kiniz Hotel/ });
  await expect(option).toBeVisible();
  await expect(option).toHaveJSProperty('tagName', 'DIV');
  await input.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(input).toHaveValue('Kiniz Hotel');
  await expect(option).toBeHidden();
  await expect(page).toHaveURL(/\\/explore$/);

  await input.fill('no-match');
  await expect(page.locator('.explore-business-suggestions-status')).toContainText('No matching places found.');
});
