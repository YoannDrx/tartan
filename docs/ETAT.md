# État du projet

Mis à jour le 29 décembre 2026. Toute PR qui change un état met ce fichier à jour.

## Décision de diffusion

**Web en ligne. Diffusion au groupe en attente.** L’[audit de décembre](tests/audit-decembre.md) détaille les preuves par fonction, les écarts et l’ordre de recette. [Procédure de bêta](reference/betas.md) pour le responsable de diffusion. [Journal](JOURNAL.md) pour la passation.

| Surface | Constat du 29 décembre | Prochaine preuve |
| --- | --- | --- |
| Production | `app.tartan.coach` sert `0aca92e8`, comme `main` au début du contrôle. Santé HTTP 200. Les deux créations de compte sont proposées par l’API, conformément à la décision du 23 novembre. Aucun réglage d’inscription modifié. | Après accord et fusion, comparer le SHA, vérifier les journaux et tester l’accès au lien commun. |
| Preview stable | `ff4156aa`, 71 commits derrière la référence de départ. | La Preview de la PR 223 à `553b45ff` répond en bonne santé, avec les deux inscriptions fermées. Vérifier le SHA après chaque mise à jour. |
| iOS | Archive 1.1.0 (36) construite le 29 décembre, signature contrôlée, SDK iOS 27.2. Le dernier envoi consigné à App Store Connect reste le 35. | Transmettre le 36 après validation, contrôler groupe et revue dans App Store Connect, puis installer sur iPhone. |
| Android | APK 1.1.0 (29) signé, déposé et relu dans le stockage privé le 29 décembre. Même certificat que le 28. Aucune publication en table au contrôle. Fichier de repli non vérifié. | Contrôler le 29 dans Admin › Testeurs et les destinataires avant publication, puis installation et mise à jour réelles. Aucun lien Play configuré observé. |
| Liens profonds | Association Apple disponible sur les deux domaines. Association Android en 404. Empreinte du certificat APK ajoutée à `ANDROID_SHA256_FINGERPRINTS` sur Vercel Production, sans redéploiement. | Réponse 200 sur les deux domaines après déploiement, puis ouverture d’une invitation sur appareil. |
| Lot en cours | Branche `fix/recette-groupe-decembre`. Accès par compte vérifié, suivi compact, libellés de connexion, mouvements réduits, copies du planificateur et dépendances. | [Preuves et candidats du lot](tests/audit-decembre.md). Les versions 35 et 28 ne contiennent pas ce lot. |

## Niveau de preuve par fonction

- **Codé** signifie que le comportement existe dans le dépôt. **Testé automatiquement** précise le scénario et les simulations. **Éprouvé en réel** exige le prestataire, le déploiement ou l’appareil visé.
- Le constructeur, le suivi et la vidéo Mux ont des essais web de novembre. Les retours au stade, les notifications sur téléphones et la distribution des nouveaux candidats nécessitent encore un essai réel. La [matrice de décembre](tests/audit-decembre.md) sépare les preuves historiques des vérifications récentes.
- Les contrôles de référence sont dans [tests/README.md](tests/README.md). La [photographie du 1er décembre](https://github.com/YoannDrx/tartan/blob/0aca92e8/docs/ETAT.md) conserve les lots, mesures, décisions techniques et essais historiques. Les numéros de builds et les statuts de novembre qui y figurent ont été remplacés depuis.

## Décisions du fondateur en vigueur

| Date | Décision |
| --- | --- |
| 27 nov. | L'athlète invité par un coach ouvre son carnet personnel pour planifier lui-même, inscriptions fermées comprises ; offert par Tartan, quota du coach intact, séances invisibles du coach ([PRODUCT.md](../PRODUCT.md#décision-du-27-novembre-2026)) |
| 13 nov. | Avant la vente : constructeur à circuits, 150 exercices avec guides et visuels, planificateur à deux modes, remplacés le 21 novembre, vidéo collaborative ([PRODUCT.md](../PRODUCT.md)) |
| 13 nov. | Google Play : compte organisation (D-U-N-S demandé le 14 novembre, réception à confirmer) |
| 13 nov. | Clé OpenAI actuelle conservée volontairement : risque non clos, plafond de dépense à poser |
| 14 nov. | Ouverture sans médiateur pour l'instant, risque accepté ; CGV à compléter à l'adhésion |
| 14 nov. | Accords de traitement acceptés chez tous les prestataires ; avis du juriste obtenu (HDS, Mux aux États-Unis, partage au groupe compris), preuve gardée hors du dépôt |
| 14 nov. | Micro-entreprise non assujettie à la TVA (293 B) ; Stripe Tax reste coupé |
| 14 nov. | Guides marqués « consignes indicatives » ; tracés sur vidéo dans le périmètre de cette version |
| 14 nov. | Quota vidéo propre à chaque athlète : 8 par mois en Découverte, 20 en Coach et Club, hors du quota de l'espace ; maquette du constructeur validée |
| 14 nov. | Les 150 guides textuels relus et approuvés par le fondateur ; 257 illustrations fixes validées ensuite en novembre |
| 21 nov. | Planificateur : un seul champ, l'IA comprend seule si le coach décrit sa séance, donne un objectif ou mêle les deux (remplace les deux modes du 13 novembre). Mention « bêta » retirée sur preuve : corpus neuf noté avec des seuils fixés d'avance, puis essai du fondateur sur la Preview. 40 € d'appels réels en plus des 30 € du 17 novembre, modèle choisi à la mesure ([PRODUCT.md](../PRODUCT.md#décision-du-21-novembre-2026)) |
| 17 nov. | Gestes : moteur refait, chaque fiche de profil et de face, plus un emplacement vidéo par fiche commune. Planificateur : appels OpenAI réels autorisés pour la mesure, 30 € au plus. Production vidée après sauvegarde, sauf le compte administrateur ; essais en production avec les deux adresses du fondateur. Listes d'exercices privées, partage au choix avec les coachs de l'espace. Ajouts au périmètre : onboarding complet du coach et de l'athlète, réglages en rubriques, photo de profil et avatars, espace de démonstration ([PRODUCT.md](../PRODUCT.md#décision-du-17-novembre-2026)) |
| 16 nov. | Le web d'abord, à 100 %, avant les bêtas natives. Ajouts au périmètre : mot de passe défini par l'utilisateur, listes et favoris d'exercices privés au coach, vidéo en plein écran avec éditeur, glisser-déposer du planning avec retour visuel, gestes plus précis et personnage plus fin, nouveau logo ([PRODUCT.md](../PRODUCT.md#décision-du-16-novembre-2026)) |

## Portes d'ouverture

Les inscriptions sont ouvertes. Ces portes suivent la préparation commerciale et les preuves historiques du [plan de commercialisation](plans/commercialisation.md).

| Porte | État |
| --- | --- |
| 1. Juriste | Franchie sur déclaration du fondateur (14 nov.) |
| 2. Médiateur, CGV | Médiateur différé par décision du fondateur ; les CGV disent que ses coordonnées viendront à l'adhésion |
| 3. OpenAI | Accord de traitement accepté ; clé conservée par décision, plafond de dépense à poser |
| 4. Vrai paiement | À éprouver |
| 5. Configuration | Webhooks Stripe et Resend éprouvés ; sondes et passkey de secours restantes |
| 6. Mux, Neon, sauvegardes | Franchie : Neon Launch, sauvegardes privées restaurées, aucun plafond technique Mux, quotas des offres seuls |
| 7. E-mails | Gmail fait ; Outlook et iCloud restants |
| 8. Téléphones | À éprouver |
| 9. Compte neuf sans aide | À éprouver |
| 10. Tests critiques | Franchie le 11 novembre |
| 11. Refonte du 16 novembre | Réévaluer sur le candidat actuel avec le pilote sans aide |

## Ce qui revient au fondateur

1. **Bêta.** Contrôler le groupe et le build dans App Store Connect, saisir les informations de revue, soumettre à Apple et autoriser la liste de diffusion. Confirmer le D-U-N-S et le compte Play organisation avant tout engagement. Le canal APK privé est indépendant de Play.
2. **Terrain.** Essayer sur un iPhone et un Android, puis faire une [recette sans guidage](tests/recette-reelle.md) avec un coach et un athlète adultes. Vérifier capture, lecture, push, changement de compte, installation et reprise hors réseau.
3. **Sécurité et coûts.** Enregistrer une passkey de secours avant de retirer l’amorçage. Confirmer la rotation de la clé OpenAI signalée en novembre et le plafond de dépense proposé de 70 €. Valider l’accès Sentry permettant d’associer les cartes de sources aux builds.
4. **Produit.** Terminer les relectures des guides et des gestes de face et de profil dans `/admin/mouvements`. Les illustrations fixes ont été approuvées séparément. Valider le prototype du personnage si sa morphologie évolue. Essayer vingt consignes du terrain, dont des dictées, sur une Preview identifiée.
5. **Vente.** Décider des engagements légaux et de tout paiement. Vérifier avec le pilote autorisé le paiement réel, la facture, la résiliation et le remboursement. Confirmer les e-mails Outlook et iCloud.

## Choix techniques et arbitrages historiques

| Sujet | Recommandation |
| --- | --- |
| Morphologie du personnage | Plus athlétique (6 à 7 têtes), une seule pour tout le produit, après validation d'un prototype |
| Bibliothèque d'animation | Aucune pour l'instant ; l'agent la propose avec ses raisons s'il la juge indispensable |
| Abonnement web face à Apple (3.1.1) | Soumettre sans achat intégré, repli préparé |
| IA à la première revue Apple | Ouverte, compte de revue en offre Coach (2.5.19) |
| Choix du modèle IA | Fait le 22 novembre, à la mesure : `gpt-6.1-terra` pour comprendre, retrouver et composer une séance décrite ; `gpt-6.2-sol` pour composer ce qui est à proposer et pour réparer ; 0,008 $ par demande en moyenne |
| Mise en veille du calcul Neon de production | Gardée (5 min) ; la désactiver coûte environ 25 $ par mois |

## Risques à garder en tête

- L’ajustement IA d’une copie était refusé en 409. Le nouveau client laisse les modifications manuelles et explique la limite. Les anciens clients gardent l’ancien comportement.
- Une clé signalée comme exposée en novembre reste un risque tant que sa rotation n’est pas confirmée. Garder les secrets hors du dépôt et contrôler les dépenses.
- Une restauration Neon finalisée sur la production a causé la [panne du 13 novembre](exploitation/incident.md#incidents-passés). Tester les restaurations sur une branche isolée.
- Vérifier les webhooks de facturation en sandbox, les sondes de disponibilité et les sauvegardes. Contrôler les notifications réelles sur les deux plateformes et l’accès au compte de revue avant soumission.
- Le balayage automatique passe surtout sur des espaces vides. `filled-sweep.spec.ts` couvre le suivi, les athlètes, le calendrier et le suivi de séance remplis. Les autres cas volumineux et le lecteur vidéo sur appareil restent à éprouver. Surveiller les reprises intermittentes de Maestro iOS et les temps de réponse vidéo.
- La morphologie du personnage touche le site, le film, les e-mails et les guides. Garder une seule référence partagée. Le fichier des suppressions ESLint du web est vide au 29 décembre.

## Hors périmètre de la V1

La liste est dans [PRODUCT.md](../PRODUCT.md#hors-périmètre). Tout ajout passe par une décision du fondateur, consignée là-bas.
