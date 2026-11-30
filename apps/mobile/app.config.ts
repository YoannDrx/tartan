// Les fichiers TypeScript importés ci-dessous ne doivent pas dépendre du support natif de Node, absent sur les
// machines de build EAS : « Unexpected token » à l'étape « Read app config ». tsx les transpile, partout.
import "tsx/cjs";
import type { ConfigContext, ExpoConfig } from "expo/config";
import { withAndroidManifest, withGradleProperties } from "expo/config-plugins";
import { nativePermissions } from "../../packages/i18n/src/native-permissions.ts";
import { type AppVariant, parseVariant, resolveApiUrl, universalHostsFor } from "./src/lib/app-variant.ts";

// Lu par Node au moment de la configuration : pas de types Node dans cette app.
const { existsSync } = require("node:fs") as { existsSync: (path: string) => boolean };

const BRICK = "#C4442B";
const UNIVERSAL_HOSTS = ["tartan.coach", "app.tartan.coach"];
// Les mêmes chemins que apple-app-site-association, côté serveur.
const UNIVERSAL_PATHS = ["/i/", "/r/", "/seance/", "/mes-videos", "/mes-sauts"];

const variantNames: Record<AppVariant, string> = {
  development: "Tartan Dev",
  preview: "Tartan Preview",
  production: "Tartan",
};

const flag = (value: string | undefined) => value === "true";

// Le lint Android de la version Release sature le Metaspace par défaut de Gradle, en CI comme sur EAS.
const GRADLE_JVM_ARGS = "-Xmx5g -XX:MaxMetaspaceSize=2g -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8";
const withGradleMemory = (config: ExpoConfig): ExpoConfig =>
  withGradleProperties(config, (next) => {
    next.modResults = [
      ...next.modResults.filter((item) => !(item.type === "property" && item.key === "org.gradle.jvmargs")),
      { type: "property", key: "org.gradle.jvmargs", value: GRADLE_JVM_ARGS },
    ];
    return next;
  });

// L'app de développement joint le serveur local en HTTP (émulateur Android, `adb reverse`) ; Android refuse le
// trafic en clair d'une version Release sans cette ligne. Jamais pour la préversion ni la production.
const withDevCleartext = (config: ExpoConfig): ExpoConfig =>
  withAndroidManifest(config, (next) => {
    const application = next.modResults.manifest.application?.[0];
    if (application) application.$["android:usesCleartextTraffic"] = "true";
    return next;
  });

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = parseVariant(process.env.APP_VARIANT);
  const suffix = variant === "production" ? "" : variant === "preview" ? ".preview" : ".dev";
  // Le serveur Better Auth ne fait confiance qu'à tartan:// et tartan-dev:// : la préversion partage tartan://.
  const scheme = variant === "development" ? "tartan-dev" : "tartan";

  const apiUrl = resolveApiUrl(variant, process.env.EXPO_PUBLIC_API_URL);
  const universalHosts = universalHostsFor(variant, UNIVERSAL_HOSTS);

  // Identifiants publics du projet EAS et de l'équipe Apple : aucun secret ici.
  const projectId = process.env.EAS_PROJECT_ID?.trim() || "0067d5f6-b62a-455e-9680-d7624cfd4676";
  const appleTeamId = process.env.APPLE_TEAM_ID?.trim() || "G9WFV7HNV6";
  // Sur EAS, une variable de type fichier donne son chemin ; en local, le fichier à côté de cette configuration.
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim() || "./google-services.json";
  const appleSignIn = flag(process.env.EXPO_PUBLIC_OAUTH_APPLE_ENABLED);
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || undefined;

  const withVariant = (next: ExpoConfig) => (variant === "development" ? withDevCleartext(next) : next);
  return withVariant(withGradleMemory({
    ...config,
    name: variantNames[variant],
    slug: "tartan",
    version: "1.1.0",
    // Une mise à jour à distance ne vise que les binaires au code natif identique : l'empreinte change dès qu'un
    // module natif, un plugin ou une permission change, même sans nouveau numéro de version.
    runtimeVersion: { policy: "fingerprint" },
    ...(projectId ? { updates: { url: `https://u.expo.dev/${projectId}` } } : {}),
    scheme,
    orientation: "portrait",
    icon: "./assets/brand/icon-ios.png",
    userInterfaceStyle: "automatic",
    backgroundColor: BRICK,
    ios: {
      // iOS 18 : l'icône suit le mode sombre et la teinte choisie par l'utilisateur.
      icon: {
        light: "./assets/brand/icon-ios.png",
        dark: "./assets/brand/icon-ios-dark.png",
        tinted: "./assets/brand/icon-ios-tinted.png",
      },
      supportsTablet: false,
      bundleIdentifier: `coach.tartan.app${suffix}`,
      ...(appleTeamId ? { appleTeamId } : {}),
      // Liens universels et identifiants partagés (passkeys, mots de passe enregistrés) : le serveur publie
      // apple-app-site-association avec les deux sections.
      associatedDomains: universalHosts.flatMap((host) => [`applinks:${host}`, `webcredentials:${host}`]),
      ...(appleSignIn ? { usesAppleSignIn: true } : {}),
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: nativePermissions.camera,
        NSMicrophoneUsageDescription: nativePermissions.microphone,
      },
    },
    android: {
      package: `coach.tartan.app${suffix}`,
      // Une session ou un cache hors ligne ne doit pas repartir dans une sauvegarde du téléphone.
      allowBackup: false,
      // Notifications : absent tant que le projet Firebase n'existe pas, l'app se construit quand même.
      ...(existsSync(googleServicesFile) ? { googleServicesFile } : {}),
      adaptiveIcon: {
        foregroundImage: "./assets/brand/adaptive-foreground.png",
        backgroundImage: "./assets/brand/adaptive-background.png",
        // Android 13 : la silhouette des icônes à thème.
        monochromeImage: "./assets/brand/adaptive-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
      permissions: ["android.permission.CAMERA", "android.permission.RECORD_AUDIO"],
      // La galerie passe par le sélecteur système : aucun accès à tous les fichiers.
      blockedPermissions: [
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.SYSTEM_ALERT_WINDOW",
      ],
      // App Links : le serveur doit publier assetlinks.json.
      intentFilters: universalHosts.map((host) => ({
        action: "VIEW",
        autoVerify: true,
        category: ["BROWSABLE", "DEFAULT"],
        data: UNIVERSAL_PATHS.map((pathPrefix) => ({ scheme: "https", host, pathPrefix })),
      })),
    },
    plugins: [
      "expo-router",
      "expo-font",
      "expo-asset",
      "expo-web-browser",
      "expo-updates",
      [
        "expo-audio",
        {
          microphonePermission: nativePermissions.microphone,
          recordAudioAndroid: true,
          enableBackgroundRecording: false,
          enableBackgroundPlayback: false,
        },
      ],
      ["@sentry/react-native/expo", { url: "https://de.sentry.io/", organization: "yoanns-org", project: "tartan" }],
      ...(appleSignIn ? ["expo-apple-authentication"] : []),
      ["expo-secure-store", { faceIDPermission: false }],
      [
        "expo-splash-screen",
        {
          backgroundColor: BRICK,
          image: "./assets/brand/splash.png",
          imageWidth: 240,
          ios: { image: "./assets/brand/wordmark-light.png", imageWidth: 240 },
          resizeMode: "contain",
        },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/brand/notification.png",
          color: BRICK,
          defaultChannel: "seances",
          enableBackgroundRemoteNotifications: false,
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission: nativePermissions.photos,
          cameraPermission: nativePermissions.camera,
          microphonePermission: nativePermissions.microphone,
        },
      ],
      ["expo-video", { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
      // Expo 58 active R8 en version de production. Sentry, la caméra et la connexion Google chargent des classes par
      // réflexion : on garde le comportement d'Expo 55 tant que R8 n'est pas éprouvé sur un téléphone.
      ["expo-build-properties", { android: { enableMinifyInReleaseBuilds: false } }],
    ],
    extra: {
      appVariant: variant,
      apiUrl,
      webUrl: process.env.EXPO_PUBLIC_WEB_URL?.trim() || "https://tartan.coach",
      // Masqués tant que les comptes Apple et Google ne sont pas configurés côté serveur.
      appleSignIn,
      googleSignIn: flag(process.env.EXPO_PUBLIC_OAUTH_GOOGLE_ENABLED),
      googleWebClientId,
      ...(projectId ? { eas: { projectId } } : {}),
    },
  }));
};
