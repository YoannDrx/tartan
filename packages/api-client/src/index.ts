import {
  exerciseList,
  exerciseSearchResult,
  checkInResult,
  filmingNote,
  type FilmingNote,
  exerciseSheet,
  quickExerciseResult,
  type QuickExerciseInput,
  notificationsPage,
  publishSessionsResult,
  publishSessionResult,
  releasesResponse,
  releaseStatus,
  type AbsenceReason,
  type PublishSessionsInput,
} from "@tartan/contracts";
import {
  plannerTranscriptionResponse,
  plannerLoadsPreview,
  type PreviewPlannerLoadsInput,
  plannerProposalResponse,
  plannerProposalList,
  type PlannerProposalListQuery,
  plannerDraftsResponse,
  plannerConfirmationResult,
  plannerUsageResponse,
  plannerAliasList,
  plannerAliasRemoved,
  type CreatePlannerProposalInput,
  type ResolvePlannerExerciseInput,
  type ClarifyPlannerProposalInput,
  type ConfirmPlannerProposalInput,
  trainingAnalysisContext,
  trainingAnalysisResponse,
  type TrainingAnalysisQuery,
  trainingPhaseList,
  phasePlanningResponse,
  type PhasePlanningQuery,
  trainingPhaseContext,
  trainingPhaseWriteResult,
  type TrainingPhaseQuery,
  type SaveTrainingPhaseInput,
  performanceWriteResult,
  type PerformanceInput,
  type UpdatePerformanceInput,
  acceptInvitationResponse,
  athleteExerciseIndex,
  athleteHistoryContext,
  exerciseHistoryResponse,
  type ExerciseHistoryQuery,
  organizationResponse,
  type OrganizationUpdateInput,
  spaceDeletionPreview,
  type SpaceDeletionInput,
  type CreateOrganizationInput,
  type AcceptInvitationInput,
  type AnnotationInput,
  announcementItem,
  type AnnouncementInput,
  sessionThreadView,
  athleteSessionDetail,
  athleteToday,
  calendarResponse,
  commentItem,
  type CommentEntity,
  type CommentInput,
  type CreateInvitationInput,
  type CreateVideoInput,
  videoPage,
  type VideoSummary,
  createVideoResponse,
  coachAlert,
  exerciseSummary,
  invitationPreview,
  type JumpAttemptInput,
  meResponse,
  type CheckInInput,
  PreferencesInput,
  ProfileInput,
  type RollCallInput,
  type SessionLogInput,
  sessionLogResult,
  sessionSaveResult,
  prescriptionRefreshPreview,
  type ConfirmPrescriptionRefresh,
  sessionEditResponse,
  sessionBuilderContext,
  type SaveScheduledSessionInput,
  type DeleteSessionInput,
  type SessionDraft,
  strengthReferenceResponse,
  strengthMappingReportResponse,
  type LegacyStrengthMappingInput,
  type ChooseStrengthReference,
  type StrengthTestInput,
  trackingGrid,
  videoDetail,
  videoSummary,
} from "@tartan/contracts";
import {
  athleteWelcomeResponse,
  avatarFields,
  onboardingResponse,
  setPasswordResponse,
  signInMethodsResponse,
  type ChangePasswordInput,
  type OnboardingPatch,
  type SetPasswordInput,
} from "@tartan/contracts";
import {
  historyShareSummary,
  personalSpaceResponse,
  sharedHistoryResponse,
  signupOptionsResponse,
  type CreatePersonalSpaceInput,
  type HistoryShareInput,
} from "@tartan/contracts";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type ApiClientOptions = {
  baseUrl: string;
  // Le mobile fournit le cookie de session Better Auth stocké dans le trousseau.
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  fetch?: typeof fetch;
};

export type SessionThreadTarget = { orgId: string; sessionId: string; athleteId?: string; itemRef?: string };

export function sessionThreadPath(
  target: SessionThreadTarget,
  resource?: { messageId: string; action: "audio" | "transcript" },
) {
  const query = new URLSearchParams();
  if (target.itemRef !== undefined) query.set("itemRef", target.itemRef);
  if (target.athleteId !== undefined) query.set("athleteId", target.athleteId);
  const suffix = resource ? `/${encodeURIComponent(resource.messageId)}/${resource.action}` : "";
  return `/orgs/${encodeURIComponent(target.orgId)}/sessions/${encodeURIComponent(target.sessionId)}/thread${suffix}${query.size ? `?${query}` : ""}`;
}

const okResponse = z.object({ ok: z.literal(true) });

export const createApiClient = (options: ApiClientOptions) => {
  const doFetch = options.fetch ?? fetch;

  const request = async <T>(
    method: string,
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
    query?: Record<string, string | undefined>,
    signal?: AbortSignal,
  ): Promise<T> => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) if (value) params.set(key, value);
    const suffix = params.size ? `?${params.toString()}` : "";
    const multipart = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await doFetch(`${options.baseUrl}/api/v1${path}${suffix}`, {
      method,
      signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined && !multipart ? { "Content-Type": "application/json" } : {}),
        ...(await options.headers?.()),
      },
      body: multipart ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const error = json as { message?: string; code?: string } | null;
      throw new ApiError(res.status, error?.code, error?.message ?? "Erreur réseau");
    }
    return schema.parse(json);
  };

  return {
    transcribePlannerAudio: (orgId: string, body: FormData, signal?: AbortSignal) =>
      request("POST", `/orgs/${orgId}/planner/transcriptions`, plannerTranscriptionResponse, body, undefined, signal),
    plannerTranscription: (orgId: string, transcriptionId: string, signal?: AbortSignal) =>
      request(
        "GET",
        `/orgs/${orgId}/planner/transcriptions/${transcriptionId}`,
        plannerTranscriptionResponse,
        undefined,
        undefined,
        signal,
      ),
    plannerUsage: (orgId: string, signal?: AbortSignal) =>
      request("GET", `/orgs/${orgId}/planner/usage`, plannerUsageResponse, undefined, undefined, signal),
    plannerProposals: (orgId: string, query: PlannerProposalListQuery = {}, signal?: AbortSignal) =>
      request("GET", `/orgs/${orgId}/planner/proposals`, plannerProposalList, undefined, query, signal),
    createPlannerProposal: (orgId: string, body: CreatePlannerProposalInput, signal?: AbortSignal) =>
      request("POST", `/orgs/${orgId}/planner`, plannerProposalResponse, body, undefined, signal),
    resolvePlannerExercise: (
      orgId: string,
      proposalId: string,
      body: ResolvePlannerExerciseInput,
      signal?: AbortSignal,
    ) =>
      request(
        "POST",
        `/orgs/${orgId}/planner/proposals/${proposalId}/resolve-exercise`,
        plannerProposalResponse,
        body,
        undefined,
        signal,
      ),
    decidePlannerAdjustment: (orgId: string, proposalId: string, expectedVersion: number, apply: boolean) =>
      request("POST", `/orgs/${orgId}/planner/proposals/${proposalId}/adjustment`, plannerProposalResponse, {
        expectedVersion,
        apply,
      }),
    duplicatePlannerProposal: (orgId: string, sourceId: string, id: string, expectedVersion: number) =>
      request("POST", `/orgs/${orgId}/planner/proposals/${sourceId}/duplicate`, z.object({ id: z.uuid() }), {
        id,
        expectedVersion,
      }),
    removePlannerProposal: (orgId: string, proposalId: string, expectedVersion: number) =>
      request("DELETE", `/orgs/${orgId}/planner/proposals/${proposalId}`, okResponse, undefined, {
        expectedVersion: String(expectedVersion),
      }),
    savePlannerReview: (orgId: string, proposalId: string, body: Omit<ConfirmPlannerProposalInput, "confirmed">) =>
      request(
        "PATCH",
        `/orgs/${orgId}/planner/proposals/${proposalId}`,
        z.object({ version: z.number().int().positive() }),
        body,
      ),
    plannerProposal: (orgId: string, proposalId: string, signal?: AbortSignal) =>
      request(
        "GET",
        `/orgs/${orgId}/planner/proposals/${proposalId}`,
        plannerProposalResponse,
        undefined,
        undefined,
        signal,
      ),
    clarifyPlannerProposal: (
      orgId: string,
      proposalId: string,
      body: ClarifyPlannerProposalInput,
      signal?: AbortSignal,
    ) =>
      request(
        "POST",
        `/orgs/${orgId}/planner/proposals/${proposalId}/clarify`,
        plannerProposalResponse,
        body,
        undefined,
        signal,
      ),
    preparePlannerDrafts: (orgId: string, proposalId: string, expectedVersion: number, signal?: AbortSignal) =>
      request(
        "POST",
        `/orgs/${orgId}/planner/proposals/${proposalId}/prepare`,
        plannerDraftsResponse,
        {
          expectedVersion,
        },
        undefined,
        signal,
      ),
    confirmPlannerProposal: (
      orgId: string,
      proposalId: string,
      body: ConfirmPlannerProposalInput,
      signal?: AbortSignal,
    ) =>
      request(
        "POST",
        `/orgs/${orgId}/planner/proposals/${proposalId}/confirm`,
        plannerConfirmationResult,
        body,
        undefined,
        signal,
      ),
    previewPlannerLoads: (orgId: string, proposalId: string, body: PreviewPlannerLoadsInput, signal?: AbortSignal) =>
      request(
        "POST",
        `/orgs/${orgId}/planner/proposals/${proposalId}/preview`,
        plannerLoadsPreview,
        body,
        undefined,
        signal,
      ),
    // Les termes que l'espace a appris au planificateur, et le moyen d'en retirer un.
    plannerAliases: (orgId: string, signal?: AbortSignal) =>
      request("GET", `/orgs/${orgId}/planner/aliases`, plannerAliasList, undefined, undefined, signal),
    forgetPlannerAlias: (orgId: string, aliasId: string) =>
      request("DELETE", `/orgs/${orgId}/planner/aliases/${aliasId}`, plannerAliasRemoved),
    phasePlanning: (orgId: string, query: PhasePlanningQuery) =>
      request("POST", `/orgs/${orgId}/phases/planning`, phasePlanningResponse, query),
    trainingPhases: (orgId: string, query: TrainingPhaseQuery) =>
      request("GET", `/orgs/${orgId}/phases`, trainingPhaseList, undefined, query),
    trainingPhaseContext: (orgId: string) => request("GET", `/orgs/${orgId}/phases/context`, trainingPhaseContext),
    saveTrainingPhase: (orgId: string, body: SaveTrainingPhaseInput) =>
      request("POST", `/orgs/${orgId}/phases`, trainingPhaseWriteResult, body),
    setTrainingPhaseVisibility: (orgId: string, phaseId: string, expectedVersion: number, shared: boolean) =>
      request("PUT", `/orgs/${orgId}/phases/${phaseId}/visibility`, trainingPhaseWriteResult, {
        expectedVersion,
        shared,
      }),
    deleteTrainingPhase: (orgId: string, phaseId: string, expectedVersion: number) =>
      request("DELETE", `/orgs/${orgId}/phases/${phaseId}`, trainingPhaseWriteResult, undefined, {
        expectedVersion: String(expectedVersion),
      }),
    me: () => request("GET", "/me", meResponse),
    exportMyData: () => request("GET", "/me/export", z.any()),
    billing: (orgId: string) => request("GET", `/orgs/${orgId}/billing`, z.any()),
    trainingAnalysisContext: (orgId: string) =>
      request("GET", `/orgs/${orgId}/analysis/context`, trainingAnalysisContext),
    trainingAnalysis: (orgId: string, query: TrainingAnalysisQuery) =>
      request(
        "GET",
        `/orgs/${orgId}/analysis?${new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"))}`,
        trainingAnalysisResponse,
      ),
    athleteStats: (orgId: string, athleteId: string) =>
      request("GET", `/orgs/${orgId}/athletes/${athleteId}/stats`, z.any()),
    athleteHistoryExercises: (orgId: string, athleteId: string) =>
      request("GET", `/orgs/${orgId}/athletes/${athleteId}/exercise-history`, athleteExerciseIndex),
    athleteHistoryContext: (orgId: string, athleteId: string) =>
      request("GET", `/orgs/${orgId}/athletes/${athleteId}/exercise-history/context`, athleteHistoryContext),
    athleteExerciseHistory: (orgId: string, athleteId: string, exerciseId: string, query: ExerciseHistoryQuery) =>
      request(
        "GET",
        `/orgs/${orgId}/athletes/${athleteId}/exercise-history/${exerciseId}`,
        exerciseHistoryResponse,
        undefined,
        query,
      ),
    strengthMappings: (orgId: string) =>
      request("GET", `/orgs/${orgId}/strength-mappings`, strengthMappingReportResponse),
    confirmStrengthMapping: (orgId: string, body: LegacyStrengthMappingInput) =>
      request("POST", `/orgs/${orgId}/strength-mappings`, strengthMappingReportResponse, body),
    exerciseStrength: (orgId: string, athleteId: string, exerciseId: string) =>
      request("GET", `/orgs/${orgId}/athletes/${athleteId}/strength/${exerciseId}`, strengthReferenceResponse),
    selectStrengthReference: (orgId: string, athleteId: string, exerciseId: string, body: ChooseStrengthReference) =>
      request("PUT", `/orgs/${orgId}/athletes/${athleteId}/strength/${exerciseId}`, strengthReferenceResponse, body),
    addPerformance: (
      orgId: string,
      athleteId: string,
      body: Omit<PerformanceInput, "athleteId"> & { clientId: string },
    ) => request("POST", `/orgs/${orgId}/athletes/${athleteId}/performances`, performanceWriteResult, body),
    updatePerformance: (
      orgId: string,
      athleteId: string,
      performanceId: string,
      body: Omit<UpdatePerformanceInput, "id" | "athleteId">,
    ) =>
      request(
        "PUT",
        `/orgs/${orgId}/athletes/${athleteId}/performances/${performanceId}`,
        performanceWriteResult,
        body,
      ),
    deletePerformance: (orgId: string, athleteId: string, performanceId: string, expectedVersion: number) =>
      request(
        "DELETE",
        `/orgs/${orgId}/athletes/${athleteId}/performances/${performanceId}`,
        z.object({ athleteId: z.string() }),
        undefined,
        { expectedVersion: String(expectedVersion) },
      ),
    addStrengthTest: (orgId: string, athleteId: string, body: Omit<StrengthTestInput, "athleteId">) =>
      request("POST", `/orgs/${orgId}/athletes/${athleteId}/strength-tests`, z.object({ id: z.string() }), body),
    updateProfile: (body: ProfileInput) => request("PATCH", "/me", meResponse, body),
    updatePreferences: (body: PreferencesInput) => request("PATCH", "/me/preferences", meResponse, body),
    deleteAccount: () => request("DELETE", "/me", okResponse),
    // La photo de profil, déjà recadrée en carré sur le téléphone, dans le champ `file`.
    uploadAvatar: (body: FormData) => request("POST", "/me/avatar", meResponse, body),
    // Moyens de connexion du compte : lien, mot de passe, Google, Apple.
    signInMethods: () => request("GET", "/me/sign-in-methods", signInMethodsResponse),
    setPassword: (body: SetPasswordInput) => request("POST", "/me/password", setPasswordResponse, body),
    changePassword: (body: ChangePasswordInput) => request("PATCH", "/me/password", okResponse, body),
    requestPasswordConfirmation: () => request("POST", "/me/password/confirmation", okResponse),
    dismissPasswordPrompt: () => request("DELETE", "/me/password-prompt", okResponse),
    // Les premiers pas du membre connecté dans cet espace, gardés côté serveur pour tous ses appareils.
    onboarding: (orgId: string) => request("GET", `/orgs/${orgId}/onboarding`, onboardingResponse),
    updateOnboarding: (orgId: string, body: OnboardingPatch) =>
      request("PATCH", `/orgs/${orgId}/onboarding`, onboardingResponse, body),
    athleteWelcome: (orgId: string) => request("GET", `/orgs/${orgId}/athlete/welcome`, athleteWelcomeResponse),
    unregisterDevice: (pushToken: string) => request("DELETE", "/devices", okResponse, { pushToken }),
    registerDevice: (
      pushToken: string,
      platform: "ios" | "android" | "web",
      client: { appVersion?: string; updateId?: string | null; installationId?: string } = {},
    ) => request("POST", "/devices", okResponse, { pushToken, platform, ...client }),
    checkIn: (body: CheckInInput) => request("POST", "/client/check-in", checkInResult, body),
    notifications: (cursor?: string, filter?: "unread" | "read") =>
      request("GET", "/notifications", notificationsPage, undefined, { cursor, filter }),
    markNotificationsRead: (body: { ids?: string[]; all?: true }) =>
      request("POST", "/notifications/read", okResponse, body),
    releases: (platform: "web" | "ios" | "android") =>
      request("GET", "/releases", releasesResponse, undefined, { platform }),
    releaseStatus: (platform: "ios" | "android", version: string) =>
      request("GET", "/releases/status", releaseStatus, undefined, { platform, version }),
    markReleaseSeen: (releaseId: string) => request("POST", "/releases/seen", okResponse, { releaseId }),
    confirmAge: (birthDate: string) => request("POST", "/me/age", z.unknown(), { birthDate }),
    storeAppleAuthorization: (code: string) => request("POST", "/me/apple-authorization", z.unknown(), { code }),
    consents: () =>
      request("GET", "/consents", z.object({ health: z.boolean(), video: z.boolean(), terms: z.boolean() })),
    setConsent: (kind: "health" | "video" | "terms", granted: boolean) =>
      request("PUT", "/consents", z.object({ health: z.boolean(), video: z.boolean(), terms: z.boolean() }), {
        kind,
        granted,
      }),
    invitation: (token: string) => request("GET", `/invitations/${token}`, invitationPreview),
    acceptInvitation: (token: string, body: AcceptInvitationInput) =>
      request("POST", `/invitations/${token}/accept`, acceptInvitationResponse, body),
    organization: (orgId: string) => request("GET", `/orgs/${orgId}`, organizationResponse),
    updateOrganization: (orgId: string, body: OrganizationUpdateInput) =>
      request("PATCH", `/orgs/${orgId}`, organizationResponse, body),
    // Le propriétaire supprime son espace ; son compte et ses autres espaces restent.
    spaceDeletionPreview: (orgId: string) => request("GET", `/orgs/${orgId}/deletion`, spaceDeletionPreview),
    deleteSpace: (orgId: string, body: SpaceDeletionInput) =>
      request("POST", `/orgs/${orgId}/deletion`, okResponse, body),
    createOrganization: (body: CreateOrganizationInput) =>
      request("POST", "/orgs", z.object({ organizationId: z.string(), firstGroupId: z.string() }), body),
    // L'athlète autonome (lot AA3) : l'aiguillage lu sans session, son espace personnel, le partage de son historique.
    signupOptions: () => request("GET", "/signup-options", signupOptionsResponse),
    createPersonalSpace: (body: CreatePersonalSpaceInput) =>
      request("POST", "/me/personal-space", personalSpaceResponse, body),
    historyShares: () => request("GET", "/me/history-shares", z.array(historyShareSummary)),
    shareHistory: (body: HistoryShareInput) =>
      request("POST", "/me/history-shares", z.object({ share: historyShareSummary.nullable() }), body),
    revokeHistoryShare: (orgId: string) => request("DELETE", `/me/history-shares/${orgId}`, okResponse),
    sharedHistory: (orgId: string, athleteId: string) =>
      request(
        "GET",
        `/orgs/${orgId}/athletes/${athleteId}/shared-history`,
        z.object({ history: sharedHistoryResponse }),
      ),
    today: (orgId: string) => request("GET", `/orgs/${orgId}/athlete/today`, athleteToday),
    athleteCalendar: (orgId: string, from: string, to: string) =>
      request(
        "GET",
        `/orgs/${orgId}/athlete/calendar`,
        z.object({
          sessions: z.array(athleteSessionDetail.omit({ blocks: true, log: true })),
          competitions: z.array(
            z.object({ id: z.string(), name: z.string(), date: z.string(), location: z.string().nullable() }),
          ),
        }),
        undefined,
        { from, to },
      ),
    athleteFile: (orgId: string) => request("GET", `/orgs/${orgId}/athlete/file`, z.any()),
    session: (orgId: string, sessionId: string) =>
      request("GET", `/orgs/${orgId}/sessions/${sessionId}/me`, athleteSessionDetail),
    sessionThread: (target: SessionThreadTarget, signal?: AbortSignal) =>
      request("GET", sessionThreadPath(target), sessionThreadView, undefined, undefined, signal),
    replyToSessionThread: (target: SessionThreadTarget, body: { clientId: string; text: string }) =>
      request("POST", sessionThreadPath(target), z.object({ id: z.uuid() }), body),
    transcribeSessionMessage: (target: SessionThreadTarget, messageId: string, version: string, consent: true) =>
      request(
        "POST",
        sessionThreadPath(target, { messageId, action: "transcript" }),
        z.object({ transcript: z.string() }),
        { version, consent },
      ),
    logSession: (orgId: string, sessionId: string, body: SessionLogInput) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/log`, sessionLogResult, body),
    athleteSessionForCoach: (orgId: string, sessionId: string, athleteId: string) =>
      request("GET", `/orgs/${orgId}/sessions/${sessionId}/athletes/${athleteId}/log`, athleteSessionDetail),
    logSessionForAthlete: (orgId: string, sessionId: string, athleteId: string, body: SessionLogInput) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/athletes/${athleteId}/log`, sessionLogResult, body),
    // Le motif, facultatif, n'accompagne qu'une absence.
    setAttendance: (orgId: string, sessionId: string, status: "present" | "absent", reason?: AbsenceReason) =>
      request(
        "POST",
        `/orgs/${orgId}/sessions/${sessionId}/attendance`,
        z.object({ variant: z.string(), hasAutonomous: z.boolean() }),
        status === "absent" && reason ? { status, reason } : { status },
      ),
    tracking: (orgId: string, query: { week?: string; groupId?: string } = {}) =>
      request("GET", `/orgs/${orgId}/tracking`, trackingGrid, undefined, query),
    alerts: (orgId: string) => request("GET", `/orgs/${orgId}/alerts`, z.array(coachAlert)),
    coachSession: (orgId: string, sessionId: string) =>
      request("GET", `/orgs/${orgId}/sessions/${sessionId}/coach`, z.any()),
    sessionBuilder: (orgId: string) => request("GET", `/orgs/${orgId}/session-builder`, sessionBuilderContext),
    saveSessionTemplate: (orgId: string, body: SessionDraft) =>
      request("POST", `/orgs/${orgId}/session-templates`, z.object({ id: z.uuid() }), body),
    editSession: (orgId: string, sessionId: string) =>
      request("GET", `/orgs/${orgId}/sessions/${sessionId}`, sessionEditResponse),
    createSession: (orgId: string, body: Omit<SaveScheduledSessionInput, "id" | "expectedVersion">) =>
      request("POST", `/orgs/${orgId}/sessions`, sessionSaveResult, body),
    updateSession: (
      orgId: string,
      sessionId: string,
      body: Omit<SaveScheduledSessionInput, "id"> & { expectedVersion: number },
    ) => request("PUT", `/orgs/${orgId}/sessions/${sessionId}`, sessionSaveResult, body),
    publishSessions: (orgId: string, body: PublishSessionsInput) =>
      request("POST", `/orgs/${orgId}/sessions/publish-batch`, publishSessionsResult, body),
    publishSession: (orgId: string, sessionId: string, expectedVersion: number) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/publish`, publishSessionResult, { expectedVersion }),
    previewPrescriptionRefresh: (orgId: string, sessionId: string) =>
      request("GET", `/orgs/${orgId}/sessions/${sessionId}/refresh-loads`, prescriptionRefreshPreview),
    refreshPublishedLoads: (orgId: string, sessionId: string, body: ConfirmPrescriptionRefresh) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/refresh-loads`, sessionSaveResult, body),
    duplicatePlannerDraft: (orgId: string, sessionId: string, operationId: string, expectedVersion: number) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/duplicate-draft`, z.object({ id: z.uuid() }), {
        operationId,
        expectedVersion,
      }),
    deleteSession: (orgId: string, sessionId: string, confirmation: DeleteSessionInput, draftOnly = false) =>
      request("DELETE", `/orgs/${orgId}/sessions/${sessionId}`, okResponse, undefined, {
        expectedVersion: String(confirmation.expectedVersion),
        expectedLogCount: String(confirmation.expectedLogCount),
        ...(draftOnly ? { draftOnly: "true" } : {}),
      }),
    deleteSessionTemplate: (orgId: string, templateId: string) =>
      request("DELETE", `/orgs/${orgId}/session-templates/${templateId}`, okResponse),
    rollCall: (orgId: string, sessionId: string, body: RollCallInput) =>
      request(
        "POST",
        `/orgs/${orgId}/sessions/${sessionId}/roll-call`,
        z.object({ absentCount: z.number(), hasAutonomous: z.boolean() }),
        body,
      ),
    remind: (orgId: string, sessionId: string, athleteIds?: string[]) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/remind`, z.object({ count: z.number() }), { athleteIds }),
    generateAutonomous: (orgId: string, sessionId: string) =>
      request("POST", `/orgs/${orgId}/sessions/${sessionId}/autonomous`, okResponse),
    calendar: (orgId: string, from: string, to: string, groupId?: string, summary?: boolean) =>
      request("GET", `/orgs/${orgId}/calendar`, calendarResponse, undefined, {
        from,
        to,
        groupId,
        summary: summary ? "true" : undefined,
      }),
    exercises: (orgId: string) => request("GET", `/orgs/${orgId}/exercises`, z.array(exerciseSummary)),
    // Bibliothèque cherchée côté serveur, fiche complète, étoile, personnalisation et listes du coach.
    searchExercises: (
      orgId: string,
      query: {
        q?: string;
        filter?: "all" | "favorites" | "mine" | "family" | "list";
        family?: string;
        listId?: string;
      },
      page: { offset?: number; limit?: number } = {},
    ) =>
      request("GET", `/orgs/${orgId}/exercises/search`, exerciseSearchResult, undefined, {
        ...query,
        offset: page.offset?.toString(),
        limit: page.limit?.toString(),
      }),
    // Création rapide : un nom suffit, la famille et la charge non dites sont proposées par le serveur. Une fiche
    // qui porte déjà ce nom est rendue telle quelle (`created: false`).
    quickCreateExercise: (orgId: string, body: QuickExerciseInput, signal?: AbortSignal) =>
      request("POST", `/orgs/${orgId}/exercises/quick`, quickExerciseResult, body, undefined, signal),
    exerciseSheet: (orgId: string, exerciseId: string) =>
      request("GET", `/orgs/${orgId}/exercises/${exerciseId}`, exerciseSheet),
    setFavorite: (orgId: string, exerciseId: string, favorite: boolean) =>
      request("PUT", `/orgs/${orgId}/exercises/${exerciseId}/favorite`, okResponse, { favorite }),
    personalizeExercise: (orgId: string, exerciseId: string) =>
      request(
        "POST",
        `/orgs/${orgId}/exercises/${exerciseId}/personalize`,
        z.object({ id: z.string(), created: z.boolean() }),
      ),
    filmingNotes: (orgId: string) => request("GET", `/orgs/${orgId}/exercise-filming`, z.array(filmingNote)),
    saveFilming: (orgId: string, note: FilmingNote) =>
      request("PUT", `/orgs/${orgId}/exercise-filming`, filmingNote, note),
    exerciseLists: (orgId: string) => request("GET", `/orgs/${orgId}/exercise-lists`, z.array(exerciseList)),
    createExerciseList: (orgId: string, name: string) =>
      request("POST", `/orgs/${orgId}/exercise-lists`, z.object({ id: z.string() }), { name }),
    updateExerciseList: (orgId: string, listId: string, body: { name?: string; sharedWithCoaches?: boolean }) =>
      request("PATCH", `/orgs/${orgId}/exercise-lists/${listId}`, okResponse, body),
    deleteExerciseList: (orgId: string, listId: string) =>
      request("DELETE", `/orgs/${orgId}/exercise-lists/${listId}`, okResponse),
    reorderExerciseLists: (orgId: string, listIds: string[]) =>
      request("PUT", `/orgs/${orgId}/exercise-lists/order`, okResponse, { listIds }),
    setListMembership: (orgId: string, listId: string, exerciseId: string, member: boolean) =>
      request(member ? "PUT" : "DELETE", `/orgs/${orgId}/exercise-lists/${listId}/items/${exerciseId}`, okResponse),
    athletes: (orgId: string) =>
      request(
        "GET",
        `/orgs/${orgId}/athletes`,
        z.array(
          z.object({
            id: z.string(),
            firstName: z.string(),
            lastName: z.string(),
            hasAccount: z.boolean(),
            level: z.string().nullable(),
            groups: z.array(z.object({ id: z.string(), name: z.string() })),
            ...avatarFields,
          }),
        ),
      ),
    groups: (orgId: string) =>
      request(
        "GET",
        `/orgs/${orgId}/groups`,
        z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            color: z.string().nullable(),
            level: z.string().nullable(),
            goal: z.string().nullable(),
            athleteCount: z.number(),
          }),
        ),
      ),
    groupLink: (orgId: string, groupId: string) =>
      request("POST", `/orgs/${orgId}/groups/${groupId}/link`, z.object({ id: z.string(), link: z.string() })),
    invitations: (orgId: string) =>
      request(
        "GET",
        `/orgs/${orgId}/invitations`,
        z.array(
          z.object({
            id: z.string(),
            kind: z.string(),
            role: z.enum(["athlete", "coach", "assistant"]),
            email: z.string().nullable(),
            phone: z.string().nullable(),
            groupIds: z.array(z.string()),
            useCount: z.number(),
            status: z.string(),
          }),
        ),
      ),
    createInvitation: (orgId: string, body: CreateInvitationInput) =>
      request("POST", `/orgs/${orgId}/invitations`, z.object({ id: z.string(), link: z.string() }), body),
    videos: (orgId: string, athleteId?: string, exerciseId?: string) =>
      request("GET", `/orgs/${orgId}/videos`, z.array(videoSummary), undefined, { athleteId, exerciseId }),
    videoPage: (
      orgId: string,
      filter: {
        athleteId?: string;
        exerciseId?: string;
        sessionId?: string;
        status?: VideoSummary["status"];
        cursor?: string;
        review?: "pending";
      } = {},
    ) => request("GET", `/orgs/${orgId}/videos`, videoPage, undefined, { ...filter, page: "1" }),
    video: (orgId: string, videoId: string) => request("GET", `/orgs/${orgId}/videos/${videoId}`, videoDetail),
    deleteVideo: (orgId: string, videoId: string) => request("DELETE", `/orgs/${orgId}/videos/${videoId}`, okResponse),
    reviewVideo: (orgId: string, videoId: string) =>
      request("POST", `/orgs/${orgId}/videos/${videoId}/review`, okResponse),
    createVideo: (orgId: string, body: CreateVideoInput) =>
      request("POST", `/orgs/${orgId}/videos`, createVideoResponse, body),
    renewVideoUpload: (orgId: string, videoId: string) =>
      request("POST", `/orgs/${orgId}/videos/${videoId}/upload`, createVideoResponse),
    deleteAnnotation: (orgId: string, videoId: string, annotationId: string) =>
      request("DELETE", `/orgs/${orgId}/videos/${videoId}/annotations/${annotationId}`, okResponse),
    addAnnotation: (orgId: string, videoId: string, body: AnnotationInput) =>
      request("POST", `/orgs/${orgId}/videos/${videoId}/annotations`, z.object({ id: z.string() }), body),
    linkVideoExercise: (orgId: string, videoId: string, exerciseId: string | null) =>
      request("POST", `/orgs/${orgId}/videos/${videoId}/exercise`, okResponse, { exerciseId }),
    shareVideo: (orgId: string, videoId: string, withAthlete: boolean, groupIds?: string[]) =>
      request("POST", `/orgs/${orgId}/videos/${videoId}/share`, okResponse, {
        withAthlete,
        ...(groupIds === undefined ? {} : { groupIds, withGroup: groupIds.length > 0 }),
      }),
    addJumpAttempt: (orgId: string, body: JumpAttemptInput) =>
      request("POST", `/orgs/${orgId}/jump-attempts`, z.object({ id: z.string() }), body),
    barSheet: (orgId: string, athleteId: string, scheduledSessionId?: string) =>
      request(
        "GET",
        `/orgs/${orgId}/bar-sheet`,
        z.object({
          rows: z.array(
            z.object({ heightCm: z.number(), label: z.string(), notation: z.string(), cleared: z.boolean() }),
          ),
          date: z.string().nullable(),
        }),
        undefined,
        { athleteId, scheduledSessionId },
      ),
    announcements: (orgId: string) => request("GET", `/orgs/${orgId}/announcements`, z.array(announcementItem)),
    publishAnnouncement: (orgId: string, body: AnnouncementInput) =>
      request("POST", `/orgs/${orgId}/announcements`, z.object({ id: z.string() }), body),
    comments: (orgId: string, entityType: CommentEntity, entityId: string) =>
      request("GET", `/orgs/${orgId}/comments`, z.array(commentItem), undefined, { entityType, entityId }),
    addComment: (orgId: string, body: CommentInput) =>
      request("POST", `/orgs/${orgId}/comments`, z.object({ id: z.string() }), body),
    report: (
      orgId: string,
      body: {
        entityType: "comment" | "video" | "announcement";
        entityId: string;
        reason: "inappropriate" | "harassment" | "privacy" | "other";
        detail?: string;
      },
    ) => request("POST", `/orgs/${orgId}/reports`, okResponse, body),
    block: (userId: string) => request("POST", "/blocks", okResponse, { userId }),
    setSpaceConsent: (orgId: string, kind: "health" | "video", granted: boolean) =>
      request(
        "PUT",
        `/orgs/${orgId}/athlete/consents`,
        z.object({ health: z.boolean(), video: z.boolean(), terms: z.boolean() }),
        {
          kind,
          granted,
        },
      ),
  };
};

export type ApiClient = ReturnType<typeof createApiClient>;
