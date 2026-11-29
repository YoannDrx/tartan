import { expect, test } from "@playwright/test";
import { m } from "@tartan/i18n";
import { chooseSpace, createCoachSpace, expectAccessible } from "./helpers";
import { groupLink } from "./journeys";

// Demande du fondateur (29 novembre) : inscrit d'abord comme coach, puis entré dans le groupe d'un autre coach, on
// supprime l'espace coach qu'on a créé et on reste athlète dans le groupe de l'autre.
test("supprimer son espace coach garde sa place dans le groupe d'un autre coach", async ({ page, browser }, info) => {
  const suffix = info.project.name === "desktop" ? "Bureau" : "Mobile";
  const otherContext = await browser.newContext({ locale: "fr-FR", timezoneId: "Europe/Paris" });
  const other = await otherContext.newPage();
  await createCoachSpace(other, `Hote${suffix}`);
  const link = await groupLink(other);

  await createCoachSpace(page, `Depart${suffix}`);
  await page.goto(new URL(link).pathname);
  await page.getByRole("checkbox", { name: /conditions d'utilisation/ }).check();
  await page.getByRole("button", { name: m.invite.accept }).click();
  const confirmAge = page.getByRole("button", { name: m.age.saveConfirmed, exact: true });
  if (await confirmAge.isVisible({ timeout: 3_000 }).catch(() => false)) await confirmAge.click();
  await page.waitForURL(/\/(aujourdhui|accueil|suivi)/);

  const own = `Coaching Depart${suffix}`;
  const host = `Coaching Hote${suffix}`;
  await chooseSpace(page, own);
  await expect(page.getByRole("heading", { name: "Suivi du groupe" })).toBeVisible();

  // Réglages, Espace : la suppression est à part, en bas, et dit ce qui part.
  await page.goto("/reglages/espace", { waitUntil: "networkidle" });
  const section = page.locator("#suppression");
  await expect(section.getByRole("heading", { name: m.spaceDeletion.title })).toBeVisible();
  await section.getByRole("button", { name: m.spaceDeletion.open }).click();
  const dialog = page.getByRole("dialog", { name: m.spaceDeletion.confirmTitle(own) });
  await expect(dialog).toBeVisible();
  await expectAccessible(page);
  const confirm = dialog.getByRole("button", { name: m.spaceDeletion.confirm });
  // Le nom exact, recopié, débloque la suppression.
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(m.spaceDeletion.nameLabel).fill("Coaching");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(m.spaceDeletion.nameLabel).fill(own);
  await confirm.click();

  // L'accueil ouvre l'espace qui reste : athlète chez l'autre coach.
  await expect(page.getByRole("heading", { name: /^Salut/ })).toBeVisible();
  await expect(page.getByTestId("space-name")).toHaveText(host);
  const me = (await (await page.request.get("/api/v1/me")).json()) as {
    spaces: { organizationName: string; role: string }[];
  };
  expect(me.spaces.map((space) => [space.organizationName, space.role])).toEqual([[host, "athlete"]]);

  // L'autre coach ne perd rien et voit toujours son athlète.
  await other.goto("/athletes", { waitUntil: "networkidle" });
  await expect(other.getByText(/Depart/).first()).toBeVisible();
  await otherContext.close();
});
