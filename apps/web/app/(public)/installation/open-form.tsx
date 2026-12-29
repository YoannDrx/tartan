"use client";
import Link from "next/link";
import { m } from "@tartan/i18n";
import { signInPath } from "@/lib/return-path";
import { useSyncExternalStore } from "react";
import { w } from "@tartan/i18n/web";
import { Button } from "@/components/ui/button";
import { openBeta } from "./session";
const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
export function OpenBetaForm({ signedIn }: { signedIn: boolean }) {
  const t = w.admin.testers;
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
  const canOpen = token || signedIn;
  return (
    <form action={openBeta} className="on-card flex flex-col gap-4 rounded-card bg-card p-5">
      {token === null ? (
        <p role="status">{m.common.loading}</p>
      ) : canOpen ? (
        <>
          {!token && <p>{t.groupAccount}</p>}
          <p className="text-soft">{t.tracking}</p>
          {token && <input type="hidden" name="token" value={token} />}
          <Button type="submit" className="whitespace-normal py-2">
            {token ? t.readLink : t.groupCheck}
          </Button>
        </>
      ) : (
        <>
          <p>{t.groupLead}</p>
          <Button asChild className="whitespace-normal py-2 text-center">
            <Link href={signInPath("/installation")}>{t.groupSignIn}</Link>
          </Button>
        </>
      )}
      {token === "" && <p className="t-caption text-soft">{t.noAccount}</p>}
    </form>
  );
}
