/**
 * Ligne de commande. Exemples :
 *   npm run calculer -- --fournisseur openai --modele gpt-4o --tokens 400
 *   npm run calculer -- --fournisseur mistralai --modele mistral-small-2603 --scenario write-a-5-page-report --zone FRA
 *   npm run calculer -- --libre --actifs 70 --tokens 400 --pue 1.2 --wue 0.5 --zone FRA
 *   npm run calculer -- --classement --scenario write-an-email --limite 10
 *   npm run calculer -- --modeles --fournisseur mistralai
 * Ajouter --json pour la sortie brute.
 */
import { parseArgs } from 'node:util';
import { ETAPES, valeurAffichee } from '../calcul/etapes.js';
import type { ResultatEquivalence } from '../calcul/equivalences.js';
import type { DetailCalcul, Fourchette } from '../calcul/types.js';
import { listerModeles } from '../db/depots.js';
import { executer } from '../scripts/executer.js';
import { calculerLibre, calculerPourModele, classerModeles, SaisieInvalide } from '../services/calculs.js';

const { values: o } = parseArgs({
  options: {
    fournisseur: { type: 'string' },
    modele: { type: 'string' },
    tokens: { type: 'string' },
    scenario: { type: 'string' },
    zone: { type: 'string' },
    libre: { type: 'boolean' },
    actifs: { type: 'string' },
    total: { type: 'string' },
    pue: { type: 'string' },
    wue: { type: 'string' },
    classement: { type: 'boolean' },
    limite: { type: 'string' },
    modeles: { type: 'boolean' },
    json: { type: 'boolean' },
  },
});

// --- Affichage ------------------------------------------------------------------

const nombre = (v: number) =>
  v === 0 ? '0' : Math.abs(v) >= 0.01 && Math.abs(v) < 1e6 ? v.toLocaleString('fr-FR', { maximumSignificantDigits: 4 }) : v.toExponential(3);
const fourchetteTexte = (bas: number, haut: number) => (bas === haut ? nombre(bas) : `${nombre(bas)} – ${nombre(haut)}`);

function afficherDetail(detail: Fourchette<DetailCalcul>): void {
  let groupe = '';
  for (const etape of ETAPES) {
    if (etape.groupe !== groupe) console.log(`\n${(groupe = etape.groupe)}`);
    const valeur = fourchetteTexte(valeurAffichee(detail.bas, etape), valeurAffichee(detail.haut, etape));
    console.log(`  ${etape.libelle.padEnd(30)} ${valeur.padStart(22)} ${etape.unite.padEnd(7)}  ${etape.formule}`);
  }
}

function afficherEquivalences(eq: Fourchette<ResultatEquivalence[]>): void {
  console.log('\nÉquivalences (* = si 1 % de la population mondiale le faisait chaque jour pendant un an)');
  eq.bas.forEach((e, i) =>
    console.log(`  ${(e.libelle + (e.aGrandeEchelle ? ' *' : '')).padEnd(58)} ${fourchetteTexte(e.valeur, eq.haut[i]!.valeur).padStart(22)} ${e.unite}`),
  );
}

const sortie = (resultat: unknown, texte: () => void) => (o.json ? console.log(JSON.stringify(resultat, null, 2)) : texte());
const nombreOption = (v: string | undefined) => (v === undefined ? undefined : Number(v));

function exigerOptions(...noms: (keyof typeof o)[]): void {
  const manquantes = noms.filter((n) => o[n] === undefined);
  if (manquantes.length > 0) throw new SaisieInvalide(`options manquantes : ${manquantes.map((n) => `--${n}`).join(' ')}`);
}

// --- Commandes ------------------------------------------------------------------

await executer(async (pool) => {
  const db = pool();

  if (o.modeles) {
    const modeles = await listerModeles(db, { fournisseur: o.fournisseur });
    return sortie(modeles, () => modeles.forEach((m) =>
      console.log(`${m.fournisseur.padEnd(16)} ${m.nom.padEnd(48)} ${fourchetteTexte(m.params_actifs_bas, m.params_actifs_haut)} Md actifs`)));
  }

  if (o.classement) {
    const r = await classerModeles(db, { tokens: nombreOption(o.tokens), scenario: o.scenario, zone: o.zone, fournisseur: o.fournisseur, limite: nombreOption(o.limite) ?? 20 });
    return sortie(r, () => {
      console.log(`Du plus sobre au plus gourmand, pour ${r.tokens} tokens :`);
      r.modeles.forEach((m, i) =>
        console.log(`${String(i + 1).padStart(3)}. ${`${m.fournisseur}/${m.modele}`.padEnd(60)} ${fourchetteTexte(m.energieWh.bas, m.energieWh.haut).padStart(18)} Wh`));
    });
  }

  if (o.libre) {
    exigerOptions('actifs', 'tokens', 'pue', 'wue', 'zone');
    const r = await calculerLibre(db, {
      paramsActifsMd: Number(o.actifs), paramsTotalMd: nombreOption(o.total), tokens: Number(o.tokens),
      pue: Number(o.pue), wueLParKwh: Number(o.wue), zone: o.zone!,
    } as Parameters<typeof calculerLibre>[1]);
    return sortie(r, () => {
      console.log(`Modèle de ${o.actifs} Md de paramètres actifs, ${o.tokens} tokens, datacenter ${o.zone}`);
      afficherDetail(r.detail);
      afficherEquivalences(r.equivalences);
    });
  }

  exigerOptions('fournisseur', 'modele');
  const r = await calculerPourModele(db, {
    fournisseur: o.fournisseur!, modele: o.modele!, tokens: nombreOption(o.tokens), scenario: o.scenario, zone: o.zone,
  } as Parameters<typeof calculerPourModele>[1]);
  sortie(r, () => {
    console.log(`${r.entrees.modele.fournisseur}/${r.entrees.modele.nom} — ${r.entrees.tokens} tokens — datacenter ${r.entrees.zone}`);
    afficherDetail(r.detail);
    afficherEquivalences(r.equivalences);
  });
});
