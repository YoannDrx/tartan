import { ModerationSheet } from "../../src/features/comments";
import { tokens } from "@tartan/design-tokens";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { JumpPhase, VideoDetail } from "@tartan/contracts";
import {
  formatHeight,
  hasHighJumpContext,
  formatTimecode,
  frameStepMs,
  isHighFrameRate,
  isStaff,
  toFileSeconds,
  toRealMs,
  type DrawingKind,
  type DrawingPoint,
} from "@tartan/domain";
import { capitalize, formatDayMonth, m } from "@tartan/i18n";
import { useEvent, useEventListener } from "expo";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityActionEvent,
  AccessibilityInfo,
  Alert,
  PanResponder,
  Pressable,
  ScrollView,
  View,
  type TextInputInstance,
} from "react-native";
import { CommentsSection } from "../../src/features/comments";
import { BarSheetRow, resultLabel } from "../../src/features/video-bits";
import { VideoExerciseLink } from "../../src/features/video-exercise-link";
import { ImmersiveAnalysis } from "../../src/features/video-immersive";
import { VideoSharing } from "../../src/features/video-sharing";
import { api } from "../../src/lib/api";
import { deniesCachedAccess, errorMessage } from "../../src/lib/errors";
import { PHASE_ORDER, phaseSegments, preciseTimecode, segmentAt, type PhaseSegment } from "../../src/lib/phases";
import { defaultSpeed, playerRate, speedsFor } from "../../src/lib/playback";
import { playbackSource, shouldFallBackToHls } from "../../src/lib/playback-source";
import { useTrainingSpace, useVideo } from "../../src/lib/queries";
import { drawingFrom, videoAspect } from "../../src/lib/video-drawing-draft";
import { sheetForRemark, type SheetHeight } from "../../src/lib/video-immersive";
import {
  ArrowUp,
  Flag,
  Maximize,
  MessageSquare,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Trash,
} from "../../src/ui/icons";
import { Button, Chip, Field, IconButton, SectionTitle, T } from "../../src/ui/primitives";
import {
  DRAWING_WINDOW_MS,
  DrawingSurface,
  DrawingTools,
  VideoDrawings,
  describeDrawing,
} from "../../src/features/video-drawings";
import { holdFeedback } from "../../src/lib/feedback-hold";
import { StackScreen } from "../../src/ui/screen";
import { ErrorState, LoadingState } from "../../src/ui/states";
import { color, radius, scene, space } from "../../src/ui/theme";

const Timeline = ({
  positionMs,
  durationMs,
  segments,
  markers,
  onSeek,
}: {
  positionMs: number;
  durationMs: number;
  segments: PhaseSegment[];
  markers: number[];
  onSeek: (ms: number) => void;
}) => {
  const width = useRef(1);
  const seekFromX = useRef((x: number) => {});
  seekFromX.current = (x: number) => onSeek(Math.max(0, Math.min(1, x / width.current)) * durationMs);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => seekFromX.current(e.nativeEvent.locationX),
        onPanResponderMove: (e) => seekFromX.current(e.nativeEvent.locationX),
      }),
    [],
  );
  const pct = durationMs > 0 ? (positionMs / durationMs) * 100 : 0;
  const current = segmentAt(segments, positionMs);
  const step = Math.max(100, durationMs / 20);
  return (
    <View style={{ gap: space.xs + 2 }}>
      <View
        {...pan.panHandlers}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={m.mobile.video.seek}
        accessibilityValue={{ text: formatTimecode(positionMs) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e: AccessibilityActionEvent) =>
          onSeek(
            Math.max(0, Math.min(durationMs, positionMs + (e.nativeEvent.actionName === "increment" ? step : -step))),
          )
        }
        style={{ height: 44, justifyContent: "center" }}
      >
        <View pointerEvents="none" style={{ flexDirection: "row", gap: 2, height: 12 }}>
          {segments.length === 0 ? (
            <View style={{ flex: 1, borderRadius: 3, backgroundColor: color.ink3 }} />
          ) : (
            segments.map((s, i) => (
              <View
                key={s.phase}
                style={{
                  flex: Math.max(1, s.endMs - s.startMs),
                  borderRadius: 3,
                  backgroundColor:
                    current?.phase === s.phase ? scene.actionOnCard : i % 2 === 0 ? color.ink3 : scene.textMuted,
                }}
              />
            ))
          )}
        </View>
        {markers.map((t) => (
          <View
            key={t}
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 4,
              left: `${durationMs > 0 ? (t / durationMs) * 100 : 0}%`,
              width: 8,
              height: 8,
              marginLeft: -4,
              borderRadius: 4,
              backgroundColor: scene.actionOnCard,
            }}
          />
        ))}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 10,
            bottom: 8,
            left: `${pct}%`,
            width: 3,
            marginLeft: -1.5,
            borderRadius: 2,
            backgroundColor: color.white,
          }}
        />
      </View>
      {segments.length > 0 ? (
        <View
          style={{ flexDirection: "row", gap: 2 }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {segments.map((s) => (
            <T
              key={s.phase}
              variant="caption"
              numberOfLines={1}
              tone={current?.phase === s.phase ? "default" : "muted"}
              maxFontSizeMultiplier={1.1}
              style={{ flex: Math.max(1, s.endMs - s.startMs), fontSize: 12 }}
            >
              {m.mobile.jumpPhaseShort[s.phase]}
            </T>
          ))}
        </View>
      ) : (
        <T variant="caption" tone="muted">
          {m.mobile.video.timelineEmpty}
        </T>
      )}
    </View>
  );
};

const Player = ({
  uri,
  fps,
  timeScale,
  knownDurationMs,
  annotations,
  canAnnotate,
  actorId,
  staff,
  highJump,
  orgId,
  videoId,
  onRetry,
  onSourceError,
}: {
  onRetry: () => void;
  onSourceError: () => void;
  uri: string;
  fps: number | null;
  // Tout l'écran raisonne en temps réel : seuls les échanges avec le lecteur passent par le temps du fichier étiré.
  timeScale: number;
  knownDurationMs: number | null;
  annotations: VideoDetail["annotations"];
  canAnnotate: boolean;
  actorId: string;
  staff: boolean;
  highJump: boolean;
  orgId: string;
  videoId: string;
}) => {
  const client = useQueryClient();
  const startSpeed = defaultSpeed(timeScale);
  const speeds = speedsFor(timeScale);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    // Son coupé : l'étirement l'a ralenti avec l'image.
    p.muted = true;
    p.preservesPitch = false;
    p.timeUpdateEventInterval = 0.04;
    // Pas image par image exact : aucune tolérance de positionnement.
    p.seekTolerance = { toleranceBefore: 0, toleranceAfter: 0 };
    p.playbackRate = playerRate(startSpeed, timeScale);
    p.play();
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  // Pendant la lecture, les sons de l'app se taisent : seul le retour haptique reste.
  useEffect(() => (isPlaying ? holdFeedback() : undefined), [isPlaying]);
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useEventListener(player, "statusChange", ({ status: next }) => {
    if (next === "error") onSourceError();
  });
  const playable = status !== "error";
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(knownDurationMs ?? 0);
  const [rate, setRate] = useState<number>(startSpeed);
  const [loop, setLoop] = useState<PhaseSegment | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: string; tMs: number } | null>(null);
  const annotationField = useRef<TextInputInstance>(null);
  const [showJumpTools, setShowJumpTools] = useState(highJump);
  const [phase, setPhase] = useState<JumpPhase | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Le tracé au doigt : l'outil choisi et les points déjà posés, relatifs à l'image.
  const [tool, setTool] = useState<DrawingKind | null>(null);
  const [draft, setDraft] = useState<DrawingPoint[]>([]);
  const [trackSize, setTrackSize] = useState<{ width: number; height: number } | null>(null);
  // Le plein écran : la vidéo occupe la scène, l'éditeur passe dans une feuille (ou un panneau).
  const [fullscreen, setFullscreen] = useState(false);
  const [sheet, setSheet] = useState<SheetHeight>("half");

  useEventListener(player, "sourceLoad", ({ duration, availableVideoTracks }) => {
    if (duration > 0) setDurationMs(Math.round(toRealMs(duration, timeScale)));
    const size = availableVideoTracks[0]?.size;
    if (size?.width && size.height) setTrackSize(size);
  });
  useEventListener(player, "videoTrackChange", ({ videoTrack }) => {
    if (videoTrack?.size.width && videoTrack.size.height) setTrackSize(videoTrack.size);
  });
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const ms = toRealMs(currentTime, timeScale);
    setPositionMs(ms);
    if (loop && ms >= loop.endMs) player.currentTime = toFileSeconds(loop.startMs, timeScale);
  });

  const stepMs = frameStepMs(fps);
  const seek = (ms: number) => {
    setPositionMs(ms);
    player.currentTime = toFileSeconds(ms, timeScale);
  };
  const stepFrame = (direction: 1 | -1) => {
    player.pause();
    seek(Math.max(0, Math.min(durationMs || Infinity, positionMs + direction * stepMs)));
  };

  const segments = useMemo(() => phaseSegments(annotations, durationMs), [annotations, durationMs]);
  const drawingsAt = annotations.flatMap((a) =>
    a.drawing && Math.abs(a.tMs - positionMs) <= DRAWING_WINDOW_MS ? [a.drawing] : [],
  );
  const aspect = videoAspect(
    trackSize,
    annotations.flatMap((a) => (a.drawing ? [a.drawing] : [])),
  );
  const drawing = replyTo ? null : drawingFrom(tool, draft, aspect);
  const threads = useMemo(
    () =>
      annotations
        .filter((annotation) => !annotation.parentId)
        .flatMap((root) => [root, ...annotations.filter((reply) => reply.parentId === root.id)]),
    [annotations],
  );
  const currentSegment = segmentAt(segments, positionMs);

  const add = useMutation({
    mutationFn: () =>
      api.addAnnotation(orgId, videoId, {
        tMs: replyTo?.tMs ?? Math.round(positionMs),
        phase: replyTo ? null : phase,
        text: text.trim(),
        ...(replyTo ? { parentId: replyTo.id } : {}),
        // Le tracé part avec la remarque ; le texte devient facultatif. Une réponse n'en porte pas.
        ...(drawing ? { drawing } : {}),
      }),
    onSuccess: () => {
      if (drawing) AccessibilityInfo.announceForAccessibility(m.nativeVideo.saved);
      setText("");
      setReplyTo(null);
      setFormError(null);
      setTool(null);
      setDraft([]);
      void client.invalidateQueries({ queryKey: ["videos", orgId, videoId] });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (annotationId: string) => api.deleteAnnotation(orgId, videoId, annotationId),
    onSuccess: () => {
      setLoop(null);
      setFormError(null);
      void client.invalidateQueries({ queryKey: ["videos", orgId, videoId] });
    },
    onError: (error) => setFormError(errorMessage(error)),
  });
  const confirmRemove = (annotationId: string) =>
    Alert.alert(m.mobile.video.deleteAnnotation, m.mobile.video.deleteAnnotationConfirm, [
      { text: m.common.cancel, style: "cancel" },
      { text: m.common.delete, style: "destructive", onPress: () => remove.mutate(annotationId) },
    ]);

  // L'image, ses tracés et, outil choisi, la zone où le doigt pose les points. Une seule vue de lecture à la fois :
  // en plein écran, la page garde un cadre vide derrière.
  const stage = (immersive: boolean): ReactNode =>
    status === "error" ? (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, gap: space.md }}>
        <T variant="small" tone="muted" style={{ textAlign: "center" }}>
          {m.mobile.video.playError}
        </T>
        <Button label={m.mobile.video.retryPlayback} variant="secondary" compact onPress={onRetry} />
      </View>
    ) : immersive === fullscreen ? (
      <>
        <VideoView
          player={player}
          nativeControls={false}
          contentFit="contain"
          // Le bouton « Texte en direct » d'iOS se poserait sur l'image, là où le doigt trace.
          allowsVideoFrameAnalysis={false}
          style={{ flex: 1 }}
          accessibilityLabel={m.mobile.a11y.videoStatus}
        />
        <VideoDrawings drawings={drawingsAt} aspect={aspect} draft={tool ? { kind: tool, points: draft } : null} />
        {tool ? <DrawingSurface tool={tool} draft={draft} aspect={aspect} onDraft={setDraft} /> : null}
      </>
    ) : null;

  const transport = (immersive: boolean) =>
    playable ? (
      <>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <IconButton
            testID="frame-back"
            icon={SkipBack}
            label={m.video.previousFrame}
            tone="filled"
            shape="square"
            onPress={() => stepFrame(-1)}
          />
          <IconButton
            testID="play-toggle"
            icon={isPlaying ? Pause : Play}
            label={isPlaying ? m.video.pause : m.video.play}
            tone="inverse"
            size={52}
            onPress={() => (isPlaying ? player.pause() : player.play())}
          />
          <IconButton
            testID="frame-forward"
            icon={SkipForward}
            label={m.video.nextFrame}
            tone="filled"
            shape="square"
            onPress={() => stepFrame(1)}
          />
          <T
            variant="figure"
            style={{ flex: 1, textAlign: "right" }}
            accessibilityLabel={m.mobile.a11y.playback(formatTimecode(positionMs))}
          >
            {preciseTimecode(positionMs)}
          </T>
          {currentSegment ? (
            <IconButton
              icon={Repeat}
              label={loop ? m.mobile.video.unloop : m.mobile.video.loopPhase}
              tone={loop ? "inverse" : "filled"}
              shape="square"
              selected={Boolean(loop)}
              onPress={() => {
                if (loop) setLoop(null);
                else {
                  setLoop(currentSegment);
                  seek(currentSegment.startMs);
                  player.play();
                }
              }}
            />
          ) : null}
          {immersive ? null : (
            <IconButton
              testID="video-fullscreen"
              icon={Maximize}
              label={m.nativeVideo.fullscreen}
              tone="filled"
              shape="square"
              onPress={() => setFullscreen(true)}
            />
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.sm, alignItems: "center" }}
        >
          <T variant="caption" tone="muted">
            {m.mobile.video.speed}
          </T>
          {speeds.map((r) => (
            <Chip
              key={r.value}
              tall
              minWidth={64}
              label={r.label}
              active={rate === r.value}
              onPress={() => {
                setRate(r.value);
                // Sur iOS, changer la vitesse relance la lecture : une image figée doit le rester.
                const wasPlaying = player.playing;
                player.playbackRate = playerRate(r.value, timeScale);
                if (!wasPlaying) player.pause();
              }}
            />
          ))}
        </ScrollView>
      </>
    ) : null;

  const timeline = (
    <Timeline
      positionMs={positionMs}
      durationMs={durationMs}
      segments={segments}
      markers={[...new Set(annotations.map((a) => a.tMs))]}
      onSeek={seek}
    />
  );

  const annotationList =
    annotations.length > 0 ? (
      <View style={{ gap: space.sm }}>
        {threads.map((a) => (
          <View
            key={a.id}
            style={{
              flexDirection: "row",
              alignItems: "stretch",
              borderRadius: radius.card,
              backgroundColor: color.ink2,
            }}
          >
            <Pressable
              onPress={() => {
                player.pause();
                seek(a.tMs);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${formatTimecode(a.tMs)}, ${a.phase ? m.jumpPhase[a.phase] : ""}, ${a.text ?? ""}`}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: "row",
                gap: space.md,
                padding: space.md,
                minHeight: 56,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View
                style={{
                  height: 24,
                  paddingHorizontal: space.sm,
                  borderRadius: radius.button,
                  backgroundColor: scene.actionOnCard,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <T
                  variant="caption"
                  style={{
                    color: scene.onActionOnCard,
                    fontFamily: tokens.font.bodyStrong,
                    fontVariant: ["tabular-nums"],
                  }}
                  maxFontSizeMultiplier={1.1}
                >
                  {formatTimecode(a.tMs)}
                </T>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                {a.parentId ? (
                  <T variant="caption" tone="muted">
                    {m.videoCollaboration.replyTo}
                  </T>
                ) : null}
                {a.phase ? (
                  <T variant="caption" tone="muted">
                    {m.jumpPhase[a.phase]}
                  </T>
                ) : null}
                {a.text ? <T variant="small">{a.text}</T> : null}
                {a.drawing ? (
                  <T testID={`annotation-drawing-${a.id}`} variant="caption" tone="muted">
                    {describeDrawing(a.drawing)}
                  </T>
                ) : null}
              </View>
            </Pressable>
            {canAnnotate && !a.parentId ? (
              <IconButton
                icon={MessageSquare}
                label={m.videoCollaboration.reply}
                onPress={() => {
                  player.pause();
                  setTool(null);
                  setDraft([]);
                  setReplyTo({ id: a.id, tMs: a.tMs });
                  annotationField.current?.focus();
                }}
              />
            ) : null}
            {staff || a.authorId === actorId ? (
              <IconButton
                testID={`annotation-delete-${a.id}`}
                icon={Trash}
                label={m.mobile.video.deleteAnnotationNamed(formatTimecode(a.tMs))}
                disabled={remove.isPending}
                onPress={() => confirmRemove(a.id)}
              />
            ) : null}
          </View>
        ))}
      </View>
    ) : (
      <T variant="small" tone="muted">
        {m.mobile.video.noAnnotations}
      </T>
    );

  const remarkForm =
    canAnnotate && playable ? (
      <View style={{ gap: space.sm }}>
        {replyTo ? (
          <View style={{ gap: space.sm }}>
            <T variant="small">
              {m.videoCollaboration.replyTo} · {formatTimecode(replyTo.tMs)}
            </T>
            <Button label={m.common.cancel} compact variant="secondary" onPress={() => setReplyTo(null)} />
          </View>
        ) : (
          // Un outil choisi met l'image en pause : le tracé porte sur l'instant affiché.
          <DrawingTools
            tool={tool}
            draft={draft}
            onTool={(next) => {
              if (next) {
                player.pause();
                if (fullscreen) setSheet((current) => sheetForRemark(current));
              }
              setTool(next);
            }}
            onDraft={setDraft}
          />
        )}
        <Chip
          label={m.video.highJumpTools}
          active={showJumpTools}
          onPress={() => {
            setShowJumpTools(!showJumpTools);
            setPhase(null);
          }}
        />
        {showJumpTools ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.sm }}
            accessibilityLabel={m.video.jumpPhase}
          >
            <Chip label={m.mobile.video.noPhase} active={phase === null} onPress={() => setPhase(null)} />
            {PHASE_ORDER.map((ph) => (
              <Chip key={ph} label={m.jumpPhase[ph]} active={phase === ph} onPress={() => setPhase(ph)} />
            ))}
          </ScrollView>
        ) : null}
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
          <Field
            ref={annotationField}
            testID="annotation-input"
            onFocus={() => {
              player.pause();
              // Écrire une remarque ramène la feuille à moitié : l'image commentée reste visible.
              if (fullscreen) setSheet((current) => sheetForRemark(current));
            }}
            label={m.video.remarkAt(formatTimecode(replyTo?.tMs ?? positionMs))}
            hideLabel
            placeholder={m.video.remarkAt(formatTimecode(replyTo?.tMs ?? positionMs))}
            value={text}
            onChangeText={setText}
            maxLength={500}
            containerStyle={{ flex: 1 }}
            error={formError}
          />
          <IconButton
            testID="annotation-send"
            icon={ArrowUp}
            label={m.video.addComment}
            tone="accent"
            disabled={(!text.trim() && !drawing) || add.isPending}
            onPress={() => add.mutate()}
          />
        </View>
      </View>
    ) : null;

  const editor = (
    <>
      {remarkForm}
      {annotationList}
    </>
  );

  return (
    <>
      <View style={{ height: 260, borderRadius: radius.block, overflow: "hidden", backgroundColor: color.ink2 }}>
        {stage(false)}
      </View>
      {fullscreen ? null : (
        <>
          {transport(false)}
          {timeline}
          {annotationList}
          {remarkForm}
        </>
      )}
      {fullscreen ? (
        <ImmersiveAnalysis
          onExit={() => setFullscreen(false)}
          sheet={sheet}
          onSheet={setSheet}
          stage={<View style={{ flex: 1, backgroundColor: color.ink }}>{stage(true)}</View>}
          controls={
            <>
              {transport(true)}
              {timeline}
            </>
          }
          editor={editor}
        />
      ) : null}
    </>
  );
};

export default function VideoAnalysis() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, orgId, space: active } = useTrainingSpace();
  const video = useVideo(orgId, id);
  const [attempt, setAttempt] = useState(0);
  const [mp4Failed, setMp4Failed] = useState(false);
  const staff = active ? isStaff(active.role) : false;
  const canAnnotate = video.data?.canAnnotate ?? staff;
  const [moderating, setModerating] = useState(false);

  if (me.data && !orgId) return <Redirect href="/" />;
  if (video.isPending) {
    return (
      <StackScreen dark>
        <LoadingState />
      </StackScreen>
    );
  }
  if (!video.data || deniesCachedAccess(video.error) || deniesCachedAccess(me.error)) {
    return (
      <StackScreen dark>
        <ErrorState message={m.mobile.video.detailError} onRetry={() => void video.refetch()} />
      </StackScreen>
    );
  }
  const v = video.data;
  // Le MP4 de Mux est plafonné à 30 i/s : c'est l'étirement à l'envoi qui y garde chaque image d'un ralenti.
  // Il arrive après le HLS : s'il n'est pas encore lisible, le lecteur repart une fois sur le HLS.
  const uri = playbackSource(v, mp4Failed);
  const title = v.barHeightCm ? m.mobile.video.saut(v.athleteName, formatHeight(v.barHeightCm)) : v.athleteName;
  const subtitle = [
    v.recordedAt ? capitalize(formatDayMonth(v.recordedAt.slice(0, 10))) : null,
    v.attemptNo ? m.mobile.video.attemptN(v.attemptNo) : null,
    resultLabel(v.result),
    v.fps ? m.mobile.video.fps(v.fps) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <StackScreen dark title={title} subtitle={subtitle}>
      {uri ? (
        <Player
          key={`${uri}-${attempt}`}
          onRetry={() => setAttempt((n) => n + 1)}
          onSourceError={() => {
            if (shouldFallBackToHls(v, mp4Failed)) setMp4Failed(true);
          }}
          uri={uri}
          fps={v.fps}
          timeScale={v.timeScale}
          knownDurationMs={v.durationMs}
          annotations={v.annotations}
          canAnnotate={canAnnotate}
          actorId={me.data?.id ?? ""}
          staff={staff}
          highJump={hasHighJumpContext(v)}
          orgId={orgId}
          videoId={v.id}
        />
      ) : (
        <View
          style={{
            height: 180,
            borderRadius: radius.block,
            backgroundColor: color.ink2,
            alignItems: "center",
            justifyContent: "center",
            padding: space.xl,
          }}
        >
          <T variant="small" tone="muted" style={{ textAlign: "center" }}>
            {v.status === "error"
              ? m.video.failed
              : v.status === "ready"
                ? m.video.playbackUnavailable
                : m.mobile.video.noStream}
          </T>
        </View>
      )}

      {v.fps && !isHighFrameRate(v.fps) ? (
        <T variant="caption" tone="link">
          {m.video.fpsLow}
        </T>
      ) : null}

      {hasHighJumpContext(v) && v.barSheet.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>{m.video.barSheet}</SectionTitle>
          <BarSheetRow rows={v.barSheet} currentCm={v.barHeightCm} />
        </View>
      ) : null}

      {staff ? (
        <VideoExerciseLink
          orgId={orgId}
          videoId={v.id}
          current={v.exerciseId ?? null}
          currentName={v.exerciseName ?? null}
        />
      ) : null}

      <VideoSharing key={`${v.id}-${(v.sharedGroupIds ?? []).join(",")}`} orgId={orgId} video={v} staff={staff} />

      <View style={{ gap: space.sm }}>
        <SectionTitle>{m.mobile.video.replies}</SectionTitle>
        <CommentsSection orgId={orgId} entityType="video" entityId={v.id} dark placeholder={m.comments.placeholder} />
      </View>

      <View style={{ gap: space.xs }}>
        <Button
          testID="video-report"
          label={m.video.report}
          icon={Flag}
          variant="ghost"
          compact
          style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}
          onPress={() => setModerating(true)}
        />
        {moderating && video.data ? (
          <ModerationSheet
            dark
            orgId={orgId}
            target={{ entityType: "video", entityId: id, authorId: video.data.uploadedBy }}
            onClose={() => setModerating(false)}
          />
        ) : null}
      </View>
    </StackScreen>
  );
}
