import { Linking } from "react-native";
import { staysInPlayer } from "../lib/webview-guard";
import { instagramEmbedUrl } from "@tartan/domain";
import { m } from "@tartan/i18n";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { WebView } from "react-native-webview";
import { z } from "zod";
import { config } from "../lib/config";
import { useIsOnline } from "../lib/network";
import type { ExerciseFamily } from "@tartan/contracts";
import { tokens } from "@tartan/design-tokens";
import { CategoryGlyph, FamilyGlyph } from "../ui/glyphs";
import { Play } from "../ui/icons";
import { Tag, T } from "../ui/primitives";
import { scene, radius, space, usePalette } from "../ui/theme";

// Les vidéos Mux sont privées : l'API fournit des adresses signées (streamUrl en MP4, hlsUrl).
// Sans clé Mux ou sans jeton, ces champs manquent : l'écran affiche « pas de vidéo ».
const exerciseMedia = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("upload"),
    streamUrl: z.string().nullish(),
    hlsUrl: z.string().nullish(),
    title: z.string().nullish(),
  }),
  z.object({
    kind: z.literal("youtube"),
    youtubeId: z.string(),
    title: z.string().nullish(),
    startS: z.number().nullish(),
    endS: z.number().nullish(),
  }),
  z.object({
    kind: z.literal("instagram"),
    instagramCode: z.string(),
    title: z.string().nullish(),
  }),
]);
export type ExerciseMedia = z.infer<typeof exerciseMedia>;

export const parseMedia = (raw: unknown): ExerciseMedia | null => {
  const parsed = exerciseMedia.safeParse(raw);
  if (!parsed.success) return null;
  if (parsed.data.kind === "upload" && !parsed.data.streamUrl && !parsed.data.hlsUrl) return null;
  return parsed.data;
};

export const SPEEDS = [
  { value: 0.25, label: "0,25×" },
  { value: 0.5, label: "0,5×" },
  { value: 1, label: "1×" },
] as const;

const NoVideo = ({ message }: { message: string }) => {
  const p = usePalette();
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, backgroundColor: p.surface }}
    >
      <T variant="small" tone="muted" style={{ textAlign: "center" }}>
        {message}
      </T>
    </View>
  );
};

const MuxLoop = ({ uri, rate }: { uri: string; rate: number }) => {
  const source = useMemo(() => ({ uri, useCaching: true }), [uri]);
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.preservesPitch = false;
    p.play();
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useEffect(() => {
    player.playbackRate = rate;
  }, [player, rate]);
  if (status === "error") return <NoVideo message={m.mobile.sessionMode.videoError} />;
  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="contain"
      style={{ flex: 1 }}
      accessibilityLabel={m.sessionMode.playDemo}
    />
  );
};

// Lecteur officiel YouTube (API IFrame) : pas de téléchargement, début et fin respectés, boucle.
const youtubeHtml = (media: Extract<ExerciseMedia, { kind: "youtube" }>, rate: number) => {
  const start = media.startS ?? 0;
  const end = media.endS ?? null;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body,#p{margin:0;padding:0;width:100%;height:100%;background:${scene.card}}</style></head><body><div id="p"></div>
<script src="https://www.youtube.com/iframe_api"></script><script>
var player,rate=${rate};
function onYouTubeIframeAPIReady(){player=new YT.Player('p',{videoId:${JSON.stringify(media.youtubeId)},
playerVars:{playsinline:1,rel:0,modestbranding:1,mute:1,autoplay:1,start:${start}${end !== null ? `,end:${end}` : ""},origin:${JSON.stringify(config.webUrl)}},
events:{onReady:function(e){e.target.mute();e.target.setPlaybackRate(rate);e.target.playVideo();},
onStateChange:function(e){if(e.data===YT.PlayerState.ENDED){e.target.seekTo(${start});e.target.playVideo();}}}});}
window.setRate=function(r){rate=r;if(player&&player.setPlaybackRate)player.setPlaybackRate(r);};
</script></body></html>`;
};

const PLAYER_ORIGINS = ["https://*", "about:*"];

// Un lien touché dans le lecteur s'ouvre hors de Tartan, jamais dedans.
const guard =
  (initialUrl: string) =>
  (request: { url: string; isTopFrame?: boolean }): boolean => {
    if (staysInPlayer(request, initialUrl)) return true;
    void Linking.openURL(request.url);
    return false;
  };

const YouTubeLoop = ({ media, rate }: { media: Extract<ExerciseMedia, { kind: "youtube" }>; rate: number }) => {
  const ref = useRef<WebView<object>>(null);
  const [failed, setFailed] = useState(false);
  const initialRate = useRef(rate);
  const html = useMemo(() => youtubeHtml(media, initialRate.current), [media]);
  useEffect(() => {
    ref.current?.injectJavaScript(`window.setRate&&window.setRate(${rate});true;`);
  }, [rate]);
  if (failed) return <NoVideo message={m.mobile.sessionMode.videoError} />;
  return (
    <WebView
      ref={ref}
      source={{ html, baseUrl: config.webUrl }}
      originWhitelist={PLAYER_ORIGINS}
      setSupportMultipleWindows={false}
      thirdPartyCookiesEnabled={false}
      onShouldStartLoadWithRequest={guard(config.webUrl)}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      scrollEnabled={false}
      onError={() => setFailed(true)}
      style={{ flex: 1, backgroundColor: scene.card }}
      accessibilityLabel={m.sessionMode.playDemo}
    />
  );
};

export const ExerciseVideo = ({ media, rate }: { media: ExerciseMedia | null; rate: number }) => {
  const online = useIsOnline();
  let content;
  if (!media) content = <NoVideo message={m.sessionMode.noVideo} />;
  else if (media.kind === "youtube") {
    content = online ? (
      <YouTubeLoop media={media} rate={rate} />
    ) : (
      <NoVideo message={m.mobile.sessionMode.offlineNote} />
    );
  } else if (media.kind === "instagram") {
    content = online ? (
      <WebView
        source={{ uri: instagramEmbedUrl(media.instagramCode) }}
        originWhitelist={PLAYER_ORIGINS}
        setSupportMultipleWindows={false}
        thirdPartyCookiesEnabled={false}
        onShouldStartLoadWithRequest={guard(instagramEmbedUrl(media.instagramCode))}
        allowsInlineMediaPlayback
        javaScriptEnabled
        style={{ flex: 1, backgroundColor: scene.card }}
        accessibilityLabel={m.sessionMode.playDemo}
      />
    ) : (
      <NoVideo message={m.mobile.sessionMode.offlineNote} />
    );
  } else {
    content = <MuxLoop uri={(media.streamUrl ?? media.hlsUrl) as string} rate={rate} />;
  }
  // Une vidéo commune garde le crédit de son auteur, comme sur le web.
  const author = media && "author" in media && typeof media.author === "string" ? media.author : null;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ height: 210, borderRadius: radius.block, overflow: "hidden", backgroundColor: scene.cardRaised }}>
        {content}
      </View>
      {author ? (
        <T variant="caption" tone="muted">
          {m.exercises.videoBy(author)}
        </T>
      ) : null}
    </View>
  );
};

type ExerciseRowProps = {
  ordinal?: number;
  name: string;
  category: string;
  summary?: string;
  hasVideo: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
  // Un geste de plus au bout de la ligne (l'étoile du coach), hors de la cible qui ouvre la fiche.
  accessory?: ReactNode;
  // Dans la bibliothèque : la vignette prend la teinte et le pictogramme de la famille.
  family?: ExerciseFamily;
};

// La teinte d'une famille de la bibliothèque, dans le thème de la surface où elle est posée.
export const useFamilyTint = (family: ExerciseFamily) => {
  const p = usePalette();
  return (p.dark ? tokens.familyDark : tokens.family)[family];
};

// Vignette 44 px, nom, prescription en texte secondaire, étiquette de catégorie.
export const ExerciseRow = ({ accessory, ...props }: ExerciseRowProps) =>
  accessory ? (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1 }}>
        <ExerciseRowBody {...props} />
      </View>
      <View style={{ paddingRight: space.xs }}>{accessory}</View>
    </View>
  ) : (
    <ExerciseRowBody {...props} />
  );

const ExerciseRowBody = ({
  ordinal,
  name,
  category,
  summary,
  hasVideo,
  onPress,
  accessibilityHint,
  testID,
  family,
}: Omit<ExerciseRowProps, "accessory">) => {
  const p = usePalette();
  const tint = (p.dark ? tokens.familyDark : tokens.family)[family ?? "strength"];
  const glyph = family ? tint.text : p.text;
  const categoryLabel = (m.exerciseCategory as Record<string, string>)[category] ?? category;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={[name, summary, categoryLabel].filter(Boolean).join(", ")}
      accessibilityHint={accessibilityHint}
      android_ripple={{ color: p.ripple }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        minHeight: 64,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {ordinal !== undefined && (
        <T variant="caption" tone="muted">
          {ordinal}
        </T>
      )}
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: radius.thumb,
          backgroundColor: family ? tint.background : p.surfaceAlt,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {hasVideo ? (
          <Play size={18} color={glyph} fill={glyph} />
        ) : family ? (
          <FamilyGlyph family={family} size={20} color={glyph} />
        ) : (
          <CategoryGlyph category={category} size={20} color={glyph} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="smallStrong">{name}</T>
        {summary ? (
          <T variant="caption" tone="muted">
            {summary}
          </T>
        ) : null}
      </View>
      <View>
        <Tag label={categoryLabel} />
      </View>
    </Pressable>
  );
};
