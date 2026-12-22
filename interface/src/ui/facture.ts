/**
 * La facture, du plus simple au plus précis :
 * - à droite de la carte, le ticket (ticket.ts) : une ligne par jour et le total ;
 * - quand on touche une ligne, `factureDuJour` : ce jour-là en tableaux (postes, types de question, comparaisons) ;
 * - à la fin du mois, `facture` : ce qu'il faut payer, trois comparaisons, une explication ;
 * - quand on la demande, `detailFacture` : le mois dans les mêmes tableaux, et ses jours.
 * Les chiffres viennent du moteur du jeu ; chacun porte `data-info` pour ouvrir sa fiche de calcul.
 */
import { PALIERS, type Pack } from '../../../src/jeu/pack.js';
import { equivalence, gpuParCopie, journeePassee, modeleDe, totalCout, type Couts, type Impacts, type Partie, type PartUsage } from '../../../src/jeu/index.js';
import { entier, esc, nombre } from '../format.js';
import { NOM_IA } from './calculs.js';
import { COURT } from './tableau.js';

const chiffre = (info: string, texte: string) => `<button class="chiffre" data-info="${esc(info)}">${texte}</button>`;
/** Toute une colonne avec le même nombre de décimales, choisi d'après son total : les virgules s'alignent, on compare d'un œil. */
function colonne(total: number) {
  const t = Math.abs(total), d = t >= 100 ? 0 : t >= 10 ? 1 : 2, dire = (v: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v: number) => (v > 0 && v < 0.5 * 10 ** -d ? `< ${dire(10 ** -d)}` : dire(v));
}
const enTout = (v: number) => colonne(v)(v);

/** Où en est le mois facturé : son numéro, combien de jours sont comptés, et s'il est fini. */
function moisFacture(pack: Pack, p: Partie) {
  const n = pack.reglages.joursParMois, fini = p.jour > 0 && p.jour % n === 0 && p.mois.servies > 0;
  return { numero: fini ? p.jour / n : Math.floor(p.jour / n) + 1, jours: fini ? n : p.jour % n, sur: n, fini };
}

/** « Jour 12 », « Mois 1 » : les jours du moteur se comptent depuis zéro, d'un bout à l'autre de la partie. */
export const jourDuMois = (pack: Pack, jour: number) => ({ jour: (jour % pack.reglages.joursParMois) + 1, mois: Math.floor(jour / pack.reglages.joursParMois) + 1 });

const entete = (pack: Pack, p: Partie, titre: string, periode: string) => `
  <header class="entete-facture"><div><h1>${esc(titre)}</h1><p>${esc(periode)}</p></div>
    <p>Datacenter Flopsy<br>${esc(pack.pays.find((x) => x.zone === p.zone)?.nom ?? p.zone)}</p></header>`;

/** Le total, en grand, et une phrase pour dire de quoi il est fait. */
export function aPayer(pack: Pack, c: Couts, recettesDollar: number): string {
  const recettes = recettesDollar / pack.references['prix.dollarsParEuro']!.valeur.bas!, cout = totalCout(c);
  const comparaison = recettes < cout ? 'moins que' : recettes > cout ? 'plus que' : 'autant que';
  return `<p class="a-payer"><span>À payer</span>${chiffre('jauge.argent', `${entier(cout)} €`)}</p>
    <p>${entier(c.materielEuro)} € d’usure des puces et ${entier(c.electriciteEuro)} € d’électricité. Les clients ont payé ${entier(recettes)} € : ${comparaison} ce que coûte le datacenter.</p>`;
}

/** Toujours les mêmes unités dans toute la facture : des litres, des kWh, des kilos (des grammes pour les métaux). */
const COMPARAISONS = {
  eau: { nom: 'Eau', valeur: (i: Impacts) => `${enTout(i.eauL)} L`, cle: 'WATER_PERSON_DAY', texte: 'jours d’eau d’un habitant' },
  energie: { nom: 'Électricité', valeur: (i: Impacts) => `${enTout(i.energieKwh)} kWh`, cle: 'EV_ENERGY_EQ', texte: 'km en voiture électrique' },
  co2: { nom: 'CO₂', valeur: (i: Impacts) => `${enTout(i.gwpKg)} kg`, cle: 'THERMIC_VEHICLE_GHG_EQ', texte: 'km en voiture essence' },
  metaux: { nom: 'Métaux', valeur: (i: Impacts) => `${enTout(i.adpeKgSb * 1000)} g`, cle: 'IPHONE', texte: 'iPhone fabriqués' },
};
/** Ce que ça représente, en choses qu'on connaît. */
export const comparaisons = (pack: Pack, i: Impacts, lesquelles: (keyof typeof COMPARAISONS)[]) => `
  <table class="comparaisons"><thead class="cache"><tr><th>Ressource</th><th>Quantité</th><th>C’est autant que</th></tr></thead><tbody>${lesquelles.map((k) => {
    const c = COMPARAISONS[k];
    return `<tr><th scope="row">${c.nom}</th><td>${chiffre(`jauge.${k}`, c.valeur(i))}</td><td>${chiffre(`eq.${c.cle}`, nombre(equivalence(pack, i, c.cle).valeur))} ${esc(c.texte)}</td></tr>`;
  }).join('')}</tbody></table>`;

/** Ce qu'aurait coûté la même période avec, pour chaque question, la plus petite IA qui suffit. */
export function conseil(sobre: Impacts, reel: Impacts, quand: string): string {
  if (reel.eauL <= 0) return '';
  const ecart = 1 - sobre.eauL / reel.eauL;
  if (Math.abs(ecart) < 0.01) return `<p class="conseil"><b>Bravo, impossible de faire plus sobre ${quand}.</b> Chaque question a été servie par la plus petite IA qui suffit. Pour aller plus loin : un autre refroidissement, ou un autre pays.</p>`;
  if (ecart < 0) return `<p class="conseil"><b>Moins d’eau ${quand},</b> mais des questions ont été confiées à une IA trop petite, et des clients ont été déçus.</p>`;
  return `<p class="conseil"><b>${Math.max(1, Math.round(ecart * 100))} % d’eau en moins</b> ${quand}, si chaque question avait été servie par la plus petite IA qui suffit.</p>`;
}

/**
 * « Le savais-tu ? » : une explication différente chaque mois, calculée avec les chiffres de la partie
 * (puces, eau, pays, taille des IA, refroidissement). Elle tourne quand la partie dure plus longtemps.
 */
function lecon(pack: Pack, p: Partie, mois: number): string {
  const m = p.mois, pays = pack.pays.find((x) => x.zone === p.zone)!;
  const froid = pack.refroidissements.find((r) => r.id === p.decisions.refroidissement)!;
  const vie = Math.round(pack.constantes.dureeDeVieS / (365 * 86400)), puces = m.couts.materielEuro / pack.prixGpuEuro, s = puces >= 2 ? 's' : '';
  const grand = modeleDe(pack, 'grand'), petit = modeleDe(pack, 'petit');
  const gwpExtremes = [...pack.pays].sort((a, b) => a.mix.parKwh.gwp - b.mix.parKwh.gwp);
  const propre = gwpExtremes[0]!, sale = gwpExtremes.at(-1)!;
  // L'eau d'un kWh de calcul : évaporée sur place (WUE) + celle des centrales électriques (PUE × eau du courant).
  const surPlace = froid.wueLParKwh, centrales = froid.pue * pays.mix.eauLParKwh;
  const lecons: [string, string][] = [
    ['L’usure des puces, c’est quoi ?', `Chaque question occupe des puces (GPU) pendant quelques secondes, et une puce ne dure que ${vie} ans. Ce mois-ci, c’est comme si tu avais jeté <b>${nombre(puces, 2)} puce${s} neuve${s}</b>, à ${entier(pack.prixGpuEuro)} € l’une.`],
    ['Où part l’eau ?', `Pour chaque kWh de calcul, <b>${nombre(surPlace)} L</b> s’évaporent dans la tour de refroidissement, et <b>${nombre(centrales)} L</b> sont utilisés par les centrales qui produisent le courant (${esc(pays.nom)}). L’eau n’est pas « détruite », mais elle quitte la rivière et la réserve de la ville.`],
    ['Le pays change tout pour le CO₂', `Un kWh produit en ${esc(propre.nom)} émet <b>${nombre(propre.mix.parKwh.gwp * 1000)} g</b> de CO₂, contre <b>${nombre(sale.mix.parKwh.gwp * 1000)} g</b> en ${esc(sale.nom)} : ${nombre(sale.mix.parKwh.gwp / propre.mix.parKwh.gwp, 2)} fois plus. Les mêmes questions n’ont pas le même impact selon l’endroit où tourne le datacenter.`],
    ['Pourquoi une grande IA coûte autant ?', `${esc(grand.libelle)} a <b>${nombre(grand.modele.paramsTotalMd.haut)} milliards</b> de paramètres : il lui faut <b>${gpuParCopie(pack, 'grand')} puces</b> rien que pour tenir en mémoire. ${esc(petit.libelle)} tient sur <b>${gpuParCopie(pack, 'petit')}</b>. Pour un simple mail, la petite IA répond aussi bien.`],
    ['Refroidir, ça consomme aussi', `Avec le refroidissement choisi, pour 100 kWh de calcul, le datacenter en consomme <b>${nombre(froid.pue * 100)}</b> en tout : ${nombre((froid.pue - 1) * 100)} kWh servent à refroidir les machines. Moins d’eau veut souvent dire plus d’électricité.`],
  ];
  const [titre, texte] = lecons[(mois - 1) % lecons.length]!;
  return `<section class="lecon"><h2>Le savais-tu ? ${esc(titre)}</h2><p>${texte}</p></section>`;
}

/** La facture de fin de mois : l'essentiel, en une page. */
export function facture(pack: Pack, p: Partie): string {
  const { numero, sur } = moisFacture(pack, p), m = p.mois;
  return `<article class="document recu">
    ${entete(pack, p, `Facture du mois ${numero}`, `${sur} jours · ${entier(m.servies)} questions servies`)}
    ${aPayer(pack, m.couts, m.recettesDollar)}
    <h2>Pour la planète, c’est autant que</h2>
    ${comparaisons(pack, m.impacts, ['eau', 'co2', 'metaux'])}
    ${conseil(m.impactsSobres, m.impacts, 'ce mois-ci')}
    ${lecon(pack, p, numero)}
    <footer><button class="principal" data-action="continuer">Continuer : mois ${numero + 1}</button><button class="secondaire" data-action="detail">Voir le détail</button></footer></article>`;
}

// — Les tableaux : les mêmes pour un jour et pour un mois ————————————————————————————————————————————————————————————————
const liste = new Intl.ListFormat('fr', { type: 'conjunction' });
const TITRES = '<th>Eau<small>L</small></th><th>Électricité<small>kWh</small></th><th>CO₂<small>kg</small></th><th>Prix<small>€</small></th>';
const DEFILANT = (tableau: string) => `<div class="defilant"><table class="releve">${tableau}</table></div>`;

/** Ce qu'on facture : un jour, ou un mois. `sobre` : la même chose avec la plus petite IA qui suffit (si on la connaît). */
interface Compte { servies: number; impacts: Impacts; couts: Couts; parUsage: Record<string, PartUsage>; sobre?: { impacts: Impacts; couts: Couts } }

/** Les quatre chiffres d'une ligne, avec les mêmes décimales que le total de leur colonne. */
function colonnes(total: { impacts: Impacts; couts: Couts }) {
  const eau = colonne(total.impacts.eauL), elec = colonne(total.impacts.energieKwh), co2 = colonne(total.impacts.gwpKg), prix = colonne(totalCout(total.couts));
  const nombres = (i: Impacts, c: Couts, info?: string) => {
    const cellule = (g: string, texte: string) => `<td>${info ? chiffre(`${info}.${g}`, texte) : texte}</td>`;
    return cellule('eau', eau(i.eauL)) + cellule('energie', elec(i.energieKwh)) + cellule('co2', co2(i.gwpKg)) + cellule('argent', prix(totalCout(c)));
  };
  return { elec, prix, nombres };
}

/** Ce que tu paies, par type de question, et ce que ça représente. */
function tableaux(pack: Pack, zone: string, c: Compte): string {
  const { elec, prix, nombres } = colonnes(c), puces = c.couts.materielEuro / pack.prixGpuEuro, pays = pack.pays.find((x) => x.zone === zone)!;
  const usages = pack.usages.map((u): [string, string, PartUsage | undefined] => [u.id, COURT[u.id] ?? u.libelle, c.parUsage[u.id]]).filter((x): x is [string, string, PartUsage] => !!x[2] && x[2].questions > 0);
  const lignes = usages.map(([id, nom, u]) => {
    const ias = PALIERS.filter((k) => u.parPalier[k] > 0), principale = [...ias].sort((a, b) => u.parPalier[b] - u.parPalier[a])[0]!;
    return `<tr><th scope="row">${esc(nom)}<small>${liste.format(ias.map((k) => NOM_IA[k]))} IA</small></th><td>${entier(u.questions)}</td>${nombres(u.impacts, u.couts, `ligne.${id}.${principale}`)}</tr>`;
  });
  // Une partie commencée avant cette version : les premiers jours n'ont pas leur détail.
  const connues = usages.reduce((s, [, , u]) => s + u.questions, 0), reste = (f: (i: Impacts) => number) => f(c.impacts) - usages.reduce((s, [, , u]) => s + f(u.impacts), 0);
  if (connues < c.servies * 0.995) lignes.unshift(`<tr><th scope="row">Avant la mise à jour<small>non détaillé</small></th><td>${entier(c.servies - connues)}</td>${nombres({ ...c.impacts, eauL: reste((i) => i.eauL), energieKwh: reste((i) => i.energieKwh), gwpKg: reste((i) => i.gwpKg) }, { electriciteEuro: totalCout(c.couts) - usages.reduce((s, [, , u]) => s + totalCout(u.couts), 0), materielEuro: 0 })}</tr>`);

  return `
    <h2>Ce que tu paies</h2>
    ${DEFILANT(`<thead><tr><th></th><th>Quantité</th><th>Prix unitaire</th><th>Montant<small>€</small></th></tr></thead><tbody>
      <tr><th scope="row">Électricité</th><td>${elec(c.impacts.energieKwh)} kWh</td><td>${chiffre(`pays.${zone}.prix`, `${nombre(pays.prixElectriciteEuroParKwh)} €`)}</td><td>${prix(c.couts.electriciteEuro)}</td></tr>
      <tr><th scope="row">Usure des puces</th><td>${nombre(puces, 4)} puce${puces >= 2 ? 's' : ''}</td><td>${chiffre('prix.gpuDollar', `${entier(pack.prixGpuEuro)} €`)}</td><td>${prix(c.couts.materielEuro)}</td></tr>
    </tbody><tfoot><tr><th scope="row">À payer</th><td></td><td></td><td>${chiffre('jauge.argent', prix(totalCout(c.couts)))}</td></tr></tfoot>`)}

    <h2>Par type de question</h2>
    ${DEFILANT(`<thead><tr><th></th><th>Questions</th>${TITRES}</tr></thead><tbody>${lignes.join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th><td>${entier(c.servies)}</td>${nombres(c.impacts, c.couts, 'jauge')}</tr>
      ${c.sobre ? `<tr class="sobre"><th scope="row" colspan="2">Avec la plus petite IA qui suffit</th>${nombres(c.sobre.impacts, c.sobre.couts)}</tr>` : ''}</tfoot>`)}

    <h2>C’est autant que</h2>
    ${comparaisons(pack, c.impacts, ['eau', 'energie', 'co2', 'metaux'])}`;
}
const AIDE = '<p class="sous">Touche un chiffre pour voir son calcul et sa source.</p>';

// — La facture d'un jour ——————————————————————————————————————————————————————————————————————————————————————————————————
/** Le compte d'un jour passé ; null si on ne l'a plus (un mois déjà payé, dans une partie d'une ancienne version). */
function compteDuJour(pack: Pack, p: Partie, jour: number): (Compte & { refusees: number }) | null {
  const j = journeePassee(pack, p, jour);
  if (j) return { ...j, sobre: { impacts: j.impactsSobres, couts: j.coutsSobres } };
  const ligne = p.mois.jours.find((x) => x.jour === jour);
  return ligne ? { ...ligne, parUsage: {} } : null;
}
export const jourConnu = (pack: Pack, p: Partie, jour: number) => compteDuJour(pack, p, jour) !== null;

/** La facture d'un seul jour (`jour` compté depuis zéro), avec de quoi passer au jour d'avant ou d'après. */
export function factureDuJour(pack: Pack, p: Partie, jour: number): string {
  const c = compteDuJour(pack, p, jour), { jour: n, mois } = jourDuMois(pack, jour);
  const vers = (j: number, texte: string) => (j >= 0 && j < p.jour && jourConnu(pack, p, j) ? `<button class="secondaire" data-action="jour" data-jour="${j}">${texte}</button>` : `<button class="secondaire" disabled>${texte}</button>`);
  const pied = `<footer><button class="principal" data-action="fermer">Fermer</button><span class="d-un-jour-a-l-autre">${vers(jour - 1, 'Jour d’avant')}${vers(jour + 1, 'Jour d’après')}</span></footer>`;
  if (!c) return `<article class="document facture-detail">${entete(pack, p, `Facture du jour ${n}`, `Mois ${mois}`)}<p>Le détail de ce jour n’a pas été gardé.</p>${pied}</article>`;
  const froid = pack.refroidissements.find((r) => r.id === p.decisionsPassees[jour]?.refroidissement);
  return `<article class="document facture-detail">
    ${entete(pack, p, `Facture du jour ${n}`, `Mois ${mois} · ${entier(c.servies)} questions${c.refusees > 1 ? `, ${entier(c.refusees)} sans réponse` : ''}`)}
    ${tableaux(pack, p.zone, c)}
    ${froid ? `<p>${esc(froid.nom)} ce jour-là : ${chiffre(`refroidissement.${froid.id}`, `${nombre(froid.wueLParKwh)} L`)} d’eau évaporée par kWh de calcul.</p>` : ''}
    ${AIDE}${pied}</article>`;
}

// — La facture détaillée du mois ————————————————————————————————————————————————————————————————————————————————————————
export function detailFacture(pack: Pack, p: Partie): string {
  const { numero, jours, sur, fini } = moisFacture(pack, p), m = p.mois;
  const haut = entete(pack, p, `Facture du mois ${numero}`, fini ? `${sur} jours` : jours ? `En cours : ${jours} jour${jours > 1 ? 's' : ''} sur ${sur}` : 'Le mois commence');
  const pied = '<footer><button class="principal" data-action="fermer">Fermer</button></footer>';
  if (!m.servies) return `<article class="document facture-detail">${haut}<p>La première journée n’est pas encore finie. La facture se remplit à la fin de chaque jour.</p>${pied}</article>`;
  const { nombres } = colonnes(m), sansReponse = m.jours.some((j) => j.refusees > 1);
  return `<article class="document facture-detail">${haut}
    ${tableaux(pack, p.zone, { ...m, sobre: { impacts: m.impactsSobres, couts: m.coutsSobres } })}
    <h2>Jour par jour</h2>
    ${DEFILANT(`<thead><tr><th></th><th>Questions</th>${sansReponse ? '<th>Sans réponse</th>' : ''}${TITRES}</tr></thead><tbody>${m.jours.map((j) => `
        <tr><th scope="row"><button class="vers-jour" data-action="jour" data-jour="${j.jour}">Jour ${jourDuMois(pack, j.jour).jour}</button></th><td>${entier(j.servies)}</td>${sansReponse ? `<td>${entier(j.refusees)}</td>` : ''}${nombres(j.impacts, j.couts)}</tr>`).join('')}</tbody>`)}
    ${AIDE}${pied}</article>`;
}
