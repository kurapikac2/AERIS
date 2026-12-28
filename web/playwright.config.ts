import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  reporter: 'list',
  use: { actionTimeout: 6000, channel: 'chromium', trace: 'off', video: 'off' },
})
