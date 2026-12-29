import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { m } from "@tartan/i18n";
import { w } from "@tartan/i18n/web";
import { createCoachSpace, expectAccessible, expectNoHorizontalScroll, expectNoMotion, sqlQuery } from "./helpers";

const t = w.admin.testers;
const inspect = async (page: Page, name: string) => {
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);
    await expectNoMotion(page);
    if (process.env.E2E_SHOTS_DIR)
      await page.screenshot({ path: path.join(process.env.E2E_SHOTS_DIR, name + "-" + width + ".png") });
  }
};

test("le lien commun retrouve seulement l’invitation du compte connecté et respecte le retrait", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "trois largeurs explicites");
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/installation");
  await expect(page.getByRole("link", { name: t.groupSignIn })).toHaveAttribute(
    "href",
    "/connexion?next=%2Finstallation",
  );
  await inspect(page, "installation");
  await page.getByRole("link", { name: t.groupSignIn }).click();
  await expect(page.getByRole("link", { name: m.auth.createLink })).toHaveAttribute("href", /next=%2Finstallation/);
  await inspect(page, "connexion");
  const email = "installation-desktop@e2e.tartan.test";
  await createCoachSpace(page, "Accès", email);
  await page.goto("/installation");
  await page.getByRole("button", { name: t.groupCheck }).click();
  await expect(page.getByText(t.unavailableAccount)).toBeVisible();
  await page.goto("/admin/testeurs");
  await page.getByLabel(t.email).fill(email);
  await page.getByLabel(t.platform).selectOption("both");
  await page.getByRole("button", { name: t.invite, exact: true }).click();
  const tester = page.getByRole("listitem").filter({ hasText: email });
  await expect(tester).toContainText(t.pending);
  await inspect(page, "console");
  // L'accord du prestataire est simulé en base, aucun envoi à Apple.
  await sqlQuery("update beta_testers set ios_authorized=true where email=$1", [email]);
  await page.goto("/installation");
  await page.getByRole("button", { name: t.groupCheck }).click();
  await expect(page).toHaveURL(/\/installation\/acces$/);
  await expect(page.getByRole("button", { name: t.testflight })).toBeVisible();
  await inspect(page, "acces");
  const other = await browser.newContext();
  try {
    const visitor = await other.newPage();
    await visitor.goto("/installation/acces");
    await expect(visitor.getByText(t.unavailable)).toBeVisible();
    expect((await visitor.request.get("/installation/apk")).status()).toBe(403);
  } finally {
    await other.close();
  }
  await page.goto("/admin/testeurs");
  await tester.locator("summary").click();
  await tester.getByRole("button", { name: t.revoke, exact: true }).click();
  await expect(tester).toContainText(t.revoked);
  await page.goto("/installation/acces");
  await expect(page.getByText(t.unavailable)).toBeVisible();
  await expect(page.getByRole("button", { name: t.testflight })).toHaveCount(0);
  await inspect(page, "retrait");
});
