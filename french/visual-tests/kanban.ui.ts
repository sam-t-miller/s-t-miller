import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const boardHtml = readFileSync(new URL('../kanban/board.html', import.meta.url), 'utf8');
const boardUrl = 'https://kanban.example.test/kanban/';
const rolloutMessage = 'Agent controls need the current Kanban Worker. Try Refresh after it is deployed.';
type RegistryResponse = { status: number; json: object };

async function mockBoard(page: Page, registry: RegistryResponse) {
  await page.route(boardUrl, route => route.fulfill({ contentType: 'text/html', body: boardHtml }));
  await page.route(boardUrl + 'api/tickets', route => route.fulfill({
    json: [{
      id: 'ready-ticket',
      title: 'Existing task',
      description: 'A ticket remains usable during a Worker rollout.',
      status: 'ready',
      position: 0,
    }, {
      id: 'claimed-ticket',
      title: 'Claimed task',
      description: 'Claim controls are gated along with the token registry.',
      status: 'in_progress',
      position: 0,
      claimed_by: 'test-agent',
    }],
  }));
  await page.route(boardUrl + 'api/agent-tokens', route => route.fulfill(registry));
  await page.goto(boardUrl);
}

test('the board waits for token management when Pages reaches users before the Worker', async ({ page }) => {
  const registry: RegistryResponse = {
    status: 404,
    json: { error: 'not_found', message: 'API route not found.' },
  };
  await mockBoard(page, registry);
  const tokensButton = page.getByRole('button', { name: 'Agent tokens', exact: true });

  await expect(page.getByText(rolloutMessage, { exact: true })).toBeVisible();
  await expect(tokensButton).toBeHidden();
  await expect(page.getByRole('region', { name: 'Ready', exact: true })
    .getByRole('button', { name: 'Edit Existing task' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New task', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Edit Claimed task' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit task' });
  await expect(editor.getByRole('button', { name: 'Release to Ready' })).toBeHidden();
  await editor.getByRole('button', { name: 'Close', exact: true }).click();

  registry.status = 200;
  registry.json = [];
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(tokensButton).toBeVisible();
  await expect(page.getByText(rolloutMessage, { exact: true })).toBeHidden();
  await tokensButton.click();
  const dialog = page.getByRole('dialog', { name: 'Agent tokens' });
  await expect(dialog.getByRole('button', { name: 'Issue token' })).toBeEnabled();

  registry.status = 404;
  registry.json = { error: 'not_found', message: 'API route not found.' };
  await dialog.getByLabel('Agent ID').fill('test-agent');
  await dialog.getByRole('button', { name: 'Issue token' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(rolloutMessage);
  await expect(dialog.getByRole('button', { name: 'Issue token' })).toBeHidden();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(tokensButton).toBeHidden();
});

test('refresh hides the registry when the authenticated user loses administrator access', async ({ page }) => {
  const registry: RegistryResponse = { status: 200, json: [] };
  await mockBoard(page, registry);
  const tokensButton = page.getByRole('button', { name: 'Agent tokens', exact: true });
  await expect(tokensButton).toBeVisible();

  registry.status = 403;
  registry.json = { error: 'agent_admin_required', message: 'Administrator required.' };
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(tokensButton).toBeHidden();
  await expect(page.getByText(rolloutMessage, { exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Edit Existing task' })).toBeVisible();
});
