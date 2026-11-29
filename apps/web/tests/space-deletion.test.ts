import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET, POST } from "../app/api/v1/orgs/[orgId]/deletion/route";
import { prisma } from "@/lib/prisma";
import { deleteSpace, spaceDeletionPreview } from "@/server/space-deletion.service";
import { listSpaces } from "@/server/me.service";
import { addAthlete, addStaff, makeOrg } from "./helpers";
import { sessionCookie } from "./personas";

// Le compte double : coach dans son propre espace, athlète dans le groupe d'un autre coach.
const doubleAccount = async () => {
  const own = await makeOrg("Double");
  const other = await makeOrg("Voisin");
  await prisma.organizationMember.create({
    data: { organizationId: other.organizationId, userId: own.owner.userId, role: "athlete", status: "active" },
  });
  const athlete = await prisma.athlete.create({
    data: { organizationId: other.organizationId, userId: own.owner.userId, firstName: "Double", lastName: "Test" },
  });
  return { own, other, athleteId: athlete.id };
};

describe("suppression d'un espace", () => {
  it("retire l'espace du coach et garde sa place d'athlète chez l'autre coach", async () => {
    const { own, other, athleteId } = await doubleAccount();
    const pupil = await addAthlete(own.organizationId, own.groupId, "Léa");
    await prisma.profile.update({
      where: { id: own.owner.userId },
      data: { homeOrganizationId: own.organizationId },
    });

    expect(await spaceDeletionPreview(own.owner.userId, own.organizationId)).toMatchObject({
      name: "Coaching Double",
      athletes: 1,
      coaches: 0,
      subscription: false,
    });
    await deleteSpace(own.owner.userId, own.organizationId, " Coaching Double ");

    expect(await prisma.organization.count({ where: { id: own.organizationId } })).toBe(0);
    // Le compte reste, avec sa place dans l'autre espace.
    expect(await prisma.user.count({ where: { id: own.owner.userId } })).toBe(1);
    expect(await prisma.athlete.count({ where: { id: athleteId } })).toBe(1);
    const spaces = await listSpaces(own.owner.userId);
    expect(spaces.map((space) => space.organizationId)).toEqual([other.organizationId]);
    // Le club d'accueil ne désigne plus l'espace disparu.
    const profile = await prisma.profile.findUniqueOrThrow({ where: { id: own.owner.userId } });
    expect(profile.homeOrganizationId).toBeNull();
    // Les athlètes de l'espace gardent leur compte, sans plus y avoir accès.
    expect(await prisma.user.count({ where: { id: pupil.userId } })).toBe(1);
    expect(await prisma.organizationMember.count({ where: { userId: pupil.userId } })).toBe(0);
    // L'espace de l'autre coach n'est pas touché.
    expect(await prisma.organization.count({ where: { id: other.organizationId } })).toBe(1);
  });

  it("exige le nom exact de l'espace", async () => {
    const { own } = await doubleAccount();
    await expect(deleteSpace(own.owner.userId, own.organizationId, "Coaching")).rejects.toMatchObject({
      status: 400,
    });
    expect(await prisma.organization.count({ where: { id: own.organizationId } })).toBe(1);
  });

  it("n'appartient qu'au propriétaire", async () => {
    const { own, other } = await doubleAccount();
    const coach = await addStaff(own.organizationId, "Adjoint", "coach");
    const pupil = await addAthlete(own.organizationId, own.groupId, "Léa");
    // L'athlète du compte double ne supprime pas l'espace de l'autre coach.
    await expect(deleteSpace(own.owner.userId, other.organizationId, "Coaching Voisin")).rejects.toMatchObject({
      status: 403,
    });
    await expect(deleteSpace(pupil.userId, own.organizationId, "Coaching Double")).rejects.toMatchObject({
      status: 403,
    });
    await expect(deleteSpace(coach.userId, own.organizationId, "Coaching Double")).rejects.toMatchObject({
      status: 403,
    });
    await expect(spaceDeletionPreview(coach.userId, own.organizationId)).rejects.toMatchObject({ status: 403 });
    expect(await prisma.organization.count({ where: { id: { in: [own.organizationId, other.organizationId] } } })).toBe(
      2,
    );
  });

  it("attend qu'aucun autre coach n'y travaille", async () => {
    const { own } = await doubleAccount();
    await addStaff(own.organizationId, "Adjoint", "assistant");
    expect((await spaceDeletionPreview(own.owner.userId, own.organizationId)).coaches).toBe(1);
    await expect(deleteSpace(own.owner.userId, own.organizationId, "Coaching Double")).rejects.toMatchObject({
      status: 409,
    });
    expect(await prisma.organization.count({ where: { id: own.organizationId } })).toBe(1);
  });

  it("résilie l'abonnement payé et efface le client de paiement", async () => {
    const { own } = await doubleAccount();
    const ref = `sub_${own.organizationId.slice(0, 8)}`;
    const customer = `cus_${own.organizationId.slice(0, 8)}`;
    await prisma.organization.update({ where: { id: own.organizationId }, data: { stripeCustomerId: customer } });
    await prisma.subscription.create({
      data: {
        organizationId: own.organizationId,
        planKey: "pro",
        status: "active",
        provider: "stripe",
        providerRef: ref,
      },
    });
    expect((await spaceDeletionPreview(own.owner.userId, own.organizationId)).subscription).toBe(true);

    await deleteSpace(own.owner.userId, own.organizationId, "Coaching Double");

    const queued = await prisma.externalDeletion.findMany({
      where: { externalRef: { in: [ref, customer] } },
      select: { provider: true, reason: true },
      orderBy: { provider: "asc" },
    });
    expect(queued).toEqual([
      { provider: "stripe_customer", reason: "space_deleted" },
      { provider: "stripe_subscription", reason: "space_deleted" },
    ]);
  });

  it("se fait aussi par l'API de l'app native, avec une vraie session", async () => {
    const { own, other } = await doubleAccount();
    const cookie = await sessionCookie(own.owner.email);
    const url = `http://localhost:3000/api/v1/orgs/${own.organizationId}/deletion`;
    const params = { params: Promise.resolve({ orgId: own.organizationId }) };
    const preview = await GET(new NextRequest(url, { headers: { cookie } }), params);
    expect(await preview.json()).toMatchObject({ name: "Coaching Double", coaches: 0 });

    const response = await POST(
      new NextRequest(url, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ confirmName: "Coaching Double" }),
      }),
      params,
    );
    expect(response.status).toBe(200);
    expect(await prisma.organization.count({ where: { id: own.organizationId } })).toBe(0);
    expect((await listSpaces(own.owner.userId)).map((space) => space.organizationId)).toEqual([other.organizationId]);
  });

  it("laisse la démonstration à son bandeau", async () => {
    const { own } = await doubleAccount();
    await prisma.organization.update({ where: { id: own.organizationId }, data: { isDemo: true } });
    await expect(deleteSpace(own.owner.userId, own.organizationId, "Coaching Double")).rejects.toMatchObject({
      status: 400,
    });
  });
});
