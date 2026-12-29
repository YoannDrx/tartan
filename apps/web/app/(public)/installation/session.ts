"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/session";
import { accountBetaToken, betaAccess, recordBetaEvent } from "@/server/beta-testers.service";
import { installationToken } from "./token";

export async function openBeta(form: FormData) {
  const byAccount = !form.has("token");
  const token = byAccount ? await accountBetaToken(await getActor()) : form.get("token");
  const jar = await cookies();
  const valid = typeof token === "string" && (await recordBetaEvent(token, "openedAt"));
  jar.set("tartan_beta", valid ? (byAccount ? "account" : token) : "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/installation",
    maxAge: valid ? 86400 : 0,
  });
  redirect(valid ? "/installation/acces" : byAccount ? "/installation/compte" : "/installation/invalide");
}

export async function openTestFlight() {
  const token = await installationToken();
  if (!(await betaAccess(token))?.ios || !(await recordBetaEvent(token, "appleAt"))) redirect("/installation/invalide");
  redirect("https://apps.apple.com/fr/app/testflight/id899247664");
}
