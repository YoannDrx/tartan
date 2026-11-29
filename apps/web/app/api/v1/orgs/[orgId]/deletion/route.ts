import { spaceDeletionInput } from "@tartan/contracts";
import { authRoute } from "@/lib/zod-route";
import { deleteSpace, spaceDeletionPreview } from "@/server/space-deletion.service";
import { orgParams } from "../../../_params";

// Ce que la suppression de l'espace emporte, lu par le propriétaire avant de confirmer.
export const GET = authRoute
  .params(orgParams)
  .handler(async (_req, { ctx, params }) => spaceDeletionPreview(ctx.actor.userId, params.orgId));

// Le propriétaire supprime son espace ; son compte et ses autres espaces restent. Le nom de l'espace confirme.
export const POST = authRoute
  .params(orgParams)
  .body(spaceDeletionInput)
  .handler(async (_req, { ctx, params, body }) => {
    await deleteSpace(ctx.actor.userId, params.orgId, body.confirmName);
    return { ok: true as const };
  });
