/**
 * Étape B du pipeline : transformer les réponses des sources publiques (data/brut/) en données propres
 * (data/propre/*.json), une liste de lignes par table, avec des contrôles de cohérence.
 */
import { existsSync } from 'node:fs';
import { MANIFESTE } from './chemins.js';
import { constantesBoavizta, constantesHypotheses, constantesOwid } from './extraire/constantes.js';
import { equivalencesHypotheses, equivalencesImpactCo2, equivalencesOwid } from './extraire/equivalences.js';
import { completerFournisseurs, extraireFournisseurs } from './extraire/fournisseurs.js';
import { lireHypotheses } from './extraire/hypotheses.js';
import { extraireMix } from './extraire/mix.js';
import { actifsDansLeNom, extraireModeles } from './extraire/modeles.js';
import { extraireElectriciteOwid } from './extraire/owid.js';
import { extrairePrixEia, extrairePrixEurostat, extraireTauxDollarEuro } from './extraire/prix.js';
import { cheminPropre, ecrireJson, lireJson, lireSourceBrute } from './fichiers.js';
import type { DonneesPropres, LigneSource } from './lignes.js';
import { source, SOURCES } from './sources.js';
import type { LigneManifeste } from './telecharger.js';

const brut = (id: string) => lireSourceBrute(source(id));

async function lignesSources(): Promise<LigneSource[]> {
  const manifeste = existsSync(MANIFESTE) ? await lireJson<LigneManifeste[]>(MANIFESTE) : [];
  return SOURCES.map((s) => {
    const m = manifeste.find((l) => l.id === s.id);
    return {
      id: s.id,
      nom: s.nom,
      url: s.url,
      page: s.page,
      licence: s.licence,
      // Les API n'ont pas de version : on date la réponse enregistrée.
      version: m ? `récupéré le ${m.telechargeLe.slice(0, 10)}` : 'non récupéré',
      sha256: m?.sha256 ?? null,
      telecharge_le: m?.telechargeLe ?? null,
    };
  });
}

/** Contrôles : on préfère s'arrêter que charger des données incohérentes. */
export function controler(d: DonneesPropres): void {
  const erreurs: string[] = [];
  const verifier = (ok: boolean, message: string) => ok || erreurs.push(message);
  const fournisseurs = new Set(d.fournisseurs.map((f) => f.id));
  const zones = new Set(d.mix_electriques.map((m) => m.zone));
  const positif = (v: number | null) => v !== null && Number.isFinite(v) && v > 0;
  for (const f of d.fournisseurs) {
    verifier(zones.has(f.pays), `pas de mix électrique pour le pays de ${f.id} (${f.pays})`);
    verifier(f.pue_bas >= 1 && f.pue_bas <= f.pue_haut, `PUE incohérent pour ${f.id} (${f.pue_bas} – ${f.pue_haut}) : il vaut au moins 1`);
    verifier(f.wue_bas >= 0 && f.wue_bas <= f.wue_haut, `WUE incohérent pour ${f.id} (${f.wue_bas} – ${f.wue_haut})`);
  }
  for (const m of d.modeles) {
    verifier(fournisseurs.has(m.fournisseur), `fournisseur inconnu pour ${m.nom} : ${m.fournisseur}`);
    verifier(m.params_actifs_bas > 0 && m.params_actifs_bas <= m.params_actifs_haut, `paramètres actifs incohérents : ${m.nom}`);
    verifier(m.params_actifs_haut <= m.params_total_haut, `plus de paramètres actifs que de paramètres : ${m.nom}`);
    const t = m.detail.taille;
    verifier(!(m.architecture === 'dense' && t.source === 'huggingface' && actifsDansLeNom(t.depot) !== null),
      `${m.nom} est compté « dense » alors que son nom (${t.source === 'huggingface' ? t.depot : ''}) annonce des experts`);
    verifier(m.prix_sortie_dollar_par_token === null || positif(m.prix_sortie_dollar_par_token), `prix de vente impossible pour ${m.nom} : ${m.prix_sortie_dollar_par_token}`);
    verifier(m.tokens_par_seconde === null || positif(m.tokens_par_seconde), `vitesse impossible pour ${m.nom} : ${m.tokens_par_seconde} tokens/s`);
  }
  for (const c of d.constantes) verifier(Number.isFinite(c.valeur), `constante non numérique : ${c.cle}`);
  for (const m of d.mix_electriques) {
    const valeurs = [m.gwp_kg_par_kwh, m.adpe_kgsb_par_kwh, m.pe_mj_par_kwh, m.eau_l_par_kwh];
    verifier(valeurs.every((v) => Number.isFinite(v) && v >= 0), `valeurs incohérentes pour le mix de ${m.zone}`);
  }
  for (const p of d.prix_electricite) verifier(positif(p.prix_eur_par_kwh), `prix de l’électricité impossible pour ${p.zone} : ${p.prix_eur_par_kwh} €/kWh`);
  for (const s of d.scenarios) verifier(Number.isInteger(s.tokens) && s.tokens > 0, `usage « ${s.id} » sans tokens (${s.tokens})`);
  // Une équivalence sert de diviseur : 0 donnerait « Infinity » à l'écran.
  for (const e of d.equivalences) verifier(positif(e.valeur), `équivalence « ${e.cle} » nulle ou non numérique (${e.valeur})`);
  verifier(zones.has('WOR'), 'pas de mix mondial (WOR)');
  if (erreurs.length > 0) throw new Error(`données incohérentes :\n- ${erreurs.join('\n- ')}`);
}

export async function transformerTout(): Promise<DonneesPropres> {
  const hypotheses = lireHypotheses(await brut('hypotheses'));
  const owid = await brut('owid_energie');
  const boavizta = await brut('boavizta');
  const { modeles, ecartes } = extraireModeles(
    await brut('openrouter_modeles'),
    await brut('huggingface'),
    await brut('tableur_modeles'),
    await brut('openrouter_vitesses'),
  );
  const taux = extraireTauxDollarEuro(await brut('bce_change'), 'bce_change');
  const prix = [
    ...extrairePrixEurostat(await brut('eurostat_electricite'), 'eurostat_electricite'),
    extrairePrixEia(await brut('eia_electricite'), taux.valeur, 'eia_electricite'),
  ];
  const fournisseurs = completerFournisseurs(
    extraireFournisseurs(await brut('tableur_fournisseurs'), 'tableur_fournisseurs'),
    modeles.map((m) => m.fournisseur),
  );

  const donnees: DonneesPropres = {
    sources: await lignesSources(),
    constantes: [...constantesHypotheses(hypotheses), ...constantesBoavizta(boavizta), ...constantesOwid(owid, hypotheses), taux],
    fournisseurs,
    modeles,
    mix_electriques: extraireMix(owid, boavizta, hypotheses),
    prix_electricite: prix,
    electricite_owid: extraireElectriciteOwid(owid, 'owid_energie'),
    scenarios: hypotheses.scenarios.map((s) => ({ ...s, source_id: 'hypotheses' })),
    equivalences: [
      ...equivalencesImpactCo2(await brut('impactco2'), hypotheses),
      ...equivalencesOwid(owid),
      ...equivalencesHypotheses(hypotheses),
    ],
  };
  controler(donnees);
  for (const [table, lignes] of Object.entries(donnees)) {
    await ecrireJson(cheminPropre(table), lignes);
    console.log(`${table.padEnd(18)} ${String(lignes.length).padStart(6)} lignes`);
  }
  const sansVitesse = modeles.filter((m) => m.tokens_par_seconde === null).length;
  console.log(`\n${ecartes.length} modèles du catalogue écartés faute de taille connue (ni Hugging Face, ni tableur).`);
  console.log(`${sansVitesse}/${modeles.length} modèles sans vitesse mesurée par OpenRouter : durée estimée à partir de la taille.`);
  await ecrireJson(cheminPropre('modeles_ecartes'), ecartes);
  return donnees;
}

/** Relit les données propres déjà transformées. */
export async function lireDonneesPropres(): Promise<DonneesPropres> {
  const tables = ['sources', 'constantes', 'fournisseurs', 'modeles', 'mix_electriques', 'prix_electricite', 'electricite_owid', 'scenarios', 'equivalences'] as const;
  const entrees = await Promise.all(tables.map(async (t) => [t, await lireJson(cheminPropre(t))] as const));
  return Object.fromEntries(entrees) as unknown as DonneesPropres;
}
