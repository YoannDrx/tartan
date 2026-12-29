import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import {
  plannerDraftsResponse,
  confirmPlannerProposalInput,
  previewPlannerLoadsInput,
  plannerInterpretation,
  plannerStreamEvent,
  type PlannerInterpretation,
  type PlannerRichInterpretation,
  type CreatePlannerProposalInput,
} from "@tartan/contracts";
import { prisma } from "@/lib/prisma";
import {
  resolvePlannerExercise,
  createPlannerProposal,
  clarifyPlannerProposal,
  decidePlannerAdjustment,
  getPlannerProposal,
  listPlannerProposals,
  duplicatePlannerProposal,
  savePlannerReview,
  removePlannerProposal,
  purgePlannerProposals,
  preparePlannerDrafts,
  confirmPlannerProposal,
  previewPlannerLoads,
} from "@/server/ai/proposal.service";
import { pseudonymizePlannerText, type PlannerBindings } from "@/server/ai/context";
import { fakePlannerEnabled, fakePlannerProvider } from "@/server/ai/fake-provider";
import { m } from "@tartan/i18n";
import { PlannerProviderError, type PlannerProvider, type PlannerProviderContext } from "@/server/ai/provider";
import { wholeProvider } from "./planner-whole";
import { expirePlannerOperations } from "@/server/ai/usage.service";
import { saveTrainingPhase } from "@/server/training-phases.service";
import { selectStrengthReference } from "@/server/strength.service";
import { saveExercise } from "@/server/exercise.service";
import { plannerEventStream } from "@/server/ai/stream";
import { addStaff, addAthlete, makeOrg } from "./helpers";
const flags = vi.hoisted(() => ({ AI_PLANNER_ENABLED: "true" }));
vi.mock("@/server/ai/consent.service", () => ({
  requireAiConsent: async () => undefined,
  hasAiConsent: async () => true,
}));

vi.mock("@/lib/env", async (original) => {
  const actual = await original<typeof import("@/lib/env")>();
  return { ...actual, env: () => ({ ...actual.env(), ...flags }) };
});
// Ces essais portent sur le service : le prestataire rend la séance d'une seule pièce. Les quatre étapes sont
// éprouvées dans `ai-pipeline.test.ts` et `ai-slots.test.ts`.
vi.mock("@/server/ai/pipeline", async (original) =>
  (await import("./planner-whole")).wholePipeline(await original<typeof import("@/server/ai/pipeline")>()),
);
const now = new Date("2030-06-01T12:00:00Z"),
  clock = () => now;
beforeEach(() => {
  flags.AI_PLANNER_ENABLED = "true";
});
const clarification = (): PlannerInterpretation => ({
  status: "clarification",
  sessions: [],
  assumptions: [],
  suggestions: [],
  questions: [{ id: "rest", field: "rest", question: "Quelle récupération entre les séries ?", options: [] }],
});
const proposal = (context: PlannerProviderContext): PlannerInterpretation => ({
  status: "proposal",
  questions: [],
  assumptions: [],
  suggestions: [],
  sessions: [
    {
      date: "2030-06-03",
      startTime: null,
      title: "Force",
      type: "strength",
      durationMin: 45,
      targetTokens: [context.targets[0]!.token],
      blocks: [
        {
          name: "Force",
          items: [
            {
              exerciseToken: context.exercises[0]!.token,
              instruction: context.instructions[0]!,
              prescription: {
                sets: 3,
                reps: 4,
                restS: 120,
                load: { type: "kg", value: 40 },
                intensityTarget: null,
                tempo: null,
                distanceM: null,
                durationS: null,
                contacts: null,
                notes: null,
              },
            },
          ],
        },
      ],
    },
  ],
});
const provider = (
  result: (context: PlannerProviderContext) => PlannerInterpretation | PlannerRichInterpretation = proposal,
) => wholeProvider(async (context) => result(context));
// La même demande, pour le seul lundi 3 juin 2030 : le jour choisi à l'écran par un client d'avant.
const oneDay = (input: CreatePlannerProposalInput): CreatePlannerProposalInput => ({
  ...input,
  selection: { ...input.selection, period: { from: "2030-06-03", to: "2030-06-03" } },
});
async function setup() {
  const a = await makeOrg("PropositionIA");
  await prisma.organization.update({ where: { id: a.organizationId }, data: { aiPlannerEnabled: true } });
  await prisma.profile.upsert({
    where: { id: a.owner.userId },
    create: { id: a.owner.userId, aiConsentAt: new Date() },
    update: { aiConsentAt: new Date() },
  });
  await prisma.group.update({ where: { id: a.groupId }, data: { name: "Vitesse (A)" } });
  const exercise = await prisma.exercise.findFirstOrThrow({ where: { organizationId: a.organizationId } });
  const input: CreatePlannerProposalInput = {
    id: randomUUID(),
    requestedAt: now.toISOString(),
    reviewed: true,
    selection: {
      period: { from: "2030-06-03", to: "2030-06-09" },
      groupIds: [a.groupId],
      athleteIds: [],
      exerciseIds: [exercise.id],
      phaseChoices: [],
    },
    text: `Vitesse (A) : ${exercise.name}, trois séries de quatre à quarante kilos, deux minutes de repos.`,
  };
  const create = (p: PlannerProvider = provider(), value = input) =>
    createPlannerProposal(a.owner.userId, a.organizationId, value, { provider: p, clock });
  return { ...a, input, exercise, create };
}
it("fige les alias autorisés dans le contexte et invalide la revue après leur modification", async () => {
  const a = await setup();
  await saveExercise(a.owner.userId, a.organizationId, {
    id: a.exercise.id,
    name: a.exercise.name,
    category: a.exercise.category,
    aliases: ["Synonyme contrôlé"],
  });
  const p = provider();
  const created = await a.create(p);
  expect(p.interpret.mock.calls[0]![0].exercises).toMatchObject([{ aliases: ["Synonyme contrôlé"] }]);
  const stored = await prisma.aiPlannerProposal.findUniqueOrThrow({ where: { id: a.input.id } });
  expect(stored.bindings).toMatchObject({ exercises: [{ aliases: ["Synonyme contrôlé"] }] });
  await saveExercise(a.owner.userId, a.organizationId, {
    id: a.exercise.id,
    name: a.exercise.name,
    category: a.exercise.category,
    aliases: ["Autre synonyme"],
  });
  await expect(
    preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now),
  ).rejects.toMatchObject({ code: "planner_context_changed" });
});
it("transmet le matériel et la convention sans données privées et relit les anciennes propositions", async () => {
  const a = await setup();
  await saveExercise(a.owner.userId, a.organizationId, {
    id: a.exercise.id,
    name: a.exercise.name,
    category: a.exercise.category,
    classification: { movement: "squat", equipment: ["barbell", "rack"] },
    strengthLoadKind: "external_total",
  });
  const p = provider(clarification);
  const created = await a.create(p);
  const sent = p.interpret.mock.calls[0]![0].exercises;
  expect(sent).toMatchObject([
    {
      token: "exercise_1",
      name: a.exercise.name,
      category: a.exercise.category,
      aliases: [],
      classification: { movement: "squat", equipment: ["barbell", "rack"] },
      strengthLoadKind: "external_total",
    },
  ]);
  // Rien d'autre que ces champs : l'enrichissement de l'étape « Composer » ne porte que des faits sur la fiche.
  expect(Object.keys(sent[0]!).sort()).toEqual(
    [
      "token",
      "name",
      "category",
      "aliases",
      "classification",
      "strengthLoadKind",
      "family",
      "level",
      "unit",
      "sides",
      "objective",
      "approved",
      "own",
      "preferred",
    ].sort(),
  );
  const row = await prisma.aiPlannerProposal.findUniqueOrThrow({ where: { id: a.input.id } });
  const bindings = row.bindings as unknown as PlannerBindings;
  expect(bindings.exercises[0]).toMatchObject({
    classification: { movement: "squat", equipment: ["barbell", "rack"] },
    strengthLoadKind: "external_total",
  });
  // Ancienne proposition : pas de rétro-inférence à partir d'une fiche actuelle.
  for (const exercise of bindings.exercises) {
    delete exercise.classification;
    delete exercise.strengthLoadKind;
  }
  await prisma.aiPlannerProposal.update({ where: { id: a.input.id }, data: { bindings } });
  await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    {
      operationId: randomUUID(),
      expectedVersion: created.version,
      reviewed: true,
      text: "Deux minutes de repos.",
    },
    { provider: p, clock },
  );
  expect(p.interpret.mock.calls[1]![0].exercises[0]).toMatchObject({ classification: null, strengthLoadKind: null });
});
it("duplique les retouches privées une seule fois, sans appel IA ni brouillon", async () => {
  const a = await setup(),
    p = provider(),
    initial = await a.create(p);
  const args = [a.owner.userId, a.organizationId, a.input.id] as const;
  const review = await preparePlannerDrafts(...args, initial.version, now);
  review.sessions[0]!.draft.title = "Séance à reprendre";
  const saved = await savePlannerReview(...args, { expectedVersion: initial.version, sessions: review.sessions }, now);
  const input = { expectedVersion: saved.version, id: randomUUID() };
  const [copy, replay] = await Promise.all([
    duplicatePlannerProposal(...args, input, now),
    duplicatePlannerProposal(...args, input, now),
  ]);
  expect(copy).toEqual(replay);
  expect((await getPlannerProposal(...args, now)).adjustmentAvailable).toBe(true);
  expect((await getPlannerProposal(a.owner.userId, a.organizationId, copy.id, now)).adjustmentAvailable).toBe(false);
  const detached = await preparePlannerDrafts(a.owner.userId, a.organizationId, copy.id, 1, now);
  expect(detached.sessions[0]!.draft.title).toBe("Séance à reprendre");
  expect(detached.sessions[0]!.draft.blocks[0]!.items[0]?.ref).toContain(copy.id);
  expect(p.interpret).toHaveBeenCalledTimes(1);
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});
it("retrouve les propositions privées par pages stables, sans texte, quota ni appel IA supplémentaire", async () => {
  const a = await setup(),
    p = provider();
  await a.create(p);
  const row = await prisma.aiPlannerProposal.findUniqueOrThrow({ where: { id: a.input.id } });
  // Même horodatage : l'identifiant départage les pages sans saut ni doublon.
  const additionalIds = Array.from({ length: 22 }, () => randomUUID());
  await prisma.aiPlannerProposal.createMany({
    data: additionalIds.map((id) => ({
      ...row,
      id,
      selection: a.input.selection,
      bindings: row.bindings!,
      messages: [a.input.text],
      interpretation: row.interpretation!,
      draftIds: undefined,
      weekConfirmations: undefined,
      adjustmentPreview: undefined,
      savedReview: undefined,
    })),
  });
  const expiredId = additionalIds[0]!;
  await prisma.aiPlannerProposal.update({ where: { id: expiredId }, data: { expiresAt: now } });
  const coach = await addStaff(a.organizationId, "AutreAuteurListe", "coach", [a.groupId]);
  const foreignId = additionalIds[1]!;
  await prisma.aiPlannerProposal.update({ where: { id: foreignId }, data: { actorId: coach.userId } });
  const first = await listPlannerProposals(a.owner.userId, a.organizationId, {}, now);
  expect(first.items).toHaveLength(20);
  expect(first.nextCursor).toBeTruthy();
  const second = await listPlannerProposals(a.owner.userId, a.organizationId, { before: first.nextCursor! }, now);
  const ids = [...first.items, ...second.items].map((item) => item.id);
  expect(new Set(ids).size).toBe(21);
  expect(ids).not.toContain(expiredId);
  expect(ids).not.toContain(foreignId);
  expect(second.nextCursor).toBeNull();
  expect(Object.keys(first.items[0]!).sort()).toEqual(
    ["id", "state", "actions", "version", "period", "createdAt", "expiresAt"].sort(),
  );
  expect(JSON.stringify(first)).not.toContain(a.input.text);
  await expect(
    listPlannerProposals(a.owner.userId, a.organizationId, { before: foreignId }, now),
  ).rejects.toMatchObject({ status: 404 });
  const other = await makeOrg("AutreEspaceListe");
  await expect(listPlannerProposals(other.owner.userId, a.organizationId, {}, now)).rejects.toMatchObject({
    status: 403,
  });
  expect(p.interpret).toHaveBeenCalledTimes(1);
  expect(await prisma.aiPlannerOperation.count({ where: { organizationId: a.organizationId } })).toBe(1);
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});

it("reprend les retouches sur une autre lecture, protège les conflits et conserve les séances après retrait", async () => {
  const a = await setup(),
    p = provider();
  const proposal = await a.create(p);
  const args = [a.owner.userId, a.organizationId, proposal.id] as const;
  const initial = await preparePlannerDrafts(...args, proposal.version, now);
  initial.sessions[0]!.draft.title = "Force du jeudi";
  const saved = await savePlannerReview(
    ...args,
    { expectedVersion: proposal.version, sessions: initial.sessions },
    now,
  );
  expect((await preparePlannerDrafts(...args, saved.version, now)).sessions[0]!.draft.title).toBe("Force du jeudi");
  await expect(
    savePlannerReview(...args, { expectedVersion: proposal.version, sessions: initial.sessions }, now),
  ).rejects.toMatchObject({ status: 409 });
  await expect(removePlannerProposal(...args, proposal.version, now)).rejects.toMatchObject({ status: 409 });
  const created = await confirmPlannerProposal(
    ...args,
    { expectedVersion: saved.version, confirmed: true, sessions: initial.sessions },
    now,
  );
  const committed = await getPlannerProposal(...args, now);
  expect((await listPlannerProposals(args[0], args[1], { filter: "created" }, now)).items.map((i) => i.id)).toContain(
    proposal.id,
  );
  await removePlannerProposal(...args, committed.version, now);
  expect(await prisma.scheduledSession.count({ where: { id: created.sessions[0]!.id } })).toBe(1);
  await expect(getPlannerProposal(...args, now)).rejects.toMatchObject({ status: 404 });
  expect(p.interpret).toHaveBeenCalledTimes(1);
});

it("masque la liste après retrait du groupe, du rôle, du flag ou de l'offre", async () => {
  const a = await setup();
  const coach = await addStaff(a.organizationId, "ListeRévoquée", "coach", [a.groupId]);
  await createPlannerProposal(coach.userId, a.organizationId, a.input, { provider: provider(), clock });
  expect((await listPlannerProposals(coach.userId, a.organizationId, {}, now)).items).toHaveLength(1);
  await prisma.groupCoach.deleteMany({ where: { groupId: a.groupId, userId: coach.userId } });
  expect((await listPlannerProposals(coach.userId, a.organizationId, {}, now)).items).toEqual([]);
  await prisma.organizationMember.update({
    where: { organizationId_userId: { organizationId: a.organizationId, userId: coach.userId } },
    data: { status: "suspended" },
  });
  await expect(listPlannerProposals(coach.userId, a.organizationId, {}, now)).rejects.toMatchObject({ status: 403 });
  flags.AI_PLANNER_ENABLED = "false";
  await expect(listPlannerProposals(a.owner.userId, a.organizationId, {}, now)).rejects.toMatchObject({ status: 403 });
  flags.AI_PLANNER_ENABLED = "true";
  await prisma.organization.update({ where: { id: a.organizationId }, data: { plan: "discovery" } });
  await expect(listPlannerProposals(a.owner.userId, a.organizationId, {}, now)).rejects.toMatchObject({ status: 403 });
});
it("conserve une proposition privée, sans séance écrite, et retrouve la réponse perdue sans appel", async () => {
  const a = await setup(),
    p = provider();
  const first = await a.create(p),
    replay = await a.create(p);
  expect(first).toMatchObject({ state: "proposal", version: 2, clarificationCount: 0 });
  expect(replay).toEqual(first);
  expect(p.interpret).toHaveBeenCalledTimes(1);
  expect(p.interpret.mock.calls[0]![0].instructions[0]).toContain("group_1");
  expect(JSON.stringify(p.interpret.mock.calls[0]![0])).not.toContain("Vitesse (A)");
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
  expect(
    await prisma.aiPlannerQuota.findUniqueOrThrow({
      where: { organizationId_month: { organizationId: a.organizationId, month: "2030-06" } },
    }),
  ).toMatchObject({ usedProposals: 1, reservedProposals: 0 });
});
it("ne lance qu’une génération pour deux demandes simultanées", async () => {
  const a = await setup();
  let finish!: () => void, began!: () => void;
  const started = new Promise<void>((resolve) => {
    began = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const p = wholeProvider(async (context: PlannerProviderContext) => {
    began();
    await blocked;
    return proposal(context);
  });
  const first = a.create(p);
  await started;
  try {
    expect((await a.create(p)).state).toBe("processing");
  } finally {
    finish();
  }
  expect((await first).state).toBe("proposal");
  expect(p.interpret).toHaveBeenCalledTimes(1);
});
it("inclut cinq clarifications, déduplique les réponses et bloque le sixième échange", async () => {
  const a = await setup(),
    p = provider(clarification);
  let current = await a.create(p);
  for (let i = 0; i < 5; i++) {
    const input = {
      operationId: randomUUID(),
      expectedVersion: current.version,
      text: `Réponse ${i + 1} : deux minutes.`,
      reviewed: true as const,
    };
    current = await clarifyPlannerProposal(a.owner.userId, a.organizationId, a.input.id, input, { provider: p, clock });
    const replay = await clarifyPlannerProposal(a.owner.userId, a.organizationId, a.input.id, input, {
      provider: p,
      clock,
    });
    expect(replay).toEqual(current);
  }
  expect(current).toMatchObject({ clarificationCount: 5, version: 7 });
  expect(p.interpret).toHaveBeenCalledTimes(6);
  expect(current.messages).toHaveLength(6);
  await expect(
    clarifyPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { operationId: randomUUID(), expectedVersion: current.version, text: "Encore", reviewed: true },
      { provider: p, clock },
    ),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    await prisma.aiPlannerQuota.findUniqueOrThrow({
      where: { organizationId_month: { organizationId: a.organizationId, month: "2030-06" } },
    }),
  ).toMatchObject({ usedProposals: 1, reservedProposals: 0 });
});
it.each([
  ["configuration", 503],
  ["saturated", 503],
  ["unavailable", 502],
  ["timeout", 504],
  ["refused", 422],
  ["incomplete", 502],
  ["invalid_output", 502],
] as const)("une panne %s rend un message lisible, garde sa cause et ne décompte rien", async (code, status) => {
  const a = await setup();
  const failing = wholeProvider(async () => {
    throw new PlannerProviderError(code);
  });
  await expect(a.create(failing)).rejects.toMatchObject({
    status,
    code: `planner_${code}`,
    message: m.aiPlanner.failures[code],
  });
  expect(m.aiPlanner.failures[code]).toContain("n’est pas décomptée");
  const operation = await prisma.aiPlannerOperation.findUniqueOrThrow({
    where: { organizationId_id: { organizationId: a.organizationId, id: a.input.id } },
  });
  expect(operation).toMatchObject({ state: "refunded", failureCode: code });
  expect(
    await prisma.aiPlannerQuota.findUniqueOrThrow({
      where: { organizationId_month: { organizationId: a.organizationId, month: "2030-06" } },
    }),
  ).toMatchObject({ usedProposals: 0, reservedProposals: 0 });
  const read = await getPlannerProposal(a.owner.userId, a.organizationId, a.input.id, now);
  expect(read).toMatchObject({ state: "failed", failure: { code, message: m.aiPlanner.failures[code] } });
});
it("une panne inattendue reste une réponse inexploitable, sans détail technique", async () => {
  const a = await setup();
  const failing = wholeProvider(async () => {
    throw new Error("sensitive internal detail");
  });
  const error = await a.create(failing).catch((cause: unknown) => cause);
  expect(error).toMatchObject({ code: "planner_invalid_output" });
  expect(JSON.stringify(error)).not.toContain("sensitive");
});
it("un échec de clarification garde le résultat précédent, sans perdre un échange ni augmenter le quota", async () => {
  const a = await setup();
  const initial = await a.create(provider(clarification));
  const failing = wholeProvider(async () => {
    throw new Error("private provider failure");
  });
  const answer = {
    operationId: randomUUID(),
    expectedVersion: initial.version,
    text: "Deux minutes",
    reviewed: true as const,
  };
  await expect(
    clarifyPlannerProposal(a.owner.userId, a.organizationId, a.input.id, answer, { provider: failing, clock }),
  ).rejects.toMatchObject({ code: "planner_invalid_output", message: m.aiPlanner.failures.invalid_output });
  const read = await getPlannerProposal(a.owner.userId, a.organizationId, a.input.id, now);
  expect(read).toMatchObject({ state: "clarification", version: initial.version, clarificationCount: 0 });
  expect(read.pendingText).toContain("Deux minutes");
  const ready = await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    { ...answer, operationId: randomUUID() },
    { provider: provider(), clock },
  );
  expect(ready).toMatchObject({ state: "proposal", clarificationCount: 1 });
});
it("refuse un autre auteur, un autre espace et une cible révoquée sans révéler les textes", async () => {
  const a = await setup(),
    other = await makeOrg("AutreIA");
  await a.create();
  const coach = await addStaff(a.organizationId, "AutreAuteur", "coach", [a.groupId]);
  await expect(getPlannerProposal(coach.userId, a.organizationId, a.input.id, now)).rejects.toMatchObject({
    status: 403,
  });
  await expect(getPlannerProposal(other.owner.userId, a.organizationId, a.input.id, now)).rejects.toMatchObject({
    status: 403,
  });
  const coachInput = { ...a.input, id: randomUUID() };
  await createPlannerProposal(coach.userId, a.organizationId, coachInput, { provider: provider(), clock });
  await prisma.groupCoach.deleteMany({ where: { userId: coach.userId, groupId: a.groupId } });
  await expect(getPlannerProposal(coach.userId, a.organizationId, coachInput.id, now)).rejects.toMatchObject({
    status: 403,
  });
});
it("une modification d’exercice pendant la génération refuse le résultat et restitue le quota", async () => {
  const a = await setup();
  const p = wholeProvider(async (context: PlannerProviderContext) => {
    await prisma.exercise.update({
      where: { id: a.exercise.id },
      data: { name: "Variante modifiée", updatedAt: new Date("2030-06-01T12:01:00Z") },
    });
    return proposal(context);
  });
  await expect(a.create(p)).rejects.toMatchObject({ status: 409, code: "planner_context_changed" });
  expect((await getPlannerProposal(a.owner.userId, a.organizationId, a.input.id, now)).state).toBe("failed");
  expect(
    await prisma.aiPlannerQuota.findUniqueOrThrow({
      where: { organizationId_month: { organizationId: a.organizationId, month: "2030-06" } },
    }),
  ).toMatchObject({ usedProposals: 0, reservedProposals: 0 });
});
it("expire les textes sous sept jours et ne recrée pas une vieille demande après purge", async () => {
  const a = await setup(),
    p = provider();
  await a.create(p);
  const deadline = new Date(now.getTime() + 7 * 86400000);
  await expect(getPlannerProposal(a.owner.userId, a.organizationId, a.input.id, deadline)).rejects.toMatchObject({
    status: 410,
  });
  flags.AI_PLANNER_ENABLED = "false";
  await purgePlannerProposals(deadline);
  expect(await prisma.aiPlannerProposal.count({ where: { id: a.input.id } })).toBe(0);
  await expirePlannerOperations(new Date("2030-07-10T00:00:00Z"));
  flags.AI_PLANNER_ENABLED = "true";
  await expect(
    createPlannerProposal(a.owner.userId, a.organizationId, a.input, {
      provider: p,
      clock: () => new Date("2030-07-10T00:00:00Z"),
    }),
  ).rejects.toMatchObject({ status: 410 });
  expect(p.interpret).toHaveBeenCalledTimes(1);
});
it("le drapeau coupe toute préparation et un quota épuisé ne conserve aucun nouveau texte", async () => {
  const a = await setup(),
    p = provider();
  flags.AI_PLANNER_ENABLED = "false";
  await expect(a.create(p)).rejects.toMatchObject({ code: "planner_disabled" });
  flags.AI_PLANNER_ENABLED = "true";
  await prisma.aiPlannerQuota.create({
    data: { organizationId: a.organizationId, month: "2030-06", usedProposals: 30 },
  });
  await expect(a.create(p)).rejects.toMatchObject({ status: 429 });
  expect(p.interpret).not.toHaveBeenCalled();
  expect(await prisma.aiPlannerProposal.count({ where: { organizationId: a.organizationId } })).toBe(0);
});
it("pseudonymise les noms connus avec accents et ponctuation, sans attribuer un prénom ambigu", () => {
  const bindings: PlannerBindings = {
    today: "2030-06-01",
    timeZone: "Europe/Paris",
    exercises: [],
    phaseReviews: [],
    phaseCalendar: [],
    targets: [
      { token: "group_1", type: "group", id: randomUUID(), label: "Vitesse (A)", aliases: ["Vitesse (A)"] },
      { token: "athlete_1", type: "athlete", id: randomUUID(), label: "Léa Martin", aliases: ["Léa Martin", "Léa"] },
      { token: "athlete_2", type: "athlete", id: randomUUID(), label: "Léa Dupont", aliases: ["Léa Dupont", "Léa"] },
    ],
  };
  expect(pseudonymizePlannerText("Vitesse (A), LÉA MARTIN et Léa. Cléa reste un autre nom.", bindings)).toBe(
    "group_1, athlete_1 et Léa. Cléa reste un autre nom.",
  );
});

it("résout les textes des brouillons sans tronquer et refuse l'écriture avant correction des longueurs", async () => {
  const a = await setup();
  const groupName = "G".repeat(100),
    exerciseName = "E".repeat(100);
  await prisma.group.update({ where: { id: a.groupId }, data: { name: groupName } });
  await saveExercise(a.owner.userId, a.organizationId, {
    id: a.exercise.id,
    name: exerciseName,
    category: a.exercise.category,
  });
  const p = provider((context) => {
    const output = proposal(context),
      session = output.sessions[0]!;
    session.title = "group_1 group_1";
    session.blocks[0]!.name = "exercise_1 exercise_1";
    session.blocks[0]!.items[0]!.prescription.notes = Array(10).fill("exercise_1").join(" ");
    return output;
  });
  // La consigne cite le nom actuel de la fiche, sinon la passe déterministe le signale comme inconnu.
  const created = await a.create(p, {
    ...a.input,
    text: `Vitesse (A) : ${exerciseName}, trois séries de quatre à quarante kilos, deux minutes de repos.`,
  });
  const response = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now);
  const review = plannerDraftsResponse.parse(response),
    draft = review.sessions[0]!.draft;
  expect(draft.title).toBe(`${groupName} ${groupName}`);
  expect(draft.blocks[0]!.name).toBe(`${exerciseName} ${exerciseName}`);
  expect(draft.blocks[0]!.items[0]!.prescription.notes).toBe(Array(10).fill(exerciseName).join(" "));
  const input = { expectedVersion: review.version, sessions: review.sessions, confirmed: true as const };
  expect(confirmPlannerProposalInput.safeParse(input).success).toBe(false);
  expect(
    previewPlannerLoadsInput.safeParse({ expectedVersion: review.version, session: review.sessions[0] }).success,
  ).toBe(false);
  await expect(confirmPlannerProposal(a.owner.userId, a.organizationId, a.input.id, input, now)).rejects.toMatchObject({
    name: "ZodError",
  });
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
  draft.title = "Force relue";
  draft.blocks[0]!.name = "Bloc relu";
  draft.blocks[0]!.items[0]!.prescription.notes = "Consigne relue, sans modification des kilogrammes.";
  expect(confirmPlannerProposalInput.safeParse(input).success).toBe(true);
  await confirmPlannerProposal(a.owner.userId, a.organizationId, a.input.id, input, now);
  expect(await prisma.scheduledSession.findFirstOrThrow({ where: { organizationId: a.organizationId } })).toMatchObject(
    { title: "Force relue", publishedAt: null },
  );
  expect(p.interpret).toHaveBeenCalledTimes(1);
});

it("confirme des brouillons modifiés une seule fois, sans publication, puis purge les échanges sous 24 heures", async () => {
  const a = await setup(),
    generated = await a.create();
  const review = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, generated.version, now);
  expect(review.sessions[0]!.draft.blocks[0]!.items[0]!.prescription.load).toEqual({ type: "kg", value: 40 });
  review.sessions[0]!.draft.title = "Force relue par le coach";
  const confirmation = { expectedVersion: review.version, confirmed: true as const, sessions: review.sessions };
  const confirm = () => confirmPlannerProposal(a.owner.userId, a.organizationId, a.input.id, confirmation, now);
  const [one, two] = await Promise.all([confirm(), confirm()]);
  expect(two).toEqual(one);
  const rows = await prisma.scheduledSession.findMany({ where: { organizationId: a.organizationId } });
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ title: "Force relue par le coach", publishedAt: null, publishAt: null });
  expect(
    await prisma.notification.count({ where: { payload: { path: ["organizationId"], equals: a.organizationId } } }),
  ).toBe(0);
  expect((await getPlannerProposal(a.owner.userId, a.organizationId, a.input.id, now)).state).toBe("committed");
  const changed = structuredClone(confirmation);
  changed.sessions[0]!.draft.title = "Autre contenu au rejeu";
  await expect(
    confirmPlannerProposal(a.owner.userId, a.organizationId, a.input.id, changed, now),
  ).rejects.toMatchObject({ status: 409 });
  await purgePlannerProposals(new Date(now.getTime() + 86400000));
  expect(await prisma.aiPlannerProposal.count({ where: { id: a.input.id } })).toBe(0);
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(1);
});

it("un brouillon invalide annule tout le lot ; ni publication programmée ni confirmation implicite", async () => {
  const a = await setup(),
    generated = await a.create();
  const review = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, generated.version, now);
  const bad = structuredClone(review.sessions[0]!);
  bad.date = "2030-06-20";
  await expect(
    confirmPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: review.version, confirmed: true, sessions: [review.sessions[0]!, bad] },
      now,
    ),
  ).rejects.toMatchObject({ status: 409 });
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
  const base = { expectedVersion: review.version, confirmed: true as const, sessions: review.sessions };
  await expect(
    confirmPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { ...base, confirmed: false } as unknown as typeof base,
      now,
    ),
  ).rejects.toThrow();
  const scheduled = { ...base, sessions: base.sessions.map((s) => ({ ...s, publishAt: "2030-06-02T12:00:00Z" })) };
  await expect(
    confirmPlannerProposal(a.owner.userId, a.organizationId, a.input.id, scheduled as unknown as typeof base, now),
  ).rejects.toThrow();
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});

it("un contexte de phase ambigu exige un choix et aucune note privée ne part au modèle", async () => {
  const a = await setup();
  await prisma.organization.update({ where: { id: a.organizationId }, data: { phasesEnabled: true } });
  const other = await prisma.group.create({ data: { organizationId: a.organizationId, name: "Second" } });
  const athlete = await addAthlete(a.organizationId, a.groupId, "PersonnePrivée");
  await prisma.groupMember.create({
    data: { groupId: other.id, athleteId: athlete.athleteId, createdAt: new Date("2020-01-01") },
  });
  for (const groupId of [a.groupId, other.id])
    await saveTrainingPhase(a.owner.userId, a.organizationId, {
      id: randomUUID(),
      expectedVersion: 0,
      name: "Phase privée",
      kind: "development",
      target: { type: "group", id: groupId },
      startDate: "2030-06-03",
      endDate: "2030-06-09",
      objective: "Objectif libre non transmis",
      description: "Description non transmise",
      privateNote: "SECRET_NOTE_IA",
    });
  const p = provider(),
    input = structuredClone(a.input);
  input.selection.groupIds.push(other.id);
  await expect(a.create(p, input)).rejects.toMatchObject({ code: "phase_choice_required" });
  expect(p.interpret).not.toHaveBeenCalled();
  input.selection.phaseChoices = [{ athleteId: athlete.athleteId, groupId: a.groupId }];
  const created = await a.create(p, input);
  const sent = JSON.stringify(p.interpret.mock.calls[0]![0]);
  for (const privateText of [
    "SECRET_NOTE_IA",
    "Objectif libre non transmis",
    "Description non transmise",
    "PersonnePrivée",
    athlete.athleteId,
  ])
    expect(sent).not.toContain(privateText);
  expect(p.interpret.mock.calls[0]![0].phaseCalendar).toHaveLength(14);
  const review = await preparePlannerDrafts(a.owner.userId, a.organizationId, input.id, created.version, now);
  expect(review.sessions[0]!.phaseReview).toBeDefined();
  const confirmed = await confirmPlannerProposal(
    a.owner.userId,
    a.organizationId,
    input.id,
    { expectedVersion: review.version, confirmed: true, sessions: review.sessions },
    now,
  );
  const draft = await prisma.scheduledSession.findUniqueOrThrow({ where: { id: confirmed.sessions[0]!.id } });
  expect(draft.phaseContext).not.toBeNull();
  expect(draft.publishedAt).toBeNull();
});

it("crée une semaine en deux fois et retrouve la première confirmation après la seconde", async () => {
  const a = await setup();
  const p = provider((context) => {
    const r = proposal(context);
    return { ...r, sessions: [r.sessions[0]!, { ...r.sessions[0]!, date: "2030-06-04" }] };
  });
  const initial = await a.create(p);
  const args = [a.owner.userId, a.organizationId, a.input.id] as const;
  const review = await preparePlannerDrafts(...args, initial.version, now);
  const first = {
    expectedVersion: initial.version,
    sessions: review.sessions,
    confirmed: true as const,
    selectedIndices: [1],
  };
  const chosen = await confirmPlannerProposal(...args, first, now);
  expect(chosen.partial).toBe(true);
  const refreshed = await getPlannerProposal(...args, now);
  expect(refreshed).toMatchObject({ state: "proposal", createdSessionIndices: [1], draftIds: null });
  expect(refreshed.linkedSessions?.[0]).toMatchObject({ id: chosen.sessions[0]!.id, state: "draft" });
  expect(await confirmPlannerProposal(...args, { ...first, expectedVersion: refreshed.version }, now)).toEqual(chosen);
  const remaining = await preparePlannerDrafts(...args, refreshed.version, now);
  remaining.sessions[0]!.draft.title = "Jour restant";
  const final = await confirmPlannerProposal(
    ...args,
    { expectedVersion: refreshed.version, sessions: remaining.sessions, confirmed: true, selectedIndices: [0] },
    now,
  );
  expect(final.partial).toBe(false);
  expect(await confirmPlannerProposal(...args, first, now)).toEqual(chosen);
  expect((await getPlannerProposal(...args, now)).draftIds?.map((r) => r.id)).toEqual([
    final.sessions[0]!.id,
    chosen.sessions[0]!.id,
  ]);
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(2);
});
it("une semaine conserve un choix par date quand un cycle de groupe se termine en cours de période", async () => {
  const a = await setup();
  await prisma.organization.update({ where: { id: a.organizationId }, data: { phasesEnabled: true } });
  const other = await prisma.group.create({ data: { organizationId: a.organizationId, name: "Second contexte" } });
  const athlete = await addAthlete(a.organizationId, a.groupId, "Athlète fictif");
  await prisma.groupMember.create({
    data: { groupId: other.id, athleteId: athlete.athleteId, createdAt: new Date("2020-01-01") },
  });
  for (const [groupId, endDate, kind] of [
    [a.groupId, "2030-06-03", "development"],
    [other.id, "2030-06-09", "recovery"],
  ] as const)
    await saveTrainingPhase(a.owner.userId, a.organizationId, {
      id: randomUUID(),
      expectedVersion: 0,
      name: "Phase",
      kind,
      target: { type: "group", id: groupId },
      startDate: "2030-06-03",
      endDate,
      objective: "",
      description: "",
      privateNote: "",
    });
  const input = structuredClone(a.input);
  input.selection.groupIds = [];
  input.selection.athleteIds = [athlete.athleteId];
  input.selection.phaseChoicesByDate = [
    { date: "2030-06-03", choices: [{ athleteId: athlete.athleteId, groupId: a.groupId }] },
  ];
  const p = provider((context) => {
    const result = proposal(context);
    return { ...result, sessions: [result.sessions[0]!, { ...result.sessions[0]!, date: "2030-06-04" }] };
  });
  const created = await a.create(p, input);
  expect(p.interpret.mock.calls[0]![0].phaseCalendar?.map((day) => day.phase?.kind)).toEqual([
    "development",
    "recovery",
    "recovery",
    "recovery",
    "recovery",
    "recovery",
    "recovery",
  ]);
  const review = await preparePlannerDrafts(a.owner.userId, a.organizationId, input.id, created.version, now);
  expect(review.sessions[0]?.phaseReview?.choices).toEqual(input.selection.phaseChoicesByDate[0]!.choices);
  expect(review.sessions[1]?.phaseReview?.choices).toEqual([]);
  const confirmed = await confirmPlannerProposal(
    a.owner.userId,
    a.organizationId,
    input.id,
    { expectedVersion: created.version, confirmed: true, sessions: review.sessions },
    now,
  );
  expect(confirmed.sessions).toHaveLength(2);
  const rows = await prisma.scheduledSession.findMany({
    where: { id: { in: confirmed.sessions.map((s) => s.id) } },
    orderBy: { date: "asc" },
  });
  expect(rows.every((row) => row.publishedAt === null)).toBe(true);
  expect(rows.map((row) => (row.phaseContext as { review: { choices: unknown[] } }).review.choices)).toEqual([
    input.selection.phaseChoicesByDate[0]!.choices,
    [],
  ]);
});

it("prévisualise les charges réelles de référence par pages, sans envoyer les maxima au modèle ni écrire de séance", async () => {
  const a = await setup();
  await prisma.organization.update({ where: { id: a.organizationId }, data: { progressionEnabled: true } });
  await prisma.exercise.update({
    where: { id: a.exercise.id },
    data: { strengthLoadKind: "external_total", loadStepKg: 2.5 },
  });
  const athletes: Awaited<ReturnType<typeof addAthlete>>[] = [];
  for (let i = 0; i < 12; i++) athletes.push(await addAthlete(a.organizationId, a.groupId, `Fictif ${i}`));
  await selectStrengthReference(a.owner.userId, a.organizationId, athletes[0]!.athleteId, a.exercise.id, {
    source: "working",
    valueKg: 100,
  });
  const p = provider(),
    created = await a.create(p);
  const review = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now);
  const session = review.sessions[0]!,
    item = session.draft.blocks[0]!.items[0]!;
  item.prescription.load = { type: "pct_1rm", value: 80, test: `exercise:${a.exercise.id}` };
  session.overrides = [
    { athleteId: athletes[1]!.athleteId, itemRef: item.ref!, prescription: { load: { type: "kg", value: 35 } } },
  ];
  const args = { expectedVersion: created.version, session };
  const first = await previewPlannerLoads(a.owner.userId, a.organizationId, a.input.id, args, now);
  expect(first.athletes).toHaveLength(10);
  expect(first.athleteCount).toBe(12);
  const second = await previewPlannerLoads(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    { ...args, afterAthleteId: first.nextCursor! },
    now,
  );
  expect(second.athletes).toHaveLength(2);
  expect(second.nextCursor).toBeNull();
  const rows = [...first.athletes, ...second.athletes];
  expect(new Set(rows.map((r) => r.id)).size).toBe(12);
  expect(rows.find((r) => r.id === athletes[0]!.athleteId)?.items[0]).toMatchObject({
    resolvedLoadKg: 80,
    source: { value: 100, kind: "working" },
  });
  expect(rows.find((r) => r.id === athletes[1]!.athleteId)?.items[0]).toMatchObject({
    resolvedLoadKg: 35,
    source: null,
  });
  expect(rows.find((r) => r.id === athletes[2]!.athleteId)?.items[0]).toMatchObject({
    resolvedLoadKg: null,
    source: null,
  });
  expect(p.interpret).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(p.interpret.mock.calls[0]![0])).not.toContain("valueKg");
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
  expect(await prisma.aiPlannerOperation.count({ where: { organizationId: a.organizationId } })).toBe(1);
  const large = structuredClone(session);
  large.overrides = [];
  large.draft.blocks = Array.from({ length: 12 }, (_, b) => ({
    ref: `large-b${b}`,
    name: "Bloc",
    variant: "club" as const,
    items: Array.from({ length: 60 }, (_, i) => ({
      ref: `large-b${b}-i${i}`,
      exerciseId: a.exercise.id,
      prescription: { sets: 3, reps: 4, load: { type: "kg" as const, value: 40 }, notes: "n".repeat(500) },
    })),
  }));
  const bounded = await previewPlannerLoads(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    { expectedVersion: created.version, session: large },
    now,
  );
  expect(bounded.athletes).toHaveLength(2);
  expect(bounded.offset).toBe(0);
  expect(bounded.athletes.flatMap((athlete) => athlete.items)).toHaveLength(1440);
  expect(JSON.stringify(bounded).length).toBeLessThan(3 * 1024 * 1024);
  const late = await addAthlete(a.organizationId, a.groupId, "Arrivée tardive", { joinedAt: new Date("2030-06-04") });
  const same = await previewPlannerLoads(a.owner.userId, a.organizationId, a.input.id, args, now);
  expect(same.athleteCount).toBe(12);
  await expect(
    previewPlannerLoads(a.owner.userId, a.organizationId, a.input.id, { ...args, afterAthleteId: late.athleteId }, now),
  ).rejects.toMatchObject({ code: "invalid" });
});

it("refuse un aperçu d'un autre auteur et une adaptation d'athlète hors destinataires, y compris à la confirmation", async () => {
  const a = await setup();
  const outside = await addAthlete(a.organizationId, null, "Hors destinataires");
  const colleague = await addStaff(a.organizationId, "Autre coach", "coach", [a.groupId]);
  const created = await a.create(),
    review = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now);
  const session = review.sessions[0]!;
  const missingRef = structuredClone(session);
  delete missingRef.draft.blocks[0]!.items[0]!.ref;
  await expect(
    previewPlannerLoads(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: created.version, session: missingRef },
      now,
    ),
  ).rejects.toMatchObject({ code: "planner_proposal_conflict" });
  const unrelatedReference = structuredClone(session);
  unrelatedReference.draft.blocks[0]!.items[0]!.prescription.load = {
    type: "pct_1rm",
    value: 80,
    test: "unrelated_legacy_max",
  };
  await expect(
    previewPlannerLoads(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: created.version, session: unrelatedReference },
      now,
    ),
  ).rejects.toMatchObject({ code: "planner_proposal_conflict" });
  await expect(
    previewPlannerLoads(
      colleague.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: created.version, session },
      now,
    ),
  ).rejects.toMatchObject({ code: "forbidden" });
  session.overrides = [
    {
      athleteId: outside.athleteId,
      itemRef: session.draft.blocks[0]!.items[0]!.ref!,
      prescription: { load: { type: "kg", value: 20 } },
    },
  ];
  await expect(
    previewPlannerLoads(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: created.version, session },
      now,
    ),
  ).rejects.toMatchObject({ code: "forbidden" });
  await expect(
    confirmPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { expectedVersion: created.version, confirmed: true, sessions: [session] },
      now,
    ),
  ).rejects.toMatchObject({ code: "forbidden" });
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});

it("la suppression du compte retire ses textes et la confirmation ne prolonge pas une demande déjà ancienne", async () => {
  const a = await setup(),
    coach = await addStaff(a.organizationId, "CréateurIA", "coach", [a.groupId]);
  const input = {
    ...a.input,
    id: randomUUID(),
    requestedAt: new Date(now.getTime() - 7 * 86400000 + 60000).toISOString(),
  };
  const created = await createPlannerProposal(coach.userId, a.organizationId, input, { provider: provider(), clock });
  const review = await preparePlannerDrafts(coach.userId, a.organizationId, input.id, created.version, now);
  await confirmPlannerProposal(
    coach.userId,
    a.organizationId,
    input.id,
    { expectedVersion: review.version, confirmed: true, sessions: review.sessions },
    now,
  );
  expect((await prisma.aiPlannerProposal.findUniqueOrThrow({ where: { id: input.id } })).expiresAt.toISOString()).toBe(
    new Date(now.getTime() + 60000).toISOString(),
  );
  await prisma.user.delete({ where: { id: coach.userId } });
  expect(await prisma.aiPlannerProposal.count({ where: { id: input.id } })).toBe(0);
});

it("le prestataire factice des parcours natifs n'existe jamais sur Vercel, et sa proposition passe la validation", async () => {
  expect(fakePlannerEnabled({ AI_PLANNER_FAKE_PROVIDER: "true" } as never)).toBe(true);
  expect(fakePlannerEnabled({ AI_PLANNER_FAKE_PROVIDER: "true", VERCEL: "1" } as never)).toBe(false);
  expect(fakePlannerEnabled({} as never)).toBe(false);
  const a = await setup();
  // Les contrôles du serveur valent aussi pour le prestataire simulé : sans jour dans la consigne, seule une
  // période d'un jour donne la date.
  const result = await createPlannerProposal(a.owner.userId, a.organizationId, oneDay(a.input), {
    provider: fakePlannerProvider(),
    clock,
  });
  expect(result).toMatchObject({ state: "proposal" });
  expect(result.interpretation?.sessions).toMatchObject([{ date: "2030-06-03", targetTokens: ["group_1"] }]);
  // Une proposition reste privée : aucune séance n'est écrite avant la confirmation du coach.
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});

it("le parcours natif factice attend la création puis réutilise exactement la fiche privée", async () => {
  const a = await setup();
  const movement = "Mouvement natif de recette 123456";
  const input = { ...oneDay(a.input), text: `${movement}, trois séries de huit, repos 90 secondes` };
  const dependencies = { provider: fakePlannerProvider(), clock };
  const pending = await createPlannerProposal(a.owner.userId, a.organizationId, input, dependencies);
  expect(pending.state).toBe("clarification");
  // L'app installée ne déclare pas `slots` : l'emplacement à compléter lui revient en question nommée.
  expect(pending.interpretation?.questions).toMatchObject([{ id: "slot_1", exerciseName: movement }]);
  const linked = await resolvePlannerExercise(
    a.owner.userId,
    a.organizationId,
    pending.id,
    {
      operationId: randomUUID(),
      expectedVersion: pending.version,
      questionId: "slot_1",
      requestedName: movement,
      choice: {
        kind: "create",
        reviewed: true,
        exercise: {
          name: movement,
          category: "strength",
          tags: [],
          cues: ["Appuis stables"],
          defaultPrescription: {},
          strengthLoadKind: "bodyweight",
        },
      },
    },
    now,
  );
  const resumed = await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    pending.id,
    {
      operationId: randomUUID(),
      expectedVersion: linked.version,
      text: "Trois séries de huit, repos 90 secondes.",
      reviewed: true,
    },
    dependencies,
  );
  expect(resumed.state).toBe("proposal");
  const draft = await preparePlannerDrafts(a.owner.userId, a.organizationId, pending.id, resumed.version, now);
  expect(JSON.stringify(draft.sessions)).toContain(linked.exerciseResolutions![0]!.exerciseId);
  expect(await prisma.scheduledSession.count({ where: { organizationId: a.organizationId } })).toBe(0);
});

it("rattache une création privée une seule fois et reprend la proposition sans perdre ses réponses", async () => {
  const a = await setup();
  const pending = await a.create(
    provider(() => ({
      ...clarification(),
      questions: [
        { id: "unknown", field: "exercise", exerciseName: "Bond maison", question: "Quel mouvement ?", options: [] },
      ],
    })),
  );
  const before = await prisma.exercise.count({ where: { organizationId: a.organizationId } });
  const choice = {
    operationId: randomUUID(),
    expectedVersion: pending.version,
    questionId: "unknown",
    requestedName: "Bond maison",
    choice: {
      kind: "create" as const,
      reviewed: true as const,
      exercise: {
        name: "Bond maison",
        category: "plyo" as const,
        tags: [],
        cues: ["Atterrir avec contrôle"],
        defaultPrescription: {},
        strengthLoadKind: "bodyweight" as const,
      },
    },
  };
  const [first, replay] = await Promise.all([
    resolvePlannerExercise(a.owner.userId, a.organizationId, pending.id, choice, now),
    resolvePlannerExercise(a.owner.userId, a.organizationId, pending.id, choice, now),
  ]);
  expect(first.exerciseResolutions).toEqual(replay.exerciseResolutions);
  expect(await prisma.exercise.count({ where: { organizationId: a.organizationId } })).toBe(before + 1);
  const exerciseId = first.exerciseResolutions![0]!.exerciseId;
  expect(await prisma.exercise.findUnique({ where: { id: exerciseId } })).toMatchObject({
    organizationId: a.organizationId,
    catalogKey: null,
    createdBy: a.owner.userId,
  });
  const next = provider((context) => {
    expect(context.exercises.some((e) => e.name === "Bond maison")).toBe(true);
    return clarification();
  });
  const resumed = await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    pending.id,
    {
      operationId: randomUUID(),
      expectedVersion: first.version,
      text: "Utilise la fiche choisie, récupération 60 secondes.",
      reviewed: true,
    },
    { provider: next, clock },
  );
  expect(resumed.messages[0]).toBe(a.input.text);
  expect(resumed.messages.at(-1)).toContain("récupération 60 secondes");
  await expect(
    resolvePlannerExercise(
      a.owner.userId,
      a.organizationId,
      pending.id,
      { ...choice, requestedName: "Autre geste" },
      now,
    ),
  ).rejects.toMatchObject({ status: 409 });
});

it("ne rattache jamais un exercice d’un autre espace ou une question qui n’existe pas", async () => {
  const a = await setup(),
    b = await setup();
  const pending = await a.create(
    provider(() => ({
      ...clarification(),
      questions: [
        { id: "unknown", field: "exercise", exerciseName: "Bond maison", question: "Quel mouvement ?", options: [] },
      ],
    })),
  );
  const input = {
    operationId: randomUUID(),
    expectedVersion: pending.version,
    questionId: "unknown",
    requestedName: "Bond maison",
    choice: { kind: "existing" as const, exerciseId: b.exercise.id },
  };
  await expect(resolvePlannerExercise(a.owner.userId, a.organizationId, pending.id, input, now)).rejects.toMatchObject({
    status: 404,
  });
  await expect(
    resolvePlannerExercise(
      a.owner.userId,
      a.organizationId,
      pending.id,
      { ...input, questionId: "missing", choice: { kind: "existing", exerciseId: a.exercise.id } },
      now,
    ),
  ).rejects.toMatchObject({ status: 409 });
  await expect(resolvePlannerExercise(b.owner.userId, a.organizationId, pending.id, input, now)).rejects.toMatchObject({
    status: 403,
  });
});

it("donne aux étapes toute la bibliothèque, sans coupe, au-delà de 500 exercices", async () => {
  const a = await setup();
  await prisma.exercise.createMany({
    data: Array.from({ length: 550 }, (_, i) => ({
      organizationId: a.organizationId,
      name: `Mouvement privé ${i}`,
      category: "strength" as const,
    })),
  });
  const special = await prisma.exercise.create({
    data: {
      organizationId: a.organizationId,
      name: "Épaulé suspendu personnel",
      aliases: ["Mon hang clean"],
      category: "strength",
    },
  });
  const p = provider(() => clarification());
  await a.create(p, {
    ...a.input,
    selection: { ...a.input.selection, exerciseIds: [] },
    text: "Lundi mon hang clean, 4 séries de 5, 40 kg, repos 90 secondes.",
  });
  const library = p.interpret.mock.calls[0]![0].exercises;
  // Les 550 fiches privées, la fiche citée et le catalogue commun : rien n'est écarté par un tri sur les mots.
  expect(library.length).toBeGreaterThan(551);
  expect(library.filter((exercise) => exercise.name.startsWith("Mouvement privé "))).toHaveLength(550);
  expect(library.some((exercise) => exercise.name === special.name)).toBe(true);
  expect(new Set(library.map((exercise) => exercise.token)).size).toBe(library.length);
});

it("réutilise un identifiant de question dans un nouveau tour sans réutiliser l'ancien choix", async () => {
  const a = await setup();
  const question = (name: string) => ({
    ...clarification(),
    questions: [
      { id: "unknown", field: "exercise" as const, exerciseName: name, question: "Quel mouvement ?", options: [] },
    ],
  });
  const pending = await a.create(provider(() => question("Premier geste")));
  const first = await resolvePlannerExercise(
    a.owner.userId,
    a.organizationId,
    pending.id,
    {
      operationId: randomUUID(),
      expectedVersion: pending.version,
      questionId: "unknown",
      requestedName: "Premier geste",
      choice: { kind: "existing", exerciseId: a.exercise.id },
    },
    now,
  );
  const next = await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    pending.id,
    { operationId: randomUUID(), expectedVersion: first.version, text: "Puis un deuxième geste", reviewed: true },
    { provider: provider(() => question("Deuxième geste")), clock },
  );
  expect(next.exerciseResolutions).toEqual([]);
  const resolved = await resolvePlannerExercise(
    a.owner.userId,
    a.organizationId,
    pending.id,
    {
      operationId: randomUUID(),
      expectedVersion: next.version,
      questionId: "unknown",
      requestedName: "Deuxième geste",
      choice: { kind: "existing", exerciseId: a.exercise.id },
    },
    now,
  );
  expect(resolved.exerciseResolutions).toHaveLength(1);
});

it("conserve les occurrences du circuit dans les charges et accepte une adaptation du deuxième tour seulement", async () => {
  const a = await setup();
  await addAthlete(a.organizationId, a.groupId, "Circuit");
  const created = await a.create(
    provider((context) => {
      const result = proposal(context);
      const block = result.sessions[0]!.blocks[0]!;
      block.items[0]!.ref = "squat";
      block.items[0]!.prescription.sets = 1;
      block.sequence = [
        {
          kind: "repeat",
          ref: "rounds",
          name: "Circuit",
          rounds: 2,
          restBetweenRoundsS: 60,
          children: [{ kind: "exercise", itemRef: "squat" }],
        },
      ];
      return result;
    }),
  );
  const reviewed = await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now);
  const session = reviewed.sessions[0]!;
  const args = { expectedVersion: created.version, session };
  const loads = await previewPlannerLoads(a.owner.userId, a.organizationId, a.input.id, args, now);
  const athlete = loads.athletes[0]!;
  expect(athlete.items).toHaveLength(2);
  expect(athlete.items[0]!.ref).not.toBe(athlete.items[1]!.ref);
  session.overrides = [
    { athleteId: athlete.id, itemRef: athlete.items[1]!.ref, prescription: { load: { type: "kg", value: 30 } } },
  ];
  const adapted = await previewPlannerLoads(a.owner.userId, a.organizationId, a.input.id, args, now);
  expect(adapted.athletes[0]!.items.map((i) => i.resolvedLoadKg)).toEqual([40, 30]);
  const result = await confirmPlannerProposal(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    { expectedVersion: created.version, confirmed: true, sessions: [session] },
    now,
  );
  expect(result.sessions).toHaveLength(1);
});
it.each([true, false])(
  "soumet les nouvelles doses à une décision versionnée entre appareils, appliquer %s",
  async (apply) => {
    const a = await setup(),
      args = [a.owner.userId, a.organizationId, a.input.id] as const;
    const initial = await a.create(provider());
    const modified = provider((ctx) => {
      const value = proposal(ctx);
      value.sessions[0]!.blocks[0]!.items[0]!.prescription.reps = 11;
      return value;
    });
    const pending = await clarifyPlannerProposal(
      ...args,
      {
        expectedVersion: initial.version,
        operationId: randomUUID(),
        text: "Onze répétitions",
        reviewed: true,
        adjustmentReview: { keep: [] },
      },
      { provider: modified, clock },
    );
    const fresh = await getPlannerProposal(...args, now);
    expect(fresh.adjustmentPreview?.[0]?.after.join(" ")).toContain("11 rép.");
    expect(fresh.interpretation?.sessions[0]?.blocks[0]?.items[0]?.prescription.reps).toBe(4);
    const review = await preparePlannerDrafts(...args, pending.version, now);
    await expect(
      confirmPlannerProposal(
        ...args,
        { expectedVersion: pending.version, confirmed: true, sessions: review.sessions },
        now,
      ),
    ).rejects.toMatchObject({ status: 409 });
    const chosen = await decidePlannerAdjustment(...args, { expectedVersion: pending.version, apply }, now);
    expect(chosen.adjustmentPreview).toBeUndefined();
    expect(chosen.interpretation?.sessions[0]?.blocks[0]?.items[0]?.prescription.reps).toBe(apply ? 11 : 4);
    await expect(
      decidePlannerAdjustment(...args, { expectedVersion: pending.version, apply: !apply }, now),
    ).rejects.toMatchObject({ status: 409 });
    // Refusé, l'ajustement quitte l'historique : l'appel suivant ne le renvoie pas au modèle.
    expect(chosen.messages.some((message) => message.includes("Onze répétitions"))).toBe(apply);
    expect(chosen.adjustmentCount).toBe(1);
    const next = provider();
    await clarifyPlannerProposal(
      ...args,
      { expectedVersion: chosen.version, operationId: randomUUID(), text: "Repos plus long", reviewed: true },
      { provider: next, clock },
    );
    expect(JSON.stringify(next.interpret.mock.calls[0]![0]).includes("Onze répétitions")).toBe(apply);
  },
);
it("conserve le bloc protégé quand le prestataire le modifie", async () => {
  const a = await setup(),
    args = [a.owner.userId, a.organizationId, a.input.id] as const,
    initial = await a.create(provider());
  const modified = provider((ctx) => {
    const value = proposal(ctx);
    value.sessions[0]!.blocks[0]!.items[0]!.prescription.reps = 17;
    return value;
  });
  const pending = await clarifyPlannerProposal(
    ...args,
    {
      expectedVersion: initial.version,
      operationId: randomUUID(),
      text: "Garde ce bloc",
      reviewed: true,
      adjustmentReview: { keep: [{ session: 0, block: 0 }] },
    },
    { provider: modified, clock },
  );
  expect(pending.adjustmentPreview).toEqual([]);
  const applied = await decidePlannerAdjustment(...args, { expectedVersion: pending.version, apply: true }, now);
  expect(applied.interpretation?.sessions[0]?.blocks[0]?.items[0]?.prescription.reps).toBe(4);
});
it("ajuste une proposition sans quota supplémentaire, avec la consigne du coach en tête", async () => {
  const a = await setup(),
    p = provider();
  const created = await a.create(p);
  expect(created.state).toBe("proposal");
  const adjusted = await clarifyPlannerProposal(
    a.owner.userId,
    a.organizationId,
    a.input.id,
    { operationId: randomUUID(), expectedVersion: created.version, text: "Repos de trois minutes.", reviewed: true },
    { provider: p, clock },
  );
  // Les ajustements ont leur propre compteur : les précisions restent toutes disponibles.
  expect(adjusted).toMatchObject({ state: "proposal", clarificationCount: 0, adjustmentCount: 1 });
  const sent = p.interpret.mock.calls[1]![0];
  expect(sent.instructions.at(-1)).toBe("Ajustement du coach : Repos de trois minutes.");
  // La proposition précédente part avec la demande : le modèle la modifie, il n'en refait pas une autre.
  expect(sent.previous?.sessions[0]).toMatchObject({
    date: "2030-06-03",
    targetTokens: ["group_1"],
    session: {
      blocks: [{ content: [{ kind: "exercise", exerciseToken: "exercise_1", prescription: { sets: 3, reps: 4 } }] }],
    },
  });
  expect(JSON.stringify(sent.previous)).not.toContain("Vitesse (A)");
  expect(
    await prisma.aiPlannerQuota.findUniqueOrThrow({
      where: { organizationId_month: { organizationId: a.organizationId, month: "2030-06" } },
    }),
  ).toMatchObject({ usedProposals: 1, reservedProposals: 0 });
});
it("borne les ajustements à cinq, sans toucher aux précisions, et garde six messages lisibles par les anciens clients", async () => {
  const a = await setup(),
    p = provider();
  let current = await a.create(p);
  for (let index = 1; index <= 5; index++) {
    current = await clarifyPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { operationId: randomUUID(), expectedVersion: current.version, text: `Ajustement ${index}.`, reviewed: true },
      { provider: p, clock },
    );
    expect(current).toMatchObject({ adjustmentCount: index, clarificationCount: 0 });
  }
  expect(current.messages).toHaveLength(6);
  expect(current.messages[0]).toBe(a.input.text);
  await expect(
    clarifyPlannerProposal(
      a.owner.userId,
      a.organizationId,
      a.input.id,
      { operationId: randomUUID(), expectedVersion: current.version, text: "Encore un.", reviewed: true },
      { provider: p, clock },
    ),
  ).rejects.toMatchObject({ status: 409 });
});
it("prépare des brouillons avec séries détaillées, autonomie et points à vérifier, sans les montrer aux anciens clients", async () => {
  const a = await setup();
  const second = await prisma.exercise.findFirstOrThrow({
    where: { organizationId: a.organizationId, id: { not: a.exercise.id } },
  });
  const p = provider((context) => {
    const result = proposal(context) as PlannerRichInterpretation;
    const item = result.sessions[0]!.blocks[0]!.items[0]!;
    item.prescription = {
      ...item.prescription,
      setPlan: [
        { reps: 4, load: { type: "kg", value: 40 }, warmup: true },
        { reps: 2, load: { type: "kg", value: 40 }, warmup: false },
      ],
    };
    item.autonomous = {
      exerciseToken: context.exercises.find((e) => e.token !== item.exerciseToken)!.token,
      prescription: { ...item.prescription, setPlan: null, load: null },
    };
    result.sessions[0]!.warnings = [
      { code: "approximate_exercise", field: "exercise", block: 0, item: 0, detail: "group_1" },
      { code: "habit_rest", field: "rest", block: null, item: null, detail: null },
    ];
    return result;
  });
  const input = { ...a.input, selection: { ...a.input.selection, exerciseIds: [a.exercise.id, second.id] } };
  const created = await a.create(p, input);
  // La réponse de l'API reste lisible par une application installée : ni détail des séries, ni autonomie.
  expect(plannerInterpretation.safeParse(created.interpretation).success).toBe(true);
  expect(JSON.stringify(created.interpretation)).not.toContain("setPlan");
  const prepared = plannerDraftsResponse.parse(
    await preparePlannerDrafts(a.owner.userId, a.organizationId, a.input.id, created.version, now),
  );
  const block = prepared.sessions[0]!.draft.blocks[0]!;
  expect(block.variant).toBe("both");
  expect(block.items[0]!.prescription).toMatchObject({ sets: 2, reps: 2, setPlan: [{ warmup: true }, { reps: 2 }] });
  expect(block.items[0]!.autonomous).toMatchObject({ exerciseId: expect.any(String) });
  expect(prepared.warnings![0]).toEqual([
    { code: "approximate_exercise", field: "exercise", itemRef: block.items[0]!.ref, detail: "Vitesse (A)" },
    { code: "habit_rest", field: "rest", itemRef: null, detail: null },
  ]);
});
it("en mode « Proposer », l'heure demandée arrive sur le brouillon sans passer par le modèle", async () => {
  const a = await setup();
  const exercise = await prisma.exercise.create({
    data: {
      name: "Mouvement approuvé horaire",
      classification: { movement: "squat", equipment: [] },
      category: "strength",
      catalogKey: `test-${randomUUID()}`,
      guide: { technicalReview: "approved" },
    },
  });
  try {
    const p = provider((context) => {
      expect(context.startTime).toBe("07:15");
      expect(JSON.stringify(context)).not.toContain(a.input.text);
      const result = proposal({ ...context, exercises: context.exercises.filter((e) => e.name === exercise.name) });
      result.sessions[0]!.blocks[0]!.items[0]!.prescription.load = null;
      result.sessions[0]!.date = context.brief!.date;
      result.sessions[0]!.durationMin = 30;
      return result;
    });
    const created = await a.create(p, {
      ...a.input,
      id: randomUUID(),
      text: "Force générale",
      startTime: "07:15",
      selection: {
        ...a.input.selection,
        mode: "propose",
        exerciseIds: [],
        brief: { objective: "Force générale", date: "2030-06-04", durationMin: 40, level: "beginner", equipment: [] },
      },
    });
    expect(created.state).toBe("proposal");
    const prepared = await preparePlannerDrafts(a.owner.userId, a.organizationId, created.id, created.version, now);
    expect(prepared.sessions[0]).toMatchObject({ date: "2030-06-04", startTime: "07:15" });
  } finally {
    await prisma.exercise.delete({ where: { id: exercise.id } });
  }
});
it("donne au modèle le profil de l'espace, les séances voisines et la couverture des références, jamais une donnée de santé", async () => {
  const a = await setup();
  await prisma.organization.update({
    where: { id: a.organizationId },
    data: {
      progressionEnabled: true,
      disciplines: ["sprint"],
      trainingObjectives: ["speed"],
      availableEquipment: ["cones", "track"],
    },
  });
  await prisma.exercise.update({ where: { id: a.exercise.id }, data: { strengthLoadKind: "external_total" } });
  const athletes = [
    await addAthlete(a.organizationId, a.groupId, "Léa"),
    await addAthlete(a.organizationId, a.groupId, "Malik"),
  ];
  for (const athlete of athletes)
    await selectStrengthReference(a.owner.userId, a.organizationId, athlete.athleteId, a.exercise.id, {
      source: "working",
      valueKg: 100,
    });
  const neighbour = await prisma.scheduledSession.create({
    data: {
      organizationId: a.organizationId,
      createdBy: a.owner.userId,
      date: new Date("2030-06-01T00:00:00Z"),
      title: "Séance privée de Léa",
      type: "strength",
      draft: {
        title: "Séance privée de Léa",
        type: "strength",
        durationMin: 45,
        coachNote: "Note privée du coach",
        blocks: [
          {
            name: "Force",
            variant: "club",
            items: [
              {
                exerciseId: a.exercise.id,
                prescription: { sets: 4, reps: 5, load: { type: "kg", value: 50 }, notes: "genou douloureux" },
              },
            ],
          },
        ],
      },
      assignments: { create: { targetType: "group", targetId: a.groupId } },
    },
  });
  await prisma.sessionLog.create({
    data: {
      scheduledSessionId: neighbour.id,
      athleteId: athletes[0]!.athleteId,
      status: "done",
      rpe: 9,
      comment: "douleur derrière la cuisse",
      pain: { zone: "ischio", level: 6 },
    },
  });
  const p = provider();
  await a.create(p);
  const sent = p.interpret.mock.calls[0]![0];
  expect(sent.space).toEqual({ disciplines: ["sprint"], objectives: ["speed"], equipment: ["cones", "track"] });
  expect(sent.neighbours).toEqual([
    {
      date: "2030-06-01",
      type: "strength",
      targetTokens: ["group_1"],
      exercises: [
        {
          exerciseToken: "exercise_1",
          sets: 4,
          reps: 5,
          distanceM: null,
          durationS: null,
          load: { type: "kg", value: 50 },
        },
      ],
    },
  ]);
  expect(sent.strength).toEqual([{ exerciseToken: "exercise_1", coverage: "all" }]);
  // Ce qui part chez OpenAI : ni titre, ni note, ni ressenti, ni douleur, ni maximum, ni prénom.
  const payload = JSON.stringify(sent);
  for (const secret of [
    "Séance privée",
    "Note privée",
    "genou douloureux",
    "douleur",
    "ischio",
    "rpe",
    "100",
    "Léa",
    "Malik",
  ])
    expect(payload).not.toContain(secret);
  // Une référence manquante pour un seul destinataire ferme le pourcentage : couverture partielle.
  await prisma.strengthReference.deleteMany({ where: { athleteId: athletes[1]!.athleteId } });
  const partial = provider();
  await a.create(partial, { ...a.input, id: randomUUID() });
  expect(partial.interpret.mock.calls[0]![0].strength).toEqual([{ exerciseToken: "exercise_1", coverage: "some" }]);
});
it("diffuse un événement par étape, le résumé puis le plan, puis la proposition enregistrée, même sans écran", async () => {
  const a = await setup();
  const response = plannerEventStream((hooks) =>
    createPlannerProposal(a.owner.userId, a.organizationId, oneDay(a.input), {
      ...hooks,
      provider: fakePlannerProvider(),
      clock,
    }),
  );
  const events = (await response.text())
    .split("\n\n")
    .filter(Boolean)
    .map((chunk) =>
      plannerStreamEvent.parse({
        event: /^event: (.+)$/m.exec(chunk)![1],
        data: JSON.parse(/^data: (.+)$/m.exec(chunk)![1]!),
      }),
    );
  // Les quatre étapes dans l'ordre, puis le résultat.
  const order = events.map((e) => e.event).filter((event, index, all) => all.indexOf(event) === index);
  expect(order).toEqual(["understanding", "matching", "composing", "checking", "result"]);
  // « Ce que j'ai compris » arrive pendant qu'il s'écrit, puis complet.
  const understood = events.flatMap((e) => (e.event === "understanding" ? [e.data] : []));
  expect(understood[0]).toEqual({ summary: null, done: false });
  expect(understood.at(-1)).toMatchObject({ done: true, summary: "Tu décris une séance de 1 exercice." });
  expect(events.flatMap((e) => (e.event === "matching" ? [e.data] : [])).at(-1)).toMatchObject({
    done: true,
    movements: [{ name: a.exercise.name }],
  });
  const plans = events.flatMap((e) => (e.event === "composing" ? [e.data] : []));
  expect(plans.length).toBeGreaterThan(0);
  expect(plans.at(-1)!.lines).toContainEqual({ kind: "exercise", label: a.exercise.name });
  expect(JSON.stringify(plans)).not.toContain("exercise_1");
  expect(events.flatMap((e) => (e.event === "checking" ? [e.data] : [])).at(-1)).toEqual({ repairs: 0, done: true });
  expect(events.at(-1)).toMatchObject({ event: "result", data: { id: a.input.id, state: "proposal" } });
  // Un écran fermé dès l'envoi : la génération va jusqu'au bout et se relit ensuite.
  const second = { ...oneDay(a.input), id: randomUUID() };
  const closed = plannerEventStream((hooks) =>
    createPlannerProposal(a.owner.userId, a.organizationId, second, {
      ...hooks,
      provider: fakePlannerProvider(),
      clock,
    }),
  );
  await closed.body!.cancel();
  await vi.waitFor(
    async () =>
      expect(await getPlannerProposal(a.owner.userId, a.organizationId, second.id, now)).toMatchObject({
        state: "proposal",
      }),
    { timeout: 10000 },
  );
});
it("ce qui est proposé ne garde un % 1RM que si chaque destinataire a sa référence, quel que soit le prestataire", async () => {
  const a = await setup();
  await prisma.organization.update({ where: { id: a.organizationId }, data: { progressionEnabled: true } });
  const exercise = await prisma.exercise.create({
    data: {
      name: "Squat approuvé chargé",
      classification: { movement: "squat", equipment: [] },
      category: "strength",
      strengthLoadKind: "external_total",
      catalogKey: `test-${randomUUID()}`,
      guide: { technicalReview: "approved" },
    },
  });
  try {
    const athletes = [
      await addAthlete(a.organizationId, a.groupId, "Pourcent Un"),
      await addAthlete(a.organizationId, a.groupId, "Pourcent Deux"),
    ];
    await selectStrengthReference(a.owner.userId, a.organizationId, athletes[0]!.athleteId, exercise.id, {
      source: "working",
      valueKg: 100,
    });
    // Le prestataire simulé propose la fiche nommée avec le pourcentage dit ; ce sont les règles du serveur,
    // les mêmes pour tout prestataire, qui le retirent ou le gardent.
    const percent = fakePlannerProvider();
    const input = (id: string) => ({
      ...a.input,
      id,
      text: "Squat approuvé chargé à 80 % du maximum",
      selection: {
        ...a.input.selection,
        period: { from: "2030-06-04", to: "2030-06-04" },
        mode: "propose" as const,
        exerciseIds: [],
        brief: {
          objective: "Squat approuvé chargé à 80 % du maximum",
          date: "2030-06-04",
          durationMin: 40,
          level: "advanced" as const,
          equipment: [],
        },
      },
    });
    const partial = await a.create(percent, input(randomUUID()));
    expect(partial.state).toBe("proposal");
    expect(partial.interpretation!.sessions[0]!.blocks[0]!.items[0]!.prescription.load).toBeNull();
    await selectStrengthReference(a.owner.userId, a.organizationId, athletes[1]!.athleteId, exercise.id, {
      source: "working",
      valueKg: 90,
    });
    const full = await a.create(percent, input(randomUUID()));
    expect(full.interpretation!.sessions[0]!.blocks[0]!.items[0]!.prescription.load).toEqual({
      type: "pct_1rm",
      value: 80,
    });
  } finally {
    await prisma.strengthReference.deleteMany({ where: { exerciseId: exercise.id } });
    await prisma.exercise.delete({ where: { id: exercise.id } });
  }
});
