# Passation Pub Track (collecte) : à lire en premier

Mis à jour le 15/12/2026 par l'agent de la tâche « Relancer Pub Track avec au moins 1 000 pubs par jour ».

## Où on en est
- Le robot de nuit (`collecte.yml`, six créneaux) tourne mais Meta le refuse (403) depuis le 02/11/2026 : 0 pub nouvelle.
- Base Creafrik (Supabase `adgkontphsmcinovfnpe`) : 24 665 pubs, dernière vue le 02/11/2026 ; TikTok arrêté le 28/10.
- Le classeur IA (`classeur.yml`) tourne mais n'a rien à classer (« 0 pubs »).
- La relance par Apify est codée sur la branche `pub-track-relance-apify` (voir `docs/SOURCE-AUTORISEE.md`, section 5).
  Rien n'est en marche : il faut l'accord de Martin, son compte Apify et le secret `APIFY_TOKEN`.

## Règles de Martin
- Tout ce qui est codé se pousse dans le dépôt au fur et à mesure, sur une branche ; ce fichier et `docs/TACHES-PUB-TRACK.md`
  se tiennent à jour pour que d'autres agents continuent.
- Aucune mise en ligne, aucune tâche programmée, aucune dépense ni abonnement sans son oui.
- Ne pas contourner un refus de Meta (pas de maquillage du navigateur, pas de changement d'adresse pour passer).

## Fichiers utiles
- `lib/pub-track/source-apify.ts`, `scripts/pub-track/collecter-apify.ts`, `.github/workflows/apify.yml`, `tests/source-apify.test.ts`.
- Côté application : `20MOL04/creafrik`, `docs/PLAN-PUB-TRACK-V2.md` et `docs/CAHIER-PUB-TRACK.md`.
