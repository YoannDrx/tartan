import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getActor, getActorFrom } from "@/lib/session";
import { accountBetaToken } from "@/server/beta-testers.service";

// Un accès ouvert par le compte ne doit jamais survivre à la déconnexion.
// Les liens personnels historiques gardent leur fonctionnement sans compte.
export async function installationToken(request?: NextRequest) {
  const value = (request?.cookies ?? (await cookies())).get("tartan_beta")?.value ?? "";
  if (value !== "account") return value;
  const actor = request ? await getActorFrom(request.headers) : await getActor();
  return (await accountBetaToken(actor)) ?? "";
}
