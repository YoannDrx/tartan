import { w } from "@tartan/i18n/web";
import { PublicPage } from "@/features/shell/public-page";
import { getActor } from "@/lib/session";
import { OpenBetaForm } from "./open-form";

const t = w.admin.testers;
export const metadata = { title: t.install, robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function InstallPage() {
  return (
    <PublicPage title={t.install}>
      <OpenBetaForm signedIn={Boolean(await getActor())} />
    </PublicPage>
  );
}
