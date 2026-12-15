# Tâches Pub Track (collecte)

État au 15/12/2026. Cocher ici, dans le dépôt, à chaque pas.

- [x] Mesurer pourquoi Pub Track est en pause (403 de Meta depuis le 02/11/2026, voir la passation).
- [x] Comparer les voies pour 1 000 pubs par jour (tableau, `docs/SOURCE-AUTORISEE.md` section 5).
- [x] Coder la relance Apify sur la branche `pub-track-relance-apify`, à la main seulement, avec garde de dépense et tests.
- [ ] Accord de Martin sur la voie Apify et sur la dépense. (15/12 : il préfère les agents ; voie en attente, elle contourne le refus de Meta.)
- [x] Essai au navigateur d'agent (15/12) : Meta laisse passer, 30 pubs par recherche, 5 à 7 passages par jour pour 1 000. Pas de routine : contournerait le refus de Meta.
- [ ] Décision de Martin sur une voie propre : source autorisée (marchands qui fournissent leurs pubs) ou API officielle Meta.
- [ ] Martin ouvre le compte Apify et pose le secret `APIFY_TOKEN` (et le prix réel dans `APIFY_PRIX_1000`).
- [ ] Essai sans écriture (200 pubs, `sec` = oui), puis essai réel (1 000 pubs). Noter les chiffres ici.
- [ ] Fusionner la branche dans `main` de collecte-pubs (accord de Martin).
- [ ] Avec son oui : rendre la tâche quotidienne (décommenter le `schedule` de `apify.yml`).
- [ ] Décider du robot de nuit Meta : le laisser tenter (il se saute seul après deux refus) ou l'éteindre.
- [ ] Plus tard : API officielle Meta pour l'Occident (Union européenne), gratuite, avec un compte vérifié de Martin.
