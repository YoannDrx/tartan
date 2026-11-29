"use server";

import { organizationUpdateInput, spaceDeletionInput } from "@tartan/contracts";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { athleteConsentInput, avatarPresetInput, groupInput, profileInput, uuid } from "@tartan/contracts";
import { z } from "zod";
import { authAction } from "@/lib/safe-action";
import { invalid } from "@/lib/errors";
import { m } from "@tartan/i18n";
import { w } from "@tartan/i18n/web";
import { spaceAction } from "@/features/shell/space-action";
import { SPACE_COOKIE } from "@/features/shell/space";
import { deleteAccount } from "@/server/account.service";
import { resendParentalConsent, setAthleteConsent } from "@/server/consent.service";
import { EMAIL_KINDS, setEmailPreference } from "@/server/email-preferences.service";
import { revokeIcalLink } from "@/server/ical.service";
import { saveAvatar, setAvatarPreset, updateProfile } from "@/server/me.service";
import { deleteGroup, saveGroup, saveOrganizationLogo, updateOrganization } from "@/server/org.service";
import { leaveOrganization, removeAthlete, removeCoach, updateMember } from "@/server/members.service";
import { deleteSpace } from "@/server/space-deletion.service";

export const setEmailPreferenceAction = authAction
  .inputSchema(z.object({ kind: z.enum(EMAIL_KINDS), on: z.boolean() }))
  .action(async ({ parsedInput, ctx }) => {
    await setEmailPreference(ctx.actor.userId, parsedInput.kind, parsedInput.on);
    revalidatePath("/reglages", "layout");
  });

export const revokeIcalLinkAction = spaceAction.action(async ({ ctx }) => {
  await revokeIcalLink(ctx.userId, ctx.organizationId);
  revalidatePath("/reglages", "layout");
});

export const updateProfileAction = authAction.inputSchema(profileInput).action(async ({ parsedInput, ctx }) => {
  await updateProfile(ctx.actor.userId, parsedInput);
  revalidatePath("/reglages", "layout");
});

export const uploadAvatarAction = authAction
  .inputSchema(z.object({ file: z.instanceof(File) }))
  .action(async ({ parsedInput, ctx }) => {
    await saveAvatar(ctx.actor.userId, parsedInput.file);
    // L'avatar est dans l'en-tête de chaque écran.
    revalidatePath("/", "layout");
  });

export const setAvatarPresetAction = authAction.inputSchema(avatarPresetInput).action(async ({ parsedInput, ctx }) => {
  await setAvatarPreset(ctx.actor.userId, parsedInput.preset);
  revalidatePath("/", "layout");
});

export const uploadLogoAction = spaceAction
  .inputSchema(z.object({ file: z.instanceof(File) }))
  .action(async ({ parsedInput, ctx }) => {
    await saveOrganizationLogo(ctx.userId, ctx.organizationId, parsedInput.file);
    revalidatePath("/", "layout");
  });

export const setConsentAction = authAction
  .inputSchema(athleteConsentInput.extend({ organizationId: uuid }))
  .action(async ({ parsedInput, ctx }) => {
    await setAthleteConsent(ctx.actor.userId, parsedInput.organizationId, parsedInput.kind, parsedInput.granted);
    revalidatePath("/", "layout");
  });

export const resendParentalAction = spaceAction.action(async ({ ctx }) => {
  await resendParentalConsent(ctx.userId, ctx.organizationId);
});

export const saveGroupAction = spaceAction.inputSchema(groupInput).action(async ({ parsedInput, ctx }) => {
  const saved = await saveGroup(ctx.userId, ctx.organizationId, parsedInput);
  revalidatePath("/reglages", "layout");
  return { id: saved.id };
});

export const updateOrganizationAction = spaceAction
  .inputSchema(organizationUpdateInput)
  .action(async ({ parsedInput, ctx }) => {
    await updateOrganization(ctx.userId, ctx.organizationId, parsedInput);
    revalidatePath("/", "layout");
  });

export const deleteGroupAction = spaceAction
  .inputSchema(z.object({ id: uuid }))
  .action(async ({ parsedInput, ctx }) => {
    await deleteGroup(ctx.userId, ctx.organizationId, parsedInput.id);
    revalidatePath("/reglages", "layout");
  });

export const deleteAccountAction = authAction
  .inputSchema(z.object({ confirmation: z.string() }))
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.confirmation !== m.settings.deleteConfirmWord)
      throw invalid(w.settings.confidentialite.deleteInvalid);
    await deleteAccount(ctx.actor.userId);
    const jar = await cookies();
    jar.delete(SPACE_COOKIE);
  });

export const updateMemberAction = spaceAction
  .inputSchema(z.object({ memberId: uuid, role: z.enum(["coach", "assistant"]), groupIds: z.array(uuid) }))
  .action(async ({ parsedInput, ctx }) => {
    await updateMember(ctx.userId, ctx.organizationId, parsedInput);
    revalidatePath("/reglages", "layout");
  });

export const removeCoachAction = spaceAction
  .inputSchema(z.object({ memberId: uuid }))
  .action(async ({ parsedInput, ctx }) => {
    await removeCoach(ctx.userId, ctx.organizationId, parsedInput.memberId);
    revalidatePath("/reglages", "layout");
  });

export const removeAthleteAction = spaceAction
  .inputSchema(z.object({ id: uuid }))
  .action(async ({ parsedInput, ctx }) => {
    await removeAthlete(ctx.userId, ctx.organizationId, parsedInput.id);
    revalidatePath("/athletes");
  });

// Le propriétaire supprime l'espace ouvert ; son compte et ses autres espaces restent.
export const deleteSpaceAction = spaceAction.inputSchema(spaceDeletionInput).action(async ({ parsedInput, ctx }) => {
  await deleteSpace(ctx.userId, ctx.organizationId, parsedInput.confirmName);
  (await cookies()).delete(SPACE_COOKIE);
  revalidatePath("/", "layout");
});

export const leaveOrganizationAction = spaceAction.action(async ({ ctx }) => {
  await leaveOrganization(ctx.userId, ctx.organizationId);
  (await cookies()).delete(SPACE_COOKIE);
});
