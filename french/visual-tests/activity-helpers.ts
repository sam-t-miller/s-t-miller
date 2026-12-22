import { expect, type Page } from '@playwright/test';

export async function expectTodaySourceSummary(page: Page, summary: string) {
  const activity = page.getByRole('dialog', { name: 'Activity' });
  await activity.locator('.day[aria-current="date"]').click();
  const dayDetails = page.getByRole('dialog', { name: 'Today' });
  await expect(dayDetails.getByText(summary, { exact: true })).toBeVisible();
  await dayDetails.getByRole('button', { name: 'Close day details' }).click();
}
