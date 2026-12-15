/**
 * LA RELANCE DE PUB TRACK PAR APIFY (15/12/2026). Aucun navigateur ici, aucune lecture directe de Meta.
 *
 * Choisit les recherches du jour (mêmes pays et même mémoire des recherches que la collecte de nuit), les confie à
 * un acteur Apify de la bibliothèque publique Meta, lit ce qu'il rend, et l'écrit par le même chemin que le
 * collecteur (verrou des vidéos compris), puis reclasse et recalcule les scores. Détail : lib/pub-track/source-apify.ts
 * et docs/SOURCE-AUTORISEE.md, section 5.
 *
 * Garde de dépense : le nombre de pubs est plafonné (APIFY.pubsParJourMax) et Apify reçoit aussi un plafond en
 * dollars par lancement (`maxTotalChargeUsd`). Sans la clé APIFY_TOKEN, rien n'est fait et rien n'est dépensé.
 * Un refus d'Apify (401, 402, 403, 429) arrête tout et se signale : pas de nouvel essai.
 *
 *   npx tsx scripts/pub-track/collecter-apify.ts [--pubs 1500] [--pays CI,SN] [--sec]
 *   npx tsx scripts/pub-track/collecter-apify.ts --fichier sortie-apify.json --sec   (une sortie d'acteur déjà téléchargée)
 *
 * Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, R2_*, et :
 *   APIFY_TOKEN       la clé de l'API Apify (secret du dépôt, jamais affichée)
 *   APIFY_ACTEUR      l'acteur (variable du dépôt), par défaut APIFY.acteurDefaut
 *   APIFY_PRIX_1000   le prix réel pour 1 000 pubs de cet acteur (variable), pour le journal et la garde
 *   SOURCE_PUBS_VIDEOS_META=oui   seulement si Martin accepte la recopie de vidéos hébergées chez Meta
 */
import { readFile } from 'node:fs/promises';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { BUDGET_COLLECTE } from '../../lib/pub-track/budget';
import { CATEGORIES_VISIBLES } from '../../lib/pub-track/categorie';
import { estPaysPubTrack, paysDuJour } from '../../lib/pub-track/pays';
import { choisirRequetes, type StatRequete } from '../../lib/pub-track/requetes';
import {
  APIFY,
  coutEstimeUsd,
  entreeActeur,
  estRefusApify,
  FINS_APIFY,
  plafondDepenseUsd,
  plafondPubs,
  recherchesPourPlafond,
  traduireApify,
  type RechercheApify,
} from '../../lib/pub-track/source-apify';
import { configR2, variablesR2Absentes } from '../../services/stockage/r2';
import { classerBase, recalculer, recalculerScores, urlBibliotheque } from './collecter';
import { deposerFile, FileVideos, ligneBilan } from './deposer-videos';
import { ecrireRecherche } from './ecriture';

const API = 'https://api.apify.com/v2';

function arg(nom: string): string | null {
  const i = process.argv.indexOf(`--${nom}`);
  return i >= 0 ? (process.argv[i + 1] ?? '') : null;
}

class RefusApify extends Error {}

async function apify<T>(chemin: string, cle: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${chemin}`, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${cle}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(120_000),
  });
  if (estRefusApify(r.status)) throw new RefusApify(`Apify a refuse (HTTP ${r.status})`);
  if (!r.ok) throw new Error(`Apify : HTTP ${r.status} sur ${chemin.split('?')[0]}`);
  return (await r.json()) as T;
}

interface RunApify {
  id: string;
  status: string;
  defaultDatasetId: string;
}

/** Lance l'acteur, attend sa fin (au plus `APIFY.attenteMaxMinutes`), et rend toutes les pubs de son jeu de données. */
async function lancerActeur(cle: string, acteur: string, entree: Record<string, unknown>, plafond: number, depenseMax: number): Promise<{ items: unknown[]; statut: string }> {
  const q = new URLSearchParams({ maxItems: String(plafond), maxTotalChargeUsd: String(depenseMax), waitForFinish: '60' });
  let run = (await apify<{ data: RunApify }>(`/acts/${encodeURIComponent(acteur)}/runs?${q}`, cle, { method: 'POST', body: JSON.stringify(entree) })).data;
  console.log(`Apify : lancement ${run.id} (${acteur}), ${plafond} pubs au plus, ${depenseMax} $ au plus.`);
  const limite = Date.now() + APIFY.attenteMaxMinutes * 60_000;
  while (!(FINS_APIFY as readonly string[]).includes(run.status)) {
    if (Date.now() > limite) {
      await apify(`/actor-runs/${run.id}/abort`, cle, { method: 'POST' }).catch(() => undefined);
      throw new Error(`Apify : lancement ${run.id} trop long, arrete`);
    }
    run = (await apify<{ data: RunApify }>(`/actor-runs/${run.id}?waitForFinish=60`, cle)).data;
  }
  const items: unknown[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await apify<unknown[]>(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json&limit=1000&offset=${offset}`, cle);
    items.push(...page);
    if (page.length < 1000) break;
  }
  return { items, statut: run.status };
}

const ilYAJours = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

async function main(): Promise<void> {
  const debut = new Date().toISOString();
  const sec = process.argv.includes('--sec');
  const fichier = arg('fichier');
  const cle = process.env.APIFY_TOKEN?.trim() || null;
  const acteur = process.env.APIFY_ACTEUR?.trim() || APIFY.acteurDefaut;
  const prix1000 = Number(process.env.APIFY_PRIX_1000) > 0 ? Number(process.env.APIFY_PRIX_1000) : APIFY.prix1000Defaut;
  const autoriserMeta = process.env.SOURCE_PUBS_VIDEOS_META === 'oui';
  if (!fichier && !cle) {
    console.log('Apify : aucune cle (APIFY_TOKEN absente). Rien n est fait, rien n est depense.');
    return;
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cleSb = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sb: SupabaseClient | null = url && cleSb ? createClient(url, cleSb, { auth: { persistSession: false } }) : null;
  if (!sb && !sec) throw new Error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis');

  let items: unknown[] = [];
  let refus: string | null = null;
  let statutRun = 'fichier';
  const plafond = plafondPubs(arg('pubs'));

  if (fichier) {
    const contenu = JSON.parse(await readFile(fichier, 'utf8')) as unknown;
    items = Array.isArray(contenu) ? contenu : [];
  } else if (cle) {
    // Les recherches du jour : les pays de la nuit (ou ceux demandés), la mémoire des recherches (ce qui rapporte revient).
    const paysDemandes = (arg('pays') ?? '').split(',').map((p) => p.trim().toUpperCase()).filter(estPaysPubTrack);
    const pays = paysDemandes.length ? paysDemandes : paysDuJour(new Date()).map((p) => p.code);
    const memoire = new Map<string, Map<string, StatRequete>>();
    if (sb) {
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from('pub_track_requetes').select('pays, requete, recherches, utiles, derniere').range(de, de + 999);
        if (error) throw new Error(`memoire des recherches : ${error.message}`);
        for (const r of (data ?? []) as { pays: string; requete: string; recherches: number; utiles: number; derniere: string | null }[]) {
          const m = memoire.get(r.pays) ?? new Map<string, StatRequete>();
          m.set(r.requete, { recherches: r.recherches, utiles: r.utiles, derniere: r.derniere });
          memoire.set(r.pays, m);
        }
        if (!data || data.length < 1000) break;
      }
    }
    const nb = recherchesPourPlafond(plafond);
    const parPays = Math.max(1, Math.ceil(nb / Math.max(1, pays.length)));
    const recherches: RechercheApify[] = [];
    for (const p of pays) {
      for (const mot of choisirRequetes(p, memoire.get(p) ?? new Map(), new Date(), parPays)) {
        // Comme la nuit : une recherche sur deux ne prend que les lancements récents.
        const depuis = recherches.length % 2 === 0 ? ilYAJours(BUDGET_COLLECTE.fraicheurJours) : null;
        recherches.push({ pays: p, mot, url: urlBibliotheque(p, mot, depuis) });
      }
    }
    const choisies = recherches.slice(0, nb);
    console.log(`Apify : ${choisies.length} recherches sur ${pays.length} pays, ${plafond} pubs au plus.`);
    if (sec && !sb) {
      for (const r of choisies.slice(0, 5)) console.log(`  ${r.pays} · ${r.mot}`);
    }
    try {
      const r = await lancerActeur(cle, acteur, entreeActeur(choisies, plafond), plafond, plafondDepenseUsd(plafond, prix1000));
      items = r.items;
      statutRun = r.statut;
    } catch (err) {
      if (!(err instanceof RefusApify)) throw err;
      refus = err.message;
    }
  }

  const { lignes, parRecherche, ecartees } = traduireApify(items);
  const cout = coutEstimeUsd(items.length, prix1000);
  console.log(
    `Apify : ${items.length} pubs recues (lancement ${statutRun}), ${lignes.length} retenues, cout estime ${cout} $` +
      `${Object.keys(ecartees).length ? `, ecartees ${JSON.stringify(ecartees)}` : ''}${refus ? `, ARRET : ${refus}` : ''}.`,
  );
  if (refus) console.log(`::warning title=Apify a refuse::${refus}. Collecte arretee, sans nouvel essai.`);
  if (sec) {
    for (const l of lignes.slice(0, 3)) console.log(JSON.stringify({ ...l, apercu_source: l.apercu_source ? '(lien)' : null, video_url: l.video_url ? '(lien)' : null }));
    console.log('--sec : rien n est ecrit, aucune video n est deposee.');
    return;
  }
  if (!sb) return;

  let nouvelles = 0;
  let miniatures = 0;
  const file = new FileVideos();
  if (lignes.length) {
    if (!configR2()) throw new Error(`R2 non configuré (miniatures et vidéos de Pub Track) : variables absentes ${variablesR2Absentes().join(', ')}`);
    const avecMiniature = new Set<string>();
    const budget = { miniatures: BUDGET_COLLECTE.miniaturesParNuit };
    for (let i = 0; i < lignes.length; i += 200) {
      const r = await ecrireRecherche(sb, lignes.slice(i, i + 200), avecMiniature, budget, { file, autoriserMeta });
      nouvelles += r.nouvelles;
      miniatures += r.miniatures;
    }
    // La mémoire des recherches apprend aussi de cette source : ce qui rapporte revient, ce qui échoue sort.
    for (const [cleRecherche, r] of parRecherche) {
      const utiles = lignes.filter((l) => l.requete === cleRecherche && (CATEGORIES_VISIBLES as readonly string[]).includes(l.categorie)).length;
      const { error } = await sb.rpc('pub_track_compter_requete', { p_pays: r.pays, p_requete: r.mot, p_pubs: r.pubs, p_utiles: utiles });
      if (error) console.error(`memoire des recherches : ${error.message}`);
    }
    console.log(`Ecrit : ${lignes.length} pubs (${nouvelles} nouvelles), ${miniatures} miniatures, ${file.taille} videos a ranger.`);
    await classerBase(sb);
    await recalculer(sb);
    await recalculerScores(sb);
    if (file.taille) console.log(ligneBilan(await deposerFile(sb, file, { minutes: 20, plafondOctets: BUDGET_COLLECTE.videosR2PlafondOctets })));
  }

  // `hors_meta` : cette tâche ne parle pas à Meta, elle ne tient jamais le verrou des créneaux de nuit.
  const { error } = await sb.from('pub_track_collectes').insert({
    debut,
    fin: new Date().toISOString(),
    requetes: parRecherche.size,
    pubs_lues: items.length,
    pubs_nouvelles: nouvelles,
    statut: 'hors_meta',
    message: `apify : ${items.length} lues, ${lignes.length} retenues, ${nouvelles} nouvelles, cout estime ${cout} $${refus ? `, arret : ${refus}` : ''}`.slice(0, 300),
  });
  if (error) console.error(`journal : ${error.message}`);
}

if (/collecter-apify\.ts$/.test(process.argv[1] ?? '')) {
  main().catch((err) => {
    console.error('Apify : echec', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
