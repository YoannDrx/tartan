import { defineConfig, devices } from "@playwright/test";
import { MAIL_DIR } from "./e2e/mail";

// Deux sessions sur le même poste ne partagent ni le port ni la base : `E2E_PORT` et `E2E_DATABASE_URL`.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://tartan@localhost:54329/tartan_e2e";
// Le stockage Blob simulé des parcours (`e2e/blob-server.mjs`) : photos de profil et logos.
const BLOB_PORT = Number(process.env.E2E_BLOB_PORT ?? 3104);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", locale: "fr-FR", timezoneId: "Europe/Paris" },
  // Les captures pour le site visent un serveur déjà lancé sur le jeu de données local.
  ...(process.env.CAPTURE_BASE_URL ? {} : { globalSetup: "./e2e/global-setup.ts" }),
  projects: [
    {
      name: "desktop",
      testIgnore: "**/terrain.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    { name: "mobile", testIgnore: "**/terrain.spec.ts", use: { ...devices["Pixel 7"] } },
    // Au bord de la piste, sur téléphone : le coach aussi, et le moteur de l'iPhone.
    { name: "terrain", testMatch: "**/terrain.spec.ts", use: { ...devices["Pixel 7"] } },
    { name: "terrain-webkit", testMatch: "**/terrain.spec.ts", use: { ...devices["iPhone 13"] } },
  ],
  webServer: process.env.CAPTURE_BASE_URL
    ? undefined
    : [
        {
          command: "node e2e/blob-server.mjs",
          url: `http://127.0.0.1:${BLOB_PORT}/health`,
          reuseExistingServer: false,
          env: { E2E_BLOB_PORT: String(BLOB_PORT) },
        },
        ...(process.env.E2E_VIDEO_ENABLED === "true"
          ? [{ command: "node e2e/mux-server.mjs", url: "http://127.0.0.1:3103/health", reuseExistingServer: false }]
          : []),
        {
          // E2E_PROD=1 : build de production, pour vérifier aussi la CSP et les en-têtes réels.
          command: process.env.E2E_PROD
            ? `corepack pnpm exec next build && corepack pnpm exec next start -p ${PORT}`
            : `corepack pnpm exec next dev --turbopack -p ${PORT}`,
          url: `http://localhost:${PORT}/connexion`,
          reuseExistingServer: !process.env.CI,
          timeout: 300_000,
          env: {
            // Comme en CI/Vercel : le rendu serveur ne partage pas le fuseau du navigateur.
            TZ: "UTC",
            TARTAN_E2E_BUILD: process.env.E2E_PROD ? "true" : "false",
            E2E_DISABLE_RATE_LIMIT: "true",
            E2E_DISABLE_ADMIN_STEP_UP: "true",
            COACH_SIGNUP_MODE: "public",
            ATHLETE_SIGNUP_MODE: "public",
            ADMIN_EMAILS:
              "support-desktop@e2e.tartan.test,support-mobile@e2e.tartan.test,console-desktop@e2e.tartan.test,installation-desktop@e2e.tartan.test,console-mobile@e2e.tartan.test,passkey-desktop@e2e.tartan.test,mascotte-desktop@e2e.tartan.test,mascotte-mobile@e2e.tartan.test,catalogue-desktop@e2e.tartan.test,catalogue-mobile@e2e.tartan.test",
            ADMIN_BOOTSTRAP_TOKEN: "jeton-e2e",
            DATABASE_URL,
            BETTER_AUTH_URL: `http://localhost:${PORT}`,
            NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
            BETTER_AUTH_SECRET: "secret-e2e-secret-e2e-secret-e2e-secret-e2e",
            CRON_SECRET: "e2e-cron",
            APPLE_TEAM_ID: "TESTTEAM00",
            ANDROID_SHA256_FINGERPRINTS: "AA:BB:CC",
            RESEND_API_KEY: "",
            // Sans prestataire, chaque e-mail est déposé dans ce dossier : le parcours suit le vrai lien.
            E2E_MAIL_DIR: MAIL_DIR,
            // La recette du catalogue vérifie le repli sans lecture signée, même si le poste a des clés Mux.
            MUX_SIGNING_KEY_ID: "",
            MUX_SIGNING_PRIVATE_KEY: "",
            // Les invitations de recette ne contactent ni le stockage privé ni Apple.
            BETA_INVITES_ENABLED: "false",
            BETA_APK_READ_WRITE_TOKEN: "",
            BETA_ASC_PRIVATE_KEY: "",
            MUX_TOKEN_ID: process.env.E2E_VIDEO_ENABLED === "true" ? "mux-local-test" : "",
            MUX_TOKEN_SECRET: process.env.E2E_VIDEO_ENABLED === "true" ? "mux-local-test" : "",
            MUX_BASE_URL: process.env.E2E_VIDEO_ENABLED === "true" ? "http://127.0.0.1:3103" : "",
            MUX_WEBHOOK_SECRET: process.env.E2E_VIDEO_ENABLED === "true" ? "mux-webhook-local-test" : "",
            // Les tests IA actifs simulent le prestataire, jamais les écritures finales.
            // Aucune clé du poste ne doit être utilisée par un parcours automatisé.
            AI_PLANNER_ENABLED: process.env.E2E_AI_PLANNER_ENABLED === "true" ? "true" : "false",
            // Le planificateur s'exerce contre le prestataire factice du serveur : aucune clé, aucun appel externe.
            AI_PLANNER_FAKE_PROVIDER: process.env.E2E_AI_PLANNER_ENABLED === "true" ? "true" : "false",
            OPENAI_API_KEY: "",
            OPEN_AI_API_KEY: "",
            // Le vrai SDK Blob, vers le stockage simulé : aucune image ne part chez Vercel.
            BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_tartane2e_jeton-de-test-e2e",
            VERCEL_BLOB_API_URL: `http://127.0.0.1:${BLOB_PORT}`,
            VIDEO_DEV_MP4_URL: `http://localhost:${PORT}/dev-clip.webm`,
          },
        },
      ],
});
