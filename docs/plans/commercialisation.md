# Plan : commercialiser Tartan

La vente ouvre sur le web et la PWA. iOS et Android suivent sans la retarder. L'avancement est dans [../ETAT.md](../ETAT.md).

## Offres

Source unique : `packages/domain/src/plans.ts`, et `packages/domain/src/ai-planner.ts` pour les quotas du planificateur. Pas de chiffre recopié ailleurs dans le code : la page des CGV recopie encore les plafonds, ce que corrige le lot A4.

| Offre | Prix mois / an | Athlètes | Groupes | Coachs | Vidéos par mois | Conservation | IA par mois |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Découverte | Gratuit | 5 | 1 | 1 | 10 | 30 jours | Non |
| Coach | 19 € / 190 € | 30 | Illimités | 2 | 100 | 1 an | 30 propositions, 60 min de dictée |
| Club | 59 € / 590 € | Illimités | Illimités | Illimités | 500 | 3 ans | 150 propositions, 300 min de dictée |

L’espace personnel gratuit est distinct des offres de coach. Il prévoit quatre vidéos, cinq propositions et dix minutes de dictée par mois. En club, les vidéos envoyées par chaque athlète ont leur propre quota mensuel, huit en Découverte et vingt en Coach ou Club.

Essai de 14 jours au premier abonnement d'un espace. Les athlètes ne paient jamais. TVA non applicable (art. 293 B), seuil de franchise à faire confirmer par un comptable : le CA de l'année est visible dans la console.

## Portes de l'ouverture

Le fondateur a ouvert les inscriptions coach et autonome le 23 novembre 2026. L’API publique propose toujours ces deux parcours au 29 décembre. La décision commerciale et les essais de paiement restent séparés. Depuis le 13 novembre, les lots F1 à F7 du plan web précèdent l'ouverture. Le fondateur souhaite différer le médiateur et conserve la clé OpenAI actuelle : ces réserves restent visibles, elles ne sont pas des contrôles réussis.

| # | Condition | Qui |
| --- | --- | --- |
| 1 | Avis écrit du juriste : HDS, vidéos, OpenAI, conservation. Obtenu selon le fondateur le 14 novembre 2026, preuve hors du dépôt | Fondateur |
| 2 | CGV validées, « version de travail » retirée. Médiateur différé par décision du fondateur du 14 novembre 2026, risque accepté | Fondateur, puis agent |
| 3 | Clé actuelle conservée par décision explicite ; risque non clos, plafond de dépense à poser. Accord de traitement accepté (14 novembre 2026) | Fondateur |
| 4 | Vrai paiement, facture, résiliation, remboursement depuis la console | Fondateur |
| 5 | Configuration verte : webhooks, sondes, passkey de secours | Fondateur, agent |
| 6 | Plafond Mux levé, Neon payant, sauvegardes hors de GitHub | Fondateur, agent |
| 7 | E-mails reçus sur Gmail, Outlook, Apple Mail | Fondateur |
| 8 | Recette iPhone et Android (PWA, push web), hors ligne au stade | Fondateur |
| 9 | Compte neuf : de l'inscription au paiement, sans aide | Fondateur |
| 10 | Tests critiques T01 à T08 verts. Franchie le 11 novembre 2026 ; T03 se relance à la main en sandbox avant l'ouverture | Agent |

**« Commercialisable » veut dire :** aucun défaut bloquant ouvert, fonctions annoncées disponibles, livraison des notifications observable, paiement et résiliation éprouvés, récupération des données testée, confidentialité et support opérationnels, validation par de vrais utilisateurs.

## Pilote, avant ou pendant l'ouverture

Six semaines avec un petit groupe réel, point chaque semaine, indicateurs dans `/admin`.

| Indicateur | Cible |
| --- | --- |
| Taux de validation des séances | Plus de 70 % après 4 semaines |
| Délai médian de validation | Moins de 12 h |
| Athlètes actifs | Plus de 80 % |
| Activation sous 7 jours | Plus de 75 % |
| Usage par le coach | Toutes les séances passent par Tartan |

Critère de sortie : plus de 70 % de validation après 4 semaines, et fin des SMS. Sinon, corriger avant de vendre.

Questions à poser au coach : taille du groupe et part d'Android ; séances par semaine, dont en autonomie ; exercices les plus fréquents ; manière de noter charges et tests ; matériel et angle de film ; autres coachs impliqués ; ce qu'il veut voir le lundi matin ; acceptation d'une version imparfaite pendant 6 semaines.

## Le jour de l'ouverture

1. Fin des lots F1 à F7 du plan [web](web.md), preuves et réserves relues.
2. Prévenir les deux espaces pilotes des fonctions activées.
3. Ouvrir les inscriptions dans Configuration, vérifier la landing et un compte neuf.
4. Surveiller 72 heures (plan web, étape 6).

## Après l'ouverture : priorités produit

1. Premier résultat en quelques minutes : séance modèle, publication et invitation dans le même parcours. Avancé avant l'ouverture, lot A9.
2. Constructeur plus progressif : titre, date, groupe et contenu d'abord, le reste ensuite. Lot B8.
3. État fiable après chaque action : enregistré sur l'appareil, en attente, reçu, erreur.
4. Page Aujourd'hui plus contextuelle : revoir une séance validée, repos clair les jours vides. Lot B7.
5. Coaching au téléphone : l'appel aussi évident que sur ordinateur.
6. Aide contextuelle courte et contact visible dans l'app. Avancé avant l'ouverture, lot A12.

Les lots sont décrits dans [web.md](web.md) et [direction-artistique.md](direction-artistique.md).

## Support

Boîte `hello@tartan.coach`. Signalements examinés sous 48 h ouvrées (promesse des conditions). Marche à suivre : [support.md](../exploitation/support.md). Procédure de rapprochement facturation : [stripe.md](stripe.md).
