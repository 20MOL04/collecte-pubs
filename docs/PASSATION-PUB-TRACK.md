# Passation Pub Track (collecte) : à lire en premier

Mis à jour le 15/12/2026 par l'agent de la tâche « Relancer Pub Track avec au moins 1 000 pubs par jour ».

## Où on en est
- Le robot de nuit (`collecte.yml`, six créneaux) tourne mais Meta le refuse (403) depuis le 02/11/2026 : 0 pub nouvelle.
- Base Supabase de Creafrik : 24 665 pubs, dernière vue le 02/11/2026 ; TikTok arrêté le 28/10.
- Le classeur IA (`classeur.yml`) tourne mais n'a rien à classer (« 0 pubs »).
- La relance par Apify est codée sur la branche `pub-track-relance-apify` (voir `docs/SOURCE-AUTORISEE.md`, section 5).
  Rien n'est en marche : il faut l'accord de Martin, son compte Apify et le secret `APIFY_TOKEN`.
  EN ATTENTE (15/12) : Martin n'en veut pas, et cette voie lit Meta malgré son refus, ce qui heurte la règle
  « ne pas contourner un refus de Meta » ci-dessous. Ne pas la lancer sans une décision écrite de Martin.

## Essai au navigateur d'agent (15/12/2026, 01:21 à 01:24 UTC)
- Martin veut que nos agents navigateur alimentent Pub Track. Essai fait dans le navigateur de l'agent, sans compte Meta.
- Meta a laissé passer les 3 recherches (CI « livraison gratuite » ~6 700 résultats, SN « paiement à la livraison »
  ~2 600, GH « free delivery » ~20 000).
- Sans compte, chaque recherche montre 30 pubs au plus ; « See more » ne charge rien de plus.
- Lire une page de 30 pubs coûte au navigateur environ 140 000 caractères (vidéos, menus) : environ 4 500 par pub.
  Un passage d'agent tient donc 6 à 8 recherches, soit 150 à 200 pubs nouvelles (un agent en avait relevé 136 le 13/12).
- Pour 1 000 pubs par jour : environ 40 recherches, soit 5 à 7 passages par jour.
- Qualité : la recherche par pays mélange des pubs d'ailleurs (GH « free delivery » = pubs indiennes Meesho) ;
  le tri africain existant (`categorie.ts`) reste nécessaire.
- Point de règle : c'est la même collecte que le robot refusé, faite depuis une autre adresse. Cela contourne le refus
  de Meta, contraire à la décision du 29/10/2026 (PLAN-PUB-TRACK-V2.md) et aux conditions de Meta. Aucune routine
  n'a été créée ; rien n'a été écrit dans la base.
- Voies propres restantes : la « source autorisée » (pubs fournies par leurs propriétaires, par exemple les marchands
  Shafrik qui relient leur compte publicitaire), et l'API officielle Meta (pubs politiques hors Union européenne,
  toutes les pubs dans l'Union européenne).

## Règles de Martin
- Tout ce qui est codé se pousse dans le dépôt au fur et à mesure, sur une branche ; ce fichier et `docs/TACHES-PUB-TRACK.md`
  se tiennent à jour pour que d'autres agents continuent.
- Aucune mise en ligne, aucune tâche programmée, aucune dépense ni abonnement sans son oui.
- Ne pas contourner un refus de Meta (pas de maquillage du navigateur, pas de changement d'adresse pour passer).

## Fichiers utiles
- `lib/pub-track/source-apify.ts`, `scripts/pub-track/collecter-apify.ts`, `.github/workflows/apify.yml`, `tests/source-apify.test.ts`.
- Côté application : `20MOL04/creafrik`, `docs/PLAN-PUB-TRACK-V2.md` et `docs/CAHIER-PUB-TRACK.md`.
