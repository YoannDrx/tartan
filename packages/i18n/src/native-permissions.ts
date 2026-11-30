// Les textes que le système affiche quand l'app native demande une permission. `app.config.ts` les écrit dans les
// binaires : ils font partie de l'empreinte native (`runtimeVersion`). Ce fichier n'importe rien, pour que l'empreinte
// ne change qu'avec eux. Si la configuration lisait `fr.ts`, chaque texte de l'app changerait l'empreinte, et une
// mise à jour à distance n'atteindrait plus les binaires déjà installés.
export const nativePermissions = {
  microphone:
    "Tartan utilise le micro pour les consignes et les débriefs vocaux, la dictée du planificateur et le son des vidéos.",
  photos: "Tartan ouvre ta pellicule pour importer une vidéo ou une photo de profil que tu choisis.",
  camera: "Tartan utilise la caméra pour filmer les entraînements de tes athlètes et pour prendre ta photo de profil.",
} as const;
