import base from './playwright.config'

// Local Firebase emulators with the demo data: npm run test:e2e:emulators
process.env.E2E_EMULATORS = '1'
process.env.E2E_EMAIL = 'admin@flamingo.test'
process.env.E2E_PASSWORD = 'flamingo123'

// Not 5173, so that a development server already open is never used by mistake.
const url = 'http://localhost:5199'

export default {
  ...base,
  // The browsers share the same demo data and a cold start is slow.
  workers: 1,
  timeout: 60_000,
  use: { ...base.use, baseURL: url },
  webServer: { command: 'npx vite --mode emulators --port 5199 --strictPort', url, reuseExistingServer: false, timeout: 120_000 },
}
