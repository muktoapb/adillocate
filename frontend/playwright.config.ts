import { defineConfig } from '@playwright/test'

// Runs against a started app that holds the demo data, so it changes that data. Never point it at the live demo.
export default defineConfig({
  testDir: './e2e',
  workers: 3,
  timeout: 45_000,
  // The journey approves a whole round, so everything that needs waiting requests runs before it.
  projects: [{ name: 'screens', testIgnore: /journey/ }, { name: 'journey', testMatch: /journey/, dependencies: ['screens'] }],
  forbidOnly: true,
  reporter: 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:8080', locale: 'en-GB', serviceWorkers: 'block' },
})
