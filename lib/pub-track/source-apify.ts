/**
 * LA RELANCE DE PUB TRACK PAR UN FOURNISSEUR (15/12/2026) : Apify, en attente de l'accord de Martin.
 *
 * Pourquoi : depuis le 02/11/2026, Meta répond 403 au robot de nuit (adresses GitHub) et la base ne reçoit plus
 * aucune pub. Le refus de Meta se respecte (décision du 29/10/2026) : on ne maquille pas le robot, on ne change
 * pas d'adresse pour passer. La relance passe donc par un fournisseur de données qui livre les pubs de la
 * bibliothèque publique Meta (un « acteur » Apify, payé à la pub lue, environ 0,50 à 1 dollar les 1 000).
 *
 * Les acteurs Apify de la bibliothèque Meta les plus utilisés (`curious_coder~facebook-ads-library-scraper`,
 * `harshmaur~facebook-ads-library-scraper`) prennent la même entrée (`urls`, `count`, `limitPerSource`) et
 * rendent chaque pub dans la forme NATIVE de Meta (`ad_archive_id`, `page_id`, `snapshot`, `start_date`,
 * `is_active`, `collation_count`...). Elle passe donc par le MÊME traducteur que la collecte de nuit
 * (`versLigne`, analyser-reponse.ts) : mêmes catégories, niches, clés de groupe et règles. Une pub livrée au
 * format `PubFournie` (docs/SOURCE-AUTORISEE.md) est aussi acceptée.
 *
 * Fonctions PURES, testées dans `tests/source-apify.test.ts`. Le réseau est dans scripts/pub-track/collecter-apify.ts.
 */
import { fusionner, versLigne, type LignePub } from '../../scripts/pub-track/analyser-reponse';
import { defautPubFournie, versLigneFournie, type PubFournie } from './source-autorisee';

/** Le réglage de la relance : le SEUL endroit où il se règle. */
export const APIFY = {
  /** L'acteur par défaut (remplaçable par la variable du dépôt APIFY_ACTEUR, même entrée et même sortie). */
  acteurDefaut: 'curious_coder~facebook-ads-library-scraper',
  /** Pubs lues par jour par défaut : l'objectif de Martin est 1 000 pubs par jour, avec de la marge pour les doublons. */
  pubsParJour: 1500,
  /** Jamais plus, quoi qu'on demande au lancement : c'est la garde de dépense. */
  pubsParJourMax: 3000,
  /** Pubs prises au plus par recherche (pays, mots) : au-delà, une recherche ramène surtout les mêmes annonceurs. */
  pubsParRecherche: 60,
  /** Prix estimé pour 1 000 pubs, en dollars, si la variable APIFY_PRIX_1000 n'est pas posée (tarif « Starter »). */
  prix1000Defaut: 0.75,
  /** Attente totale d'un lancement chez Apify, en minutes, avant d'abandonner (l'acteur est alors arrêté). */
  attenteMaxMinutes: 40,
} as const;

/** Une recherche à confier au fournisseur. */
export interface RechercheApify {
  pays: string;
  mot: string;
  /** L'adresse de recherche de la bibliothèque publique Meta (même construction que la collecte de nuit). */
  url: string;
}

/** Le nombre de pubs demandé, borné : jamais au-dessus du maximum, jamais négatif. */
export function plafondPubs(demande: unknown): number {
  const n = Math.floor(Number(demande));
  if (!Number.isFinite(n) || n <= 0) return APIFY.pubsParJour;
  return Math.min(n, APIFY.pubsParJourMax);
}

/** Combien de recherches pour atteindre le plafond. */
export function recherchesPourPlafond(plafond: number): number {
  return Math.max(1, Math.ceil(plafond / APIFY.pubsParRecherche));
}

/** L'entrée de l'acteur : une adresse par recherche, le plafond total et le plafond par recherche. */
export function entreeActeur(recherches: readonly RechercheApify[], plafond: number): Record<string, unknown> {
  return {
    urls: recherches.map((r) => ({ url: r.url })),
    count: plafond,
    limitPerSource: APIFY.pubsParRecherche,
  };
}

/** Le plafond de dépense d'un lancement, en dollars : le prix estimé du plafond, plus 20 % de marge. */
export function plafondDepenseUsd(plafond: number, prix1000: number): number {
  return Math.round(((plafond / 1000) * prix1000 * 1.2 + 0.05) * 100) / 100;
}

export function coutEstimeUsd(pubsLues: number, prix1000: number): number {
  return Math.round((pubsLues / 1000) * prix1000 * 100) / 100;
}

/** Le pays et les mots d'une adresse de recherche Meta, ou `null`. */
export function rechercheDeUrl(adresse: unknown): { pays: string; mot: string } | null {
  if (typeof adresse !== 'string') return null;
  try {
    const u = new URL(adresse);
    const pays = (u.searchParams.get('country') ?? '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(pays)) return null;
    return { pays, mot: u.searchParams.get('q') ?? '' };
  } catch {
    return null;
  }
}

/** L'adresse de recherche qui a ramené cette pub, selon les noms de champ des acteurs connus. */
function adresseSource(item: Record<string, unknown>): unknown {
  return item.input_url ?? item.inputUrl ?? item.url ?? item.source_url ?? item.searchUrl;
}

/**
 * Les lignes Pub Track des pubs livrées par l'acteur, une ligne par pub (tous ses pays réunis), la recherche
 * qui l'a ramenée, et le compte des pubs écartées par motif.
 */
export function traduireApify(items: readonly unknown[]): {
  lignes: LignePub[];
  parRecherche: Map<string, { pays: string; mot: string; pubs: number }>;
  ecartees: Record<string, number>;
} {
  const lignes = new Map<string, LignePub>();
  const parRecherche = new Map<string, { pays: string; mot: string; pubs: number }>();
  const ecartees: Record<string, number> = {};
  const ecarter = (motif: string) => {
    ecartees[motif] = (ecartees[motif] ?? 0) + 1;
  };
  for (const brut of items) {
    if (!brut || typeof brut !== 'object') {
      ecarter('pas un objet');
      continue;
    }
    const item = brut as Record<string, unknown>;
    let ligne: LignePub | null = null;
    let recherche: { pays: string; mot: string } | null = null;
    if (item.ad_archive_id != null && item.snapshot && typeof item.snapshot === 'object') {
      recherche = rechercheDeUrl(adresseSource(item));
      if (!recherche) {
        ecarter('recherche inconnue');
        continue;
      }
      ligne = versLigne(item, recherche.pays);
    } else if (!defautPubFournie(item)) {
      ligne = versLigneFournie(item as unknown as PubFournie);
    } else {
      ecarter('format inconnu');
      continue;
    }
    if (!ligne) {
      ecarter('illisible');
      continue;
    }
    if (recherche) {
      const cle = `${recherche.pays} · ${recherche.mot}`;
      ligne = { ...ligne, requete: cle };
      const r = parRecherche.get(cle) ?? { ...recherche, pubs: 0 };
      r.pubs += 1;
      parRecherche.set(cle, r);
    }
    const deja = lignes.get(ligne.id_source);
    lignes.set(ligne.id_source, deja ? { ...fusionner(deja, ligne), requete: deja.requete ?? ligne.requete } : ligne);
  }
  return { lignes: [...lignes.values()], parRecherche, ecartees };
}

/** Un refus du fournisseur : clé refusée, crédit épuisé, accès interdit ou trop de demandes. On s'arrête là. */
export function estRefusApify(statut: number): boolean {
  return statut === 401 || statut === 402 || statut === 403 || statut === 429;
}

/** Les états finaux d'un lancement Apify. */
export const FINS_APIFY = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'] as const;
