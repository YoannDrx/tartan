# Carte de la documentation

Chaque sujet a un seul document. Si deux documents se contredisent, `ETAT.md` l'emporte sur l'état d'avancement, `AGENTS.md` sur les règles, le code sur le comportement.

## À lire en premier

| Document                       | Pour savoir                                                     |
| ------------------------------ | --------------------------------------------------------------- |
| [../AGENTS.md](../AGENTS.md)   | Les règles du dépôt et la méthode de travail                    |
| [ETAT.md](ETAT.md)             | Où on en est, ce qui est prouvé, ce qui reste à faire, qui agit |
| [JOURNAL.md](JOURNAL.md)       | Ce que le dernier agent a fait et laissé en suspens             |
| [../PRODUCT.md](../PRODUCT.md) | Le produit, les cibles, les décisions                           |
| [../DESIGN.md](../DESIGN.md)   | L'identité visuelle                                             |
| [prompts.md](prompts.md)       | Les consignes prêtes à donner à Codex ou à Claude               |

## Plans de mise en production

| Document                                                       | Contenu                                                                                                                                     |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [plans/audit-et-refonte.md](plans/audit-et-refonte.md)         | Brief du 16 novembre : audit complet et refonte de la web app (mot de passe, planning, vidéo plein écran, listes d'exercices, gestes, logo) |
| [plans/athlete-autonome.md](plans/athlete-autonome.md)         | Athlète autonome (23 novembre 2026) : espace personnel gratuit, aiguillage, partage de l'historique avec un coach, lots AA1 à AA3           |
| [plans/web.md](plans/web.md)                                   | Lots de code, configuration, recette, ouverture de la web app                                                                               |
| [plans/ios.md](plans/ios.md)                                   | De l'archive à l'App Store                                                                                                                  |
| [plans/android.md](plans/android.md)                           | Du compte Google à Google Play                                                                                                              |
| [plans/commercialisation.md](plans/commercialisation.md)       | Portes d'ouverture, offres, lancement, premiers clients                                                                                     |
| [plans/stripe.md](plans/stripe.md)                             | Abonnements, webhooks, sandbox, passage en réel, remboursements, fiscalité                                                                  |
| [plans/direction-artistique.md](plans/direction-artistique.md) | Refonte « Le stade », groupe d'athlètes (le jeu « Tartan Meeting » est retiré depuis le 23 novembre 2026)                                   |

## Tests

| Document                                           | Contenu                                                      |
| -------------------------------------------------- | ------------------------------------------------------------ |
| [tests/audit-decembre.md](tests/audit-decembre.md) | Audit du 29 décembre 2026, parcours par rôle, preuves, priorités et décision de diffusion |
| [tests/recette-lancement-testeurs.md](tests/recette-lancement-testeurs.md) | Historique du candidat de novembre |
| [tests/README.md](tests/README.md)                 | Commandes, couverture par fonction, pièges                   |
| [tests/comptes.md](tests/comptes.md)               | Obtenir chaque rôle et chaque offre pour tester              |
| [tests/automatisation.md](tests/automatisation.md) | Les tests à écrire, classés par risque, avec critères de fin |
| [tests/recette-reelle.md](tests/recette-reelle.md) | Ce qu'un humain doit éprouver à la main, pas à pas           |

## Exploitation

| Document                                                       | Contenu                                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------------- |
| [exploitation/README.md](exploitation/README.md)               | Environnements, variables, déploiement, retour arrière, surveillance |
| [exploitation/incident.md](exploitation/incident.md)           | Conduire un incident, fuite de données comprise                      |
| [exploitation/support.md](exploitation/support.md)             | Canaux, demandes fréquentes, signalements                            |
| [exploitation/sauvegarde.md](exploitation/sauvegarde.md)       | Sauvegarde et restauration de la base                                |
| [exploitation/notifications.md](exploitation/notifications.md) | Livraison des notifications, notes de version                        |
| [exploitation/captures.md](exploitation/captures.md)           | Refaire les captures du site et des stores                           |

## Référence

| Document                                                               | Contenu                                                                                        |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [reference/conformite.md](reference/conformite.md)                     | Données traitées, sous-traitants, exercice des droits, questions juridiques                    |
| [reference/emails.md](reference/emails.md)                             | Tous les e-mails, leurs déclencheurs, la désinscription                                        |
| [reference/onboarding.md](reference/onboarding.md)                     | Parcours d'arrivée du coach et de l'athlète                                                    |
| [reference/fiches-stores.md](reference/fiches-stores.md)               | Textes et formulaires App Store et Google Play                                                 |
| [reference/betas.md](reference/betas.md)                               | Bêtas TestFlight externe et test fermé Play : textes, brouillons Sécurité des données et santé |
| [reference/planificateur-ia.md](reference/planificateur-ia.md)         | Fonctionnement, quotas, évaluation du planificateur IA                                         |
| [reference/references-force.md](reference/references-force.md)         | Références de force et rapprochement des exercices                                             |
| [reference/prescriptions-figees.md](reference/prescriptions-figees.md) | Gel des prescriptions à la publication                                                         |
| [reference/illustrations-exercices.md](reference/illustrations-exercices.md) | Production et contrôle des illustrations des fiches |
| [reference/avatars.md](reference/avatars.md)                           | Photo de profil, recadrage, avatars du groupe et animaux, logo de l'espace                     |

## Comment garder cette documentation juste

- Un fait d'avancement n'est écrit que dans `ETAT.md`. Les plans décrivent la marche à suivre, pas l'état du jour.
- L'historique d'un lot vit dans Git et les PR, pas dans un fichier de plus.
- Un nouveau document n'est créé que s'il ne trouve pas sa place dans cette carte, et il y est ajouté.
- Le dépôt est public : pas d'identifiant de compte, d'équipe, de projet ou de clé dans ces pages.
