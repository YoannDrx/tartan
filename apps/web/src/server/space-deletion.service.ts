import { m } from "@tartan/i18n";
import { AppError, forbidden, invalid } from "@/lib/errors";
import { log } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { audit, requireOrgMember } from "./access";
import { drainExternalDeletions, enqueueExternalDeletion } from "./external-deletion.service";

// Ce que la personne doit savoir avant de supprimer son espace : ce qui disparaît avec lui.
export const spaceDeletionPreview = async (userId: string, organizationId: string) => {
  const access = await requireOrgMember(userId, organizationId);
  if (access.role !== "owner") throw forbidden();
  const [organization, athletes, coaches, sessions, subscriptions] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true, isDemo: true } }),
    prisma.athlete.count({ where: { organizationId, userId: { not: userId } } }),
    prisma.organizationMember.count({
      where: { organizationId, role: { in: ["coach", "assistant"] }, status: "active", userId: { not: userId } },
    }),
    prisma.scheduledSession.count({ where: { organizationId } }),
    prisma.subscription.count({ where: { organizationId, provider: "stripe", status: { not: "canceled" } } }),
  ]);
  return {
    name: organization.name,
    isDemo: organization.isDemo,
    athletes,
    coaches,
    sessions,
    subscription: subscriptions > 0,
  };
};

// Le propriétaire supprime son espace, sans supprimer son compte : un coach qui a rejoint le groupe d'un autre coach
// garde sa place d'athlète là-bas. L'espace part avec ses données (séances, athlètes de l'espace, vidéos, vocaux) ;
// les fichiers et l'abonnement suivent par la file de suppression externe, comme pour un compte supprimé. Refusé tant
// qu'un autre coach y travaille : il faut d'abord le retirer de l'équipe. Le nom de l'espace confirme le geste.
export const deleteSpace = async (userId: string, organizationId: string, confirmName: string): Promise<void> => {
  const access = await requireOrgMember(userId, organizationId);
  if (access.role !== "owner") throw forbidden();

  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
      const org = await tx.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          name: true,
          ownerId: true,
          isDemo: true,
          stripeCustomerId: true,
          subscriptions: { where: { provider: "stripe", status: { not: "canceled" } }, select: { providerRef: true } },
        },
      });
      if (org.ownerId !== userId) throw forbidden();
      // La démonstration se retire depuis son bandeau, pas d'ici.
      if (org.isDemo) throw invalid(m.spaceDeletion.demo);
      if (confirmName.trim() !== org.name.trim()) throw invalid(m.spaceDeletion.nameMismatch);
      await tx.$queryRaw`SELECT user_id FROM organization_members WHERE organization_id = ${organizationId}::uuid FOR UPDATE`;
      const otherCoaches = await tx.organizationMember.count({
        where: { organizationId, role: { in: ["coach", "assistant"] }, status: "active", userId: { not: userId } },
      });
      if (otherCoaches > 0) throw new AppError(409, "space_has_coaches", m.spaceDeletion.otherCoaches);
      // Ne pas laisser un paiement en vol facturer un espace qui n'existe plus.
      const checkout = await tx.checkoutIntent.findUnique({ where: { organizationId } });
      if (checkout?.leaseUntil && checkout.leaseUntil > new Date()) {
        throw new AppError(409, "checkout_in_progress", m.billing.checkoutInProgress);
      }
      for (const { providerRef } of org.subscriptions) {
        if (providerRef) {
          await enqueueExternalDeletion(
            { provider: "stripe_subscription", ref: providerRef, reason: "space_deleted" },
            tx,
          );
        }
      }
      if (org.stripeCustomerId) {
        await enqueueExternalDeletion(
          { provider: "stripe_customer", ref: org.stripeCustomerId, reason: "space_deleted" },
          tx,
        );
      }
      // Personne ne doit rouvrir un espace disparu comme club d'accueil.
      await tx.profile.updateMany({
        where: { homeOrganizationId: organizationId },
        data: { homeOrganizationId: null },
      });
      // Les exercices sont protégés tant qu'un modèle les cite : les modèles partent d'abord.
      await tx.sessionTemplate.deleteMany({ where: { organizationId } });
      await tx.organization.delete({ where: { id: organizationId } });
      await audit({ actorId: userId, action: "space_deleted", entity: "organization", entityId: organizationId }, tx);
    },
    { timeout: 30000, maxWait: 10000 },
  );

  await drainExternalDeletions();
  log.info("space_deleted");
};
