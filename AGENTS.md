# Tartan : règles pour les agents

Ce fichier vaut pour tout agent de développement, Codex comme Claude. Il est la seule source des règles du dépôt.

Tartan est l'application de préparation physique du coach et de son groupe, ancrée dans l'athlétisme. V1 réservée aux adultes, en France. Web et PWA d'abord, iOS et Android ensuite.

## Par où commencer

Lis dans cet ordre, avant toute modification :

1. [docs/ETAT.md](docs/ETAT.md) : où on en est, ce qui est prouvé, ce qui reste à faire.
2. [docs/JOURNAL.md](docs/JOURNAL.md) : les dernières passations entre agents.
3. [docs/README.md](docs/README.md) : la carte des documents. Ouvre seulement le plan de ta tâche.
4. [PRODUCT.md](PRODUCT.md) pour le produit, [DESIGN.md](DESIGN.md) dès que tu touches à l'interface.

## Pile technique

Monorepo pnpm 10, Node 22, via corepack (`corepack pnpm …`).

| Dossier | Rôle |
| --- | --- |
| `apps/web` | Next.js 16 : site, application, API, cron. Prisma 7, Postgres (Neon), Better Auth |
| `apps/mobile` | Expo 58 (React Native 0.88, iOS 16.4 minimum, SDK d’iOS 27) : iOS et Android |
| `packages/domain` | Règles métier pures, avec tests |
| `packages/contracts` | Contrats Zod partagés |
| `packages/api-client` | Client HTTP du mobile |
| `packages/i18n` | Tous les textes |
| `packages/design-tokens` | Toutes les couleurs |

Prestataires : Vercel, Neon, Stripe, Mux, Resend, OpenAI, Sentry, Expo (EAS).

## Commandes

| But | Commande |
| --- | --- |
| Base locale jetable (port 54329) | `pnpm db:start`, puis `pnpm db:migrate` et `pnpm db:seed` |
| Lancer | `pnpm dev` (web et API), `pnpm dev:mobile` (Expo) |
| Contrôles rapides | `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm design:check` |
| Parcours web, comme la CI | `E2E_PROD=1 pnpm test:e2e` |
| Remplir un compte de données fictives | `pnpm --filter @tartan/web demo:fill <e-mail>`, `--retirer` pour les enlever |

Le détail, les comptes de test et les pièges sont dans [docs/tests/README.md](docs/tests/README.md).

## Règles du code

- Aucune requête Prisma hors de `apps/web/src/server/*` et `src/lib`. Tout passe par un service qui appelle `requireOrgMember`. Seule exception : un service public qui ne lit aucune donnée d'espace (aide), limité à ses propres tables, avec une ligne explicite dans la matrice d'accès.
- Les notes privées du coach ne sont jamais sélectionnées pour un athlète.
- Les règles métier pures vont dans `packages/domain`, avec tests. Les contrats vont dans `packages/contracts`.
- Aucun texte en dur : `packages/i18n`. Aucune couleur en dur : `packages/design-tokens`. Le lint le refuse (`apps/web/eslint-rules`). Les textes d'avant la règle sont gelés dans `apps/web/eslint-suppressions.json` : quand tu touches un de ces fichiers, déplace ses textes, puis lance `pnpm --filter @tartan/web lint:prune`. N'ajoute jamais une entrée à cette base.
- Un texte que seule la web app affiche va dans `packages/i18n/src/web/` (`import { w } from "@tartan/i18n/web"`), un fichier par domaine. L'app native ne l'importe jamais (son lint le refuse) : une PR qui ne touche que ce dossier ne relance pas Maestro. Un texte que le mobile affiche aussi reste dans `packages/i18n/src/fr.ts`.
- Aucune donnée de santé dans les journaux, les notifications ou les analyses d'usage. Effort ressenti, douleurs et blessures exigent le consentement santé.
- Migrations additives uniquement. On n'enlève pas une colonne encore lue par un client en circulation.
- Un appel à un SDK asynchrone est toujours attendu, sans `as unknown as`. Le webhook Mux est resté inopérant une semaine à cause de cela.

Dans le code, les commentaires « § 11.4 » renvoient à l'ancien cahier des charges, qui n'est pas dans le dépôt : ils ne sont pas à suivre, et n'en ajoute pas.

## Règles de l'interface

- `DESIGN.md` est la seule source : motifs du stade, groupe d'athlètes, mouvement, interdits. Lis-le avant de toucher un écran.
- Téléphone d'abord : tout écran modifié est conçu à 390 px, puis regardé rendu à 390, 768 et 1440 px, sans débordement, sans erreur axe, et en mouvement réduit.
- Sur iOS et Android, aucune mention de prix, d'offre payante ou de lien d'achat (règles Apple 3.1.1 et Google sur les paiements).

## Règles de sécurité

- **Le dépôt est public.** Aucun secret, identifiant de compte, adresse de base ou donnée réelle dans le code, les docs, les commits, les PR ou les journaux de CI.
- Les secrets vivent sur Vercel, EAS et GitHub. Un agent peut en créer, en poser ou en renouveler par la ligne de commande déjà connectée (`gh secret set`, `vercel env add`, `eas env:create`), en les passant d'un outil à l'autre sans jamais les afficher, les écrire dans un fichier suivi ou les recopier dans un message.
- Hors production, la base de production et une clé Stripe réelle sont refusées au démarrage (`assertEnvIsolation`). Ne contourne pas cette garde.
- Pas d'essai sur la production avec des comptes créés pour l'occasion. Les essais se font en local ou sur la Preview.
- Depuis le 13 novembre 2026, le fondateur autorise l'agent à agir sur ses comptes Vercel, GitHub, EAS et Neon pour mener un lot : créer une ressource (store, variable, build, branche de base), lancer un atelier, un build ou une sauvegarde. L'agent dit ce qu'il a fait et où.
- Restent au fondateur : tout paiement ou changement d'offre payante, tout engagement légal (juriste, médiateur, CGV signées), l'ouverture des inscriptions, et les essais sur ses téléphones. Voir le tableau « Fondateur » de `docs/ETAT.md`.

## Méthode de travail

1. Prends un lot identifié dans `docs/ETAT.md` ou un plan. Un lot, une branche, une PR.
2. Nomme la branche `feat/…`, `fix/…`, `docs/…`, `test/…`. Message de commit en anglais, au format conventionnel.
3. Ne reprends jamais une branche ouverte par un autre agent sans le dire dans le journal.
4. Avant la PR : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm design:check`, et `E2E_PROD=1 pnpm test:e2e` dès qu'un parcours web change.
5. Une PR se fusionne CI verte, avec accord du fondateur. Après fusion, vérifie le déploiement avec `/api/v1/version` et les journaux Vercel.
6. Dans la PR : mets à jour `docs/ETAT.md` et ajoute une entrée à `docs/JOURNAL.md`.

## Ce que veut dire « fait »

Trois niveaux, à ne jamais confondre : **codé**, **testé automatiquement**, **éprouvé en réel**. Écris le niveau atteint, pas l'intention. Une fonction n'est « éprouvée » que vérifiée en production, ou sur la plateforme réelle pour le mobile. Un test qui simule le prestataire ne prouve pas le prestataire.

## La vente

Les inscriptions restent fermées tant que les portes de [docs/plans/commercialisation.md](docs/plans/commercialisation.md) ne sont pas franchies. Le réglage vit dans `/admin/configuration` et n'appartient qu'au fondateur.

La V1 s'arrête au périmètre décrit dans `PRODUCT.md` : tout ajout passe par une décision explicite du fondateur.
