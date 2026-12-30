import { w } from "@tartan/i18n/web";
import { headers } from "next/headers";
import { Button } from "@/components/ui/button";
import { PublicPage } from "@/features/shell/public-page";
import { env } from "@/lib/env";
import { betaAccess } from "@/server/beta-testers.service";
import { openTestFlight } from "../session";
import { installationToken } from "../token";

const t = w.admin.testers;
export const metadata = { title: t.install, robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function BetaAccessPage({ params }: { params: Promise<{ etat: string }> }) {
  const ua = (await headers()).get("user-agent") ?? "";
  const { etat } = await params;
  const access = etat === "acces" ? await betaAccess(await installationToken()) : null;
  const androidFirst = /Android/i.test(ua);
  const action = "w-full whitespace-normal py-2 text-center";
  const section = "flex flex-col gap-3";
  const ios = access?.ios && (
    <section key="ios" className={section}>
      <h2 className="t-h2">{t.ios}</h2>
      <p>{t.iosHelp}</p>
      <form action={openTestFlight}>
        <Button
          type="submit"
          variant={androidFirst && (access.android || access.play) ? "secondary" : "primary"}
          className={action}
        >
          {t.testflight}
        </Button>
      </form>
      <p>{t.appleInvite}</p>
    </section>
  );
  const android = access && (access.android || access.play) && (
    <section key="android" className={section}>
      <h2 className="t-h2">{t.android}</h2>
      {access.play && (
        <Button asChild className={action} variant={!androidFirst && access.ios ? "secondary" : "primary"}>
          <a href={env().BETA_PLAY_URL}>{t.play}</a>
        </Button>
      )}
      {access.android && access.apk && (
        <>
          <p className="text-soft">{t.build(access.apk.version, access.apk.build)}</p>
          <Button
            asChild
            className={action}
            variant={access.play || (!androidFirst && access.ios) ? "secondary" : "primary"}
          >
            <a href="/installation/apk" download>
              {t.apk(access.apk.version)}
            </a>
          </Button>
          <p>{t.androidHelp}</p>
        </>
      )}
    </section>
  );
  const waiting = !access || (!ios && !android);
  return (
    <PublicPage title={t.install}>
      <div className="on-card flex flex-col gap-5 rounded-card bg-card p-5">
        {waiting ? (
          <>
            <p role="status">{access ? t.waiting : etat === "compte" ? t.unavailableAccount : t.unavailable}</p>
            <Button asChild variant="secondary" className={action}>
              <a href={access ? "/installation/acces" : "/installation"}>{t.refresh}</a>
            </Button>
          </>
        ) : (
          <>
            {androidFirst ? [android, ios] : [ios, android]}
            {access.iosRequested && !ios && <p className="text-soft">{t.iosPending}</p>}
            {access.androidRequested && !android && <p className="text-soft">{t.androidPending}</p>}
          </>
        )}
      </div>
    </PublicPage>
  );
}
