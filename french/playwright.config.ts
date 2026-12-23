import { defineConfig } from '@playwright/test';

const port = process.env.PLAYWRIGHT_PORT ?? '4173';
const quizPort = process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174';
const blogsPort = process.env.PLAYWRIGHT_BLOGS_PORT ?? '4175';

export default defineConfig({
  testDir: './visual-tests',
  testMatch: ['**/*.visual.ts', '**/*.ui.ts'],
  outputDir: './test-results/visual',
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}/french/`,
    headless: true,
    viewport: { width: 390, height: 844 },
    screenshot: process.env.CI ? 'only-on-failure' : 'off',
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH
          ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
          : {},
      },
    },
    {
      name: 'webkit',
      testMatch: ['**/quiz-activity.ui.ts', '**/daily-quiz.ui.ts', '**/quiz-sync.ui.ts', '**/launcher-refresh.ui.ts'],
      use: { browserName: 'webkit' },
    },
  ],
  webServer: [{
    command: `pnpm preview --host 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}/french/`,
    reuseExistingServer: !process.env.CI,
  }, {
    command: `pnpm preview:quiz --host 127.0.0.1 --port ${quizPort}`,
    url: `http://127.0.0.1:${quizPort}/quiz/`,
    reuseExistingServer: !process.env.CI,
  }, {
    command: `pnpm preview:blogs --host 127.0.0.1 --port ${blogsPort}`,
    url: `http://127.0.0.1:${blogsPort}/kanban/blogs/`,
    reuseExistingServer: !process.env.CI,
  }],
});
