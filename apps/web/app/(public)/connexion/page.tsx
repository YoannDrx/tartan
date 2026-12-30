import { safeReturnPath } from "@/lib/return-path";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PLANS } from "@tartan/domain";
import { m } from "@tartan/i18n";
import { w } from "@tartan/i18n/web";
import { PublicPage } from "@/features/shell/public-page";
import { SignInScene } from "@/features/shell/start-scene";
import { enabledSocialProviders } from "@/lib/auth";
import { env } from "@/lib/env";
import { platformSettings } from "@/server/platform-settings.service";
import { getActor } from "@/lib/session";
import { SignInForm } from "@/features/auth/sign-in-form";

export const metadata: Metadata = { title: m.auth.signInTitle };

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; creer?: string; lien?: string }>;
}) {
  const { next, creer, lien } = await searchParams;
  const callbackURL = safeReturnPath(next);
  if (await getActor()) redirect(callbackURL);
  const settings = await platformSettings();
  // Un compte se crée pour coacher ou pour s'entraîner seul : l'aiguillage vient après la confirmation de l'adresse.
  const coachOpen = settings.signupMode === "public";
  const signupOpen = coachOpen || settings.athleteSignupMode === "public";
  // On arrive ici depuis « Créer mon espace » : même formulaire, mais la page dit ce qu'on est venu faire.
  const creating = signupOpen && creer !== undefined;
  const otherHref = `/connexion${creating ? "" : "?creer=1"}${next ? `${creating ? "?" : "&"}next=${encodeURIComponent(next)}` : ""}`;
  return (
    <PublicPage
      title={creating ? m.auth.createTitle : m.auth.signInTitle}
      lead={
        creating
          ? coachOpen && settings.athleteSignupMode === "public"
            ? w.auth.create.leadBoth
            : coachOpen
              ? w.auth.create.lead(PLANS.discovery.limits.maxAthletes ?? 0)
              : w.auth.create.leadSolo
          : m.auth.signInLead
      }
      scene={<SignInScene />}
    >
      <div className="on-card flex flex-col gap-4 rounded-card bg-card p-5">
        {lien === "expire" ? <p role="alert">{w.auth.linkExpired}</p> : null}
        <SignInForm
          // Passer de la connexion à la création repart d'un formulaire neuf, dans le bon mode.
          key={creating ? "create" : "signin"}
          callbackURL={callbackURL}
          providers={enabledSocialProviders}
          intent={creating ? "create" : "signin"}
        />
      </div>
      {signupOpen ? (
        <p className="mt-4 font-medium">
          {creating ? m.auth.signInPrompt : m.auth.createPrompt}{" "}
          <Link href={otherHref} className="inline-flex min-h-11 items-center font-semibold underline">
            {creating ? m.auth.signInTitle : m.auth.createLink}
          </Link>
        </p>
      ) : null}
    </PublicPage>
  );
}
