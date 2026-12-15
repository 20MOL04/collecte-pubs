import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APIFY, coutEstimeUsd, entreeActeur, estRefusApify, plafondDepenseUsd, plafondPubs, rechercheDeUrl, recherchesPourPlafond, traduireApify } from '../lib/pub-track/source-apify';
import { versBrutMeta } from '../lib/pub-track/source-autorisee';

const url = (pays: string, q: string) =>
  `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${pays}&q=${encodeURIComponent(q)}&search_type=keyword_unordered&media_type=all`;

const brut = (id: string, pays: string, q: string) => ({
  ...versBrutMeta({
    id,
    page_id: '998877',
    page_nom: 'Belle Peau CI',
    texte: 'Savon eclaircissant naturel, livraison gratuite a Abidjan. 5000 FCFA',
    titre: 'Commandez sur WhatsApp',
    lien: 'https://wa.me/2250700000000',
    pays: [pays],
    plateformes: ['facebook'],
    date_debut: '2026-12-01',
    active: true,
    image_url: 'https://scontent.example/i.jpg',
    variantes: 4,
  }),
  input_url: url(pays, q),
  scraped_at: '2026-12-15T02:00:00Z',
});

test('le plafond de pubs est borne : defaut, maximum, valeurs absurdes', () => {
  assert.equal(plafondPubs(null), APIFY.pubsParJour);
  assert.equal(plafondPubs('abc'), APIFY.pubsParJour);
  assert.equal(plafondPubs(-5), APIFY.pubsParJour);
  assert.equal(plafondPubs(800), 800);
  assert.equal(plafondPubs(999999), APIFY.pubsParJourMax, 'jamais au-dessus du maximum : c est la garde de depense');
});

test('les recherches couvrent le plafond, et l entree de l acteur porte les deux plafonds', () => {
  assert.equal(recherchesPourPlafond(1500), Math.ceil(1500 / APIFY.pubsParRecherche));
  const e = entreeActeur([{ pays: 'CI', mot: 'livraison gratuite', url: url('CI', 'livraison gratuite') }], 1500);
  assert.deepEqual(e.urls, [{ url: url('CI', 'livraison gratuite') }]);
  assert.equal(e.count, 1500);
  assert.equal(e.limitPerSource, APIFY.pubsParRecherche);
});

test('la depense est plafonnee et estimee sans invention', () => {
  assert.equal(coutEstimeUsd(1500, 0.75), 1.13);
  assert.ok(plafondDepenseUsd(1500, 0.75) >= 1.13 && plafondDepenseUsd(1500, 0.75) <= 1.5);
});

test('le pays et les mots se relisent dans l adresse de recherche', () => {
  assert.deepEqual(rechercheDeUrl(url('sn', 'creme')), { pays: 'SN', mot: 'creme' });
  assert.equal(rechercheDeUrl('pas une adresse'), null);
  assert.equal(rechercheDeUrl('https://www.facebook.com/ads/library/?q=x'), null);
});

test('une pub au format natif de Meta passe par le meme traducteur que la nuit', () => {
  const { lignes, parRecherche, ecartees } = traduireApify([brut('1234567890123', 'CI', 'livraison gratuite'), brut('1234567890123', 'SN', 'savon'), brut('9876543210987', 'CI', 'livraison gratuite')]);
  assert.equal(lignes.length, 2, 'une ligne par pub');
  const l = lignes.find((x) => x.id_source === '1234567890123')!;
  assert.deepEqual(l.pays, ['CI', 'SN'], 'ses pays reunis');
  assert.equal(l.requete, 'CI · livraison gratuite');
  assert.equal(l.variantes_source, 4);
  assert.equal(l.prix_fcfa, 5000);
  assert.equal(parRecherche.get('CI · livraison gratuite')?.pubs, 2);
  assert.equal(parRecherche.get('SN · savon')?.pubs, 1);
  assert.deepEqual(ecartees, {});
});

test('une pub sans recherche connue ou d un format inconnu est ecartee et comptee', () => {
  const sansUrl = { ...brut('1112223334445', 'CI', 'x'), input_url: undefined };
  const { lignes, ecartees } = traduireApify([sansUrl, { bonjour: 1 }, 'texte']);
  assert.equal(lignes.length, 0);
  assert.deepEqual(ecartees, { 'recherche inconnue': 1, 'format inconnu': 1, 'pas un objet': 1 });
});

test('une pub au format PubFournie est acceptee aussi', () => {
  const { lignes } = traduireApify([{ id: '5556667778889', page_id: '42', pays: ['CM'], texte: 'Montre connectee 15000 FCFA livraison Douala' }]);
  assert.equal(lignes.length, 1);
  assert.deepEqual(lignes[0]!.pays, ['CM']);
});

test('un refus d Apify arrete tout : cle, credit, acces, trop de demandes', () => {
  for (const s of [401, 402, 403, 429]) assert.equal(estRefusApify(s), true);
  for (const s of [200, 404, 500]) assert.equal(estRefusApify(s), false);
});
