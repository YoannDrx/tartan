# Tester Tartan

Les volumes et résultats datés vivent dans [ETAT.md](../ETAT.md), avec le commit, le runtime et les limites de preuve ; ils ne sont pas une garantie de couverture exhaustive. Les comptes sont dans [comptes.md](comptes.md), les tests à écrire dans [automatisation.md](automatisation.md).

L’[audit de décembre](audit-decembre.md) donne les résultats par parcours et les limites de preuve. Le [tableau du lancement de novembre](recette-lancement-testeurs.md) reste une référence historique. Pour vérifier le lien commun en local, lancer `E2E_PROD=1 corepack pnpm test:e2e installation.spec --project=desktop`. Le parcours change trois fois la largeur. L’autorisation Apple est simulée et le test ne demande aucune clé de fournisseur.

## Les niveaux

| Niveau      | Outil                                               | Prouve                           | Ne prouve pas                |
| ----------- | --------------------------------------------------- | -------------------------------- | ---------------------------- |
| Règle pure  | Vitest, `packages/domain`                           | Le calcul                        | Rien du reste                |
| Service     | Vitest + Postgres réel, `apps/web/tests`            | Droits, écritures, transactions  | La route, la validation HTTP |
| Handler     | Vitest, `route.ts` importé                          | Authentification et format       | Le serveur réel              |
| Parcours    | Playwright, build de production                     | L'écran, la CSP, l'accessibilité | Le prestataire, simulé       |
| Natif       | Vitest (modules purs), Maestro (simulateur)         | Logique, parcours simulés        | Le téléphone physique        |
| Prestataire | Sandbox Stripe, `eval:planner --live`, `mux-poc.ts` | L'API réelle                     | Le parcours complet          |
| Réel        | [Recette manuelle](recette-reelle.md)               | Tout                             | C'est du temps humain        |

## Commandes

| But                               | Commande                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| Tout l'unitaire                   | `pnpm test`                                                                                        |
| Un fichier web                    | `pnpm --filter @tartan/web exec vitest run tests/auth.test.ts`                                     |
| Mobile                            | `pnpm --filter @tartan/mobile test`                                                                |
| Qualité                           | `pnpm typecheck`, `pnpm lint`, `pnpm design:check`, `pnpm format:check`                            |
| Navigateurs Playwright            | `pnpm --filter @tartan/web exec playwright install --with-deps chromium webkit`                    |
| Parcours en développement         | `pnpm test:e2e`                                                                                    |
| Parcours comme la CI              | `E2E_PROD=1 pnpm test:e2e`                                                                         |
| Balayage sur données remplies     | `E2E_PROD=1 pnpm --filter @tartan/web exec playwright test filled-sweep --project=desktop`         |
| Preuve vidéo                      | `pnpm --filter @tartan/web exec playwright test video-poc --project=desktop` (sans `E2E_PROD`)     |
| Plein écran de l'analyse vidéo    | `pnpm --filter @tartan/web exec playwright test video-fullscreen` (sans `E2E_PROD`)                |
| Collaboration vidéo, Mux simulé   | `E2E_PROD=1 E2E_VIDEO_ENABLED=true pnpm test:e2e e2e/video-collaboration.spec.ts`                  |
| Planificateur, prestataire simulé | `E2E_PROD=1 E2E_AI_PLANNER_ENABLED=true pnpm --filter @tartan/web exec playwright test ai-planner` |
| Évaluation IA hors réseau         | `pnpm --filter @tartan/web eval:planner`                                                           |
| Mesure IA de bout en bout, simulée | `AI_PLANNER_FAKE_PROVIDER=true pnpm --filter @tartan/web eval:planner:e2e --examples`              |
| Sandbox Stripe                    | Voir [stripe.md](../plans/stripe.md)                                                               |

## Relecture technique du catalogue

`corepack pnpm --filter @tartan/web exercise:review` génère `.local/exercise-catalog-review.html` et son manifeste, hors Git. Ouvrir le HTML dans un navigateur : les 150 textes sont consultables sans réseau, filtrables par nom, famille et état de relecture. Le coach indique son nom, choisit « Texte acceptable » ou « Corrections demandées » et saisit ses remarques. Les illustrations sont une validation distincte.

Les annotations restent dans le stockage de ce navigateur, pas dans le dépôt ni dans l'application. Garder le même chemin de fichier et le même navigateur pour reprendre. Exporter régulièrement les avis JSON : le mode privé, le nettoyage du navigateur ou un changement d'ordinateur peuvent effacer le stockage local. Un avertissement apparaît si ce stockage est inaccessible ou illisible. Le JSON contient le nom du relecteur, les remarques et les empreintes des contenus : conserver ce fichier hors du dépôt public. Après modification d'une fiche, son avis revient à « À relire » et ses remarques restent disponibles. L'export ne publie ni n'approuve automatiquement une fiche ; il sert à intégrer et vérifier les corrections avant une décision éditoriale explicite.

## Bases locales

`pnpm db:start` crée `tartan` (développement), `tartan_test` (Vitest), `tartan_e2e` (Playwright). À créer et migrer à la main : `tartan_capture` (captures), `tartan_v11_sandbox` (sandbox Stripe). Les suites réinitialisent leur base à chaque lancement.

**Plusieurs sessions sur le même poste.** Elles partagent le serveur Postgres (port 54329) et, par défaut, les bases et le port des parcours : une session qui lance Vitest ou Playwright vide la base de l'autre. Chaque session prend donc les siennes :

```sh
createdb -h localhost -p 54329 -U tartan tartan_<session>        # développement, à mettre dans apps/web/.env
createdb -h localhost -p 54329 -U tartan tartan_<session>_test
createdb -h localhost -p 54329 -U tartan tartan_<session>_e2e
TEST_DATABASE_URL=postgresql://tartan@localhost:54329/tartan_<session>_test pnpm test
E2E_PORT=31xx E2E_DATABASE_URL=postgresql://tartan@localhost:54329/tartan_<session>_e2e E2E_PROD=1 pnpm test:e2e
```

Le serveur de développement prend lui aussi son port (`next dev -p 32xx`, avec `BETTER_AUTH_URL` et `NEXT_PUBLIC_APP_URL` accordés).

## CI (`.github/workflows`)

| Workflow             | Quand                    | Contenu                                                                                              |
| -------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `ci.yml`             | PR, push sur `main`      | Lint, types, tests, design, Playwright sur build de production, preuve vidéo, planificateur simulé   |
| `mobile-native.yml`  | PR mobile, lundi, manuel | `expo-doctor`, prebuild, build Android Release, Maestro sur simulateur iOS et sur émulateur Android, EAS selon le déclencheur |
| `release-mobile.yml` | Manuel                   | `eas update` ou `eas build --auto-submit`                                                            |
| `sauvegarde.yml`     | Chaque nuit              | Copie chiffrée de la base                                                                            |
| `surveillance.yml`   | Toutes les 6 h           | Contrôle de `/api/health` et du site                                                                 |

Hors CI ordinaire : sandbox Stripe, `eval:planner --live`, captures et recette sur téléphones physiques. Maestro compile une app iOS de développement signée ad hoc sur simulateur.

`ci.yml` répartit le travail sur des machines parallèles : « contrôles » (lint, types, tests, design, 30 minutes au plus), trois parts des parcours web (`--shard`, 40 minutes au plus chacune, base et build propres) et « vidéo et planificateur ». Le job `quality`, exigé par la protection de `main`, n'est vert que si tous les autres le sont. L'installation des navigateurs s'arrête au bout de 10 minutes. Si les dépôts Ubuntu ne se résolvent plus depuis le serveur GitHub, une étape de secours demande leur adresse à un résolveur public avant l'installation. Une CI qui dépasse ces durées est figée, pas lente : lis le journal de l'étape en cours avant de relancer.

## Drapeaux

| Variable | Effet |
| --- | --- |
| `E2E_PROD` | `next build` puis `next start`. Active CSP et hors ligne, désactive `video-poc` et `video-fullscreen` |
| `E2E_DATABASE_URL` | Base des parcours, défaut `tartan_e2e` |
| `E2E_PORT` | Port du serveur des parcours, défaut 3100 |
| `TEST_DATABASE_URL` | Base de Vitest, défaut `tartan_test` |
| `E2E_AI_PLANNER_ENABLED=true` | Ouvre le planificateur simulé |
| `E2E_DISABLE_ADMIN_STEP_UP`, `E2E_DISABLE_RATE_LIMIT` | Posées par la configuration de Playwright, interdites en production |
| `E2E_MAIL_DIR` | Posée par la configuration de Playwright : le serveur y dépose chaque e-mail (destinataire, objet, lien), le parcours suit le vrai lien avec `emailLink` de `e2e/mail.ts`. Un dossier temporaire par port, hors du dépôt. Interdite en production |
| `RUN_STRIPE_SANDBOX=1` | Autorise la suite sandbox ; `STRIPE_SANDBOX_ACCOUNT` doit désigner localement le compte attendu |
| `RUN_STRIPE_BROWSER=1` | Ajoute les deux parcours Chrome sur Checkout, facture et portail réels de sandbox, hors CI |
| `CAPTURE_BASE_URL` | Mode captures : sans serveur ni réinitialisation |
| `VIDEO_DEV_MP4_URL` | Clip local à la place de Mux, inerte en production |
| `E2E_SHOTS_DIR` | Dossier hors dépôt des captures de recette vidéo et installation |
| `E2E_VIDEO_ENABLED=true` | Dirige le SDK Mux vers le serveur simulé et active les webhooks de recette comme en CI. Les clés de lecture du poste sont neutralisées pour tester le repli sur le geste et la photo. |

## Pièges

- Le serveur Playwright coupe les invitations de bêta et neutralise l’accès au stockage privé et la clé privée Apple. L’accord iOS du test d’installation est simulé en base. Pour le parcours `catalog-video`, la présence d’une clé de lecture locale rendrait la vidéo fictive prioritaire et masquerait la photo à vérifier.

- Hors CI, `reuseExistingServer` réutilise un serveur déjà lancé sur le port des parcours (3100, ou `E2E_PORT`), avec ses variables : arrête-le avant de changer de drapeau.
- `globalSetup` fait un `prisma migrate reset --force` de la base E2E à chaque lancement.
- `enforceRateLimit` n'a pas de contournement en E2E : utilise des adresses différentes.
- Les limites de débit de la connexion sont coupées dans les parcours (tous les essais viennent de la même adresse IP) : elles sont tenues dans `tests/auth-rate-limit.test.ts`, limiteur allumé, sur le vrai serveur d'authentification.
- Dans un parcours, le champ du mot de passe se vise par son libellé exact (`getByLabel("Mot de passe", { exact: true })`) : le bouton « Afficher le mot de passe » porte presque le même nom.
- Un test d'administration doit utiliser une adresse de `ADMIN_EMAILS` dans `playwright.config.ts`, ou compléter cette liste.
- Les tests de passkey ne tournent que sous Chromium, avec l'authentificateur virtuel (`e2e/admin-passkey.spec.ts`).
- Sans `RESEND_API_KEY`, `next dev` écrit dans la console le sujet de chaque e-mail et son lien d'action (`[e-mail local] … → …`) : un lien de connexion, de vérification ou d'invitation se joue en le recopiant.
- Tests hors ligne de `terrain.spec.ts` : `E2E_PROD` obligatoire.
- Les webhooks se testent avec une **vraie signature** : modèle dans `tests/mux-webhook.test.ts`.
- Mouvement réduit : `await page.emulateMedia({ reducedMotion: "reduce" })`, puis `expectNoMotion(page)` de `e2e/helpers.ts`. Tout écran animé y passe ; modèle dans `e2e/reduced-motion.spec.ts`.

## Maestro

Installé par le job `maestro` de la CI mobile ; installation locale nécessaire pour le rejouer. Depuis `apps/mobile`, après `pnpm db:start`, migration, `DEMO_PASSWORD=… pnpm db:seed`, `pnpm dev` et un build de développement sur simulateur :

```sh
maestro test -e APP_ID=coach.tartan.app.dev -e COACH_EMAIL=… -e ATHLETE_EMAIL=… -e NO_AGE_EMAIL=… -e PASSWORD=… .maestro
```

Le dossier `.maestro/destructive/` n'est pas lu par cette commande. Il contient `account-delete.yml`, qui supprime réellement le compte donné : à lancer seul, sur un compte jetable créé pour l'occasion, jamais avec `COACH_EMAIL`, `ATHLETE_EMAIL` ni un compte de production.

```sh
maestro test -e APP_ID=coach.tartan.app.dev -e DISPOSABLE_EMAIL=… -e PASSWORD=… .maestro/destructive/account-delete.yml
```

Le dossier `.maestro/once/` n'est pas lu non plus : ses parcours d'athlète autonome (`personal-signup`, `history-share`) ouvrent un espace personnel ou acceptent une invitation, et ne se rejouent pas sur le même compte. La CI crée leurs comptes (`SOLO_EMAIL`, `SHARER_EMAIL`, et `NOSPACE_EMAIL` pour `no-space-account`), les lance seuls, puis vérifie la base.

Le script `maestro:test` ne transmet pas ces variables. Les parcours exigent des séances issues de la graine ; l'absence de données ne doit pas les faire passer. Le job iOS exécute les flux de `.maestro/config.yaml`, le job Android ceux de `.maestro/config-android.yaml`, puis la suppression d'un compte jetable, vérifiée en base.

Sur iOS, un flux en échec est rejoué une fois, seul, à la fin du passage : sur le simulateur partagé, un flux différent tombait à chaque passage alors qu'il passait aux autres. Le job ne reste vert que si chaque rejeu passe ; ses rapports sont dans `maestro-retry-<flux>` de l'artefact `maestro`. Un rejeu signalé en avertissement sur plusieurs PR de suite désigne un flux à rendre stable, pas un aléa.

## Matrice des écrans

`apps/web/e2e/screens.ts` liste chaque page, les rôles qui l'ouvrent et les parcours ou tests qui la prouvent. `tests/screen-matrix.test.ts` échoue pour toute page absente de la liste, ou pour un écran à paramètre sans preuve qui l'ouvre : une nouvelle page s'ajoute à la matrice dans la même PR. `e2e/screen-matrix.spec.ts` visite chaque écran sans paramètre, en visiteur, coach puis athlète, à 390, 768 et 1440 px, en mouvement réduit : aucune erreur, aucun débordement, axe vert. La console d'administration reste prouvée par `admin-console.spec.ts` (passkey requise).

La matrice tourne sur un espace vide. `e2e/filled-sweep.spec.ts` reprend le même contrôle sur un espace rempli par `demo:fill <e-mail> --groupe <n>` (30 puis 40 athlètes, une semaine de neuf séances publiées) : `/suivi`, `/athletes`, `/calendrier` et le détail d'une séance, aux trois largeurs, puis la recherche par nom, les tranches et l'en-tête collant ; sur le détail d'une séance, les tranches et la recherche des retours et de l'appel, et le lien vers un athlète au-delà de la première tranche. Avec `E2E_SHOTS_DIR`, il range ses captures hors du dépôt. En local, `demo:fill <e-mail> --groupe 120` prépare un grand groupe pour mesurer ; `--retirer` l'enlève.

Pour la règle de taille des cibles, `expectAccessible` ignore une cible recouverte à cet instant par une barre fixe ou collante (navigation du bas, barre de publication) : elle n'est pas trop petite, elle est sous la barre. Toutes les autres règles la contrôlent.

## Couverture par domaine

« Complet » : parcours ou handler réel. « Service » : seul le service est testé.

| Domaine             | Web                                          | API native                | Mobile natif                     | Manque principal                        |
| ------------------- | -------------------------------------------- | ------------------------- | -------------------------------- | --------------------------------------- |
| Connexion, âge      | Complet                                      | Complet                   | Maestro                          | Google et Apple sans test               |
| Invitations         | Groupe et invitation nominative              | Service                   | Lien testé sur simulateur        | Réception réelle des invitations        |
| Séances, calendrier | Parcours automatisés                         | Routes testées            | Constructeur sur simulateur      | Terrain et nouveau constructeur F4      |
| Suivi, athlète      | Complet                                      | Partiel                   | Maestro                          | Routes `athlete/*`, `tracking` (T04)    |
| Force, progression  | Services et pages remplies                   | Routes et permissions     | Modules purs                     | Valeurs et provenance en recette réelle |
| Phases              | Parcours automatisés                         | Routes testées            | Maestro                          | Appareil physique                       |
| Vidéo               | Parcours avec clip simulé                    | Services et webhook signé | Capture sur simulateur           | Mux réel, upload athlète F6             |
| Planificateur IA    | Parcours, génération simulée                 | Handler                   | Maestro avec fournisseur factice | Qualification réelle F5                 |
| Notifications       | Centre et services                           | Services                  | Modules purs                     | Livraison et push physiques             |
| Facturation         | Page abonnement, services et sandbox séparée | Webhooks signés           | Sans objet                       | Checkout navigateur et paiement réel    |
| Suppression, export | Parcours et services                         | Routes testées            | Suppression jetable en CI        | Prestataires et appareil physique       |
| Administration      | Actions, accès et fiches                     | Sans objet                | Sans objet                       | Opérations réelles contrôlées           |
| Site, légal         | Complet                                      | Sans objet                | Pages `/mobile/*`                | T25                                     |
| Hors ligne          | Complet en `E2E_PROD`                        | Sans objet                | File, simulateur                 | Stade réel                              |

Point structurel : les server actions (`*.action.ts`) ne sont couvertes que par l'interface, et les parcours Maestro ne remplacent pas la recette sur appareil physique.
