/**
 * Les panneaux de l'interface, sous forme de HTML produit à partir de l'état de la partie.
 * Les actions passent par des attributs `data-action` (voir main.ts), les infobulles par `data-info`.
 */
import { PALIERS, type Pack, type Palier } from '../../../src/jeu/pack.js';
import { coutEuro, coutRequete, equivalence, gpuParCopie, LITRES_PAR_PISCINE, modeleDe, totalCout, type Partie } from '../../../src/jeu/index.js';
import { compact, ECHELLES, esc, nombre, pourcent, type Echelon } from '../format.js';
import { ICONES, type NomIcone } from './icones.js';


const jauge = (info: string, icone: NomIcone, nom: string, couleur: string, valeur: string, equiv: string, barre?: number) =>
  `<button class="jauge" style="--c: var(${couleur})" data-info="${info}">
     ${ICONES[icone]}<span class="nom">${esc(nom)}</span><span class="valeur">${valeur}</span>
     ${barre === undefined ? '' : `<span class="barre"><i style="width:${Math.round(Math.max(0, Math.min(1, barre)) * 100)}%"></i></span>`}
     <span class="equiv">${equiv}</span></button>`;

/** Les jauges : une icône, un grand chiffre de largeur fixe, et une équivalence avec la sienne. */
export function jauges(pack: Pack, p: Partie): string {
  const reserveL = pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE;
  const reste = Math.max(0, 1 - p.total.eauL / reserveL);
  const eq = (cle: string) => equivalence(pack, p.total, cle).valeur;
  const valeur = (v: number, echelle: Echelon[]) => { const c = compact(v, echelle); return `<span class="n">${c.nombre}</span><span class="u">${c.unite}</span>`; };
  const petite = (icone: NomIcone, v: number, texte: string) => { const c = compact(v, ECHELLES.sansUnite); return `${ICONES[icone]}<span class="n">${c.nombre}</span>${c.unite ? ` ${c.unite}` : ''} ${texte}`; };
  const pct = (v: number) => `<span class="n">${String(Math.round(v * 100)).padStart(3, '\u2007')}</span><span class="u">%</span>`;
  return `
    <div class="marque">Flopsy<small>Datacenter · ${esc(pack.pays.find((x) => x.zone === p.zone)?.nom ?? p.zone)}</small></div>
    ${jauge('jauge.argent', 'argent', 'Coût', totalCout(p.couts) > 0.8 * pack.reglages.budgetEuro ? '--alerte' : '--metaux', valeur(totalCout(p.couts), ECHELLES.euros), `budget ${compact(pack.reglages.budgetEuro, ECHELLES.euros).nombre} ${compact(pack.reglages.budgetEuro, ECHELLES.euros).unite}`, totalCout(p.couts) / pack.reglages.budgetEuro)}
    ${jauge('jauge.satisfaction', 'sourire', 'Clients', p.satisfaction < pack.reglages.satisfactionMinimale ? '--alerte' : '--argent', pct(p.satisfaction), `satisfaits · min. ${pourcent(pack.reglages.satisfactionMinimale)}`, p.satisfaction)}
    ${jauge('jauge.eau', 'goutte', 'Réserve d’eau', reste < 0.25 ? '--alerte' : '--eau', pct(reste), petite('pinte', eq('BEER_PINT'), 'pintes'), reste)}
    ${jauge('jauge.energie', 'eclair', 'Électricité', '--energie', valeur(p.total.energieKwh, ECHELLES.energieKwh), petite('voitureElectrique', eq('EV_ENERGY_EQ'), 'km'))}
    ${jauge('jauge.co2', 'nuage', 'CO₂', '--co2', valeur(p.total.gwpKg, ECHELLES.co2Kg), petite('voiture', eq('THERMIC_VEHICLE_GHG_EQ'), 'km'))}
    ${jauge('jauge.metaux', 'metal', 'Métaux', '--metaux', valeur(p.total.adpeKgSb, ECHELLES.metauxKg), petite('telephone', eq('IPHONE'), 'iPhone'))}`;
}

export const NOMS_IA: Record<Palier, string> = { petit: 'Petite IA', moyen: 'IA moyenne', grand: 'Grande IA' };
const DIFFICULTE: Record<Palier, string> = { petit: 'facile', moyen: 'difficile', grand: 'très difficile' };
const ICONE_USAGE: Record<string, NomIcone> = {
  'write-an-email': 'courrier', 'small-conversation-with-a-chatbot': 'bulle',
  'write-a-5-page-report': 'document', 'assist-application-development': 'code',
};

/** Le panneau de pilotage : une décision principale (quelle IA répond), l'état des machines, le refroidissement. */
export function pilotage(pack: Pack, p: Partie): string {
  const d = p.decisions;
  const usages = pack.usages.map((u) => {
    const choix = PALIERS.map((palier) => {
      const trop = PALIERS.indexOf(palier) < PALIERS.indexOf(u.palierMinimum);
      const c = coutRequete(pack, p.zone, d, palier, u);
      const gouttes = c.eauL / 0.00005;
      const cout = coutEuro(pack, p.zone, c);
      const pourMille = (cout.electriciteEuro + cout.materielEuro) * 1000;
      return `<button class="choix-ia" style="--p: var(--${palier})" data-action="routage" data-usage="${esc(u.id)}" data-palier="${palier}" aria-pressed="${d.routage[u.id] === palier}">
        <span class="nom-ia">${NOMS_IA[palier]}</span>
        <span class="cout" style="color: var(--eau)">${ICONES.goutte}${nombre(gouttes, 2)}</span>
        <span class="cout" style="color: var(--metaux)">${ICONES.argent}${nombre(pourMille, 2)} €</span>
        ${trop ? '<span class="trop">trop petite : client déçu</span>' : ''}</button>`;
    }).join('');
    return `<div class="usage"><div class="titre">${ICONES[ICONE_USAGE[u.id] ?? 'bulle']}<b>${esc(u.libelle)}</b>
        <em>${pourcent(u.part)} des questions · ${DIFFICULTE[u.palierMinimum]}</em></div><div class="choix">${choix}</div></div>`;
  }).join('');

  const j = p.derniereJournee;
  const occ = j?.occupation ?? 0;
  const etat = occ > 1 ? `<b class="alerte">Plein !</b> ${pourcent(1 - (j!.servies / j!.demande))} des questions restent sans réponse.`
    : occ > 0.8 ? '<b class="attention">Presque plein.</b> Si la demande grandit encore, des clients attendront.'
      : 'Assez de place pour répondre à tout le monde.';

  const froids = pack.refroidissements.map((f, i) =>
    `<button data-action="froid" data-froid="${esc(f.id)}" aria-pressed="${d.refroidissement === f.id}">
       <b>${esc(['Avec de l’eau', 'Mixte', 'Avec de l’air'][i] ?? f.nom)}</b>
       <span class="chiffres"><span style="color: var(--eau)">${ICONES.goutte}${nombre(f.wueLParKwh)} L / kWh</span> <span style="color: var(--energie)">${ICONES.eclair}+${Math.round((f.pue - 1) * 100)} %</span></span></button>`).join('');

  const batchs = pack.reglages.batchs.map((b) =>
    `<button data-action="batch" data-batch="${b}" aria-pressed="${d.batch === b}">${b}</button>`).join('');

  return `
    <section><h2>Quelle IA répond ?</h2>
      <p class="aide">Une grande IA sait tout faire… mais consomme et coûte bien plus. Une petite IA suffit pour les questions faciles. Sous chaque choix : l’eau pour une question ${ICONES.goutte} et ce que coûtent 1 000 questions ${ICONES.argent} (électricité et usure des puces).</p>
      ${usages}</section>
    <section><h2>Tes machines <span>${pourcent(Math.min(occ, 1))} occupées</span></h2>
      <div class="barre-machines ${occ > 1 ? 'pleine' : occ > 0.8 ? 'presque' : ''}"><i style="width:${Math.round(Math.min(occ, 1) * 100)}%"></i></div>
      <p class="aide">${etat} Une grande IA occupe ${gpuParCopie(pack, 'grand')} puces (GPU) par copie, une petite IA une seule.</p></section>
    <section><h2>Refroidir les machines</h2>
      <p class="aide">Les puces chauffent. On les refroidit avec de l’eau (qui s’évapore) ou avec de l’air (qui demande plus d’électricité).</p>
      <div class="froid">${froids}</div></section>
    <details class="expert"><summary>Pour aller plus loin : traiter les questions par paquets</summary>
      <p class="aide">Une IA peut répondre à plusieurs questions en même temps. Plus le paquet est gros, moins elle consomme par question, mais plus chaque réponse est lente.</p>
      <div class="segments cinq">${batchs}</div></details>`;
}

/** Une requête servie à l'instant : ce qu'elle a coûté, en choses qu'on connaît. Un clic ouvre son calcul. */
export function requete(pack: Pack, p: Partie, usageId: string, detail: { energieKwh: number; eauL: number; total: { gwp: number } }): string {
  const u = pack.usages.find((x) => x.id === usageId)!;
  const palier = p.decisions.routage[usageId]!;
  const m = modeleDe(pack, palier);
  const impacts = { energieKwh: detail.energieKwh, eauL: detail.eauL, gwpKg: detail.total.gwp, adpeKgSb: 0, peMj: 0 };
  const gouttes = equivalence(pack, impacts, 'WATER_DROP').valeur;
  const metres = equivalence(pack, impacts, 'THERMIC_VEHICLE_GHG_EQ').valeur * 1000;
  const bouton = (info: string, couleur: string, icone: NomIcone, valeur: string, texte: string) =>
    `<button style="--c: var(${couleur})" data-info="${info}">${ICONES[icone]}<b>${valeur}</b> ${texte}</button>`;
  return `<div class="etiquette">Une requête servie à l’instant</div>
    <p>« ${esc(u.libelle)} », servie par la <span style="color: var(--${palier})">${NOMS_IA[palier].toLowerCase()}</span> <small>(${esc(m.libelle)})</small></p>
    <div class="chiffres">
      ${bouton('requete.eau', '--eau', 'goutte', nombre(gouttes), 'gouttes')}
      ${bouton('requete.energie', '--energie', 'eclair', nombre(detail.energieKwh * 1000), 'Wh')}
      ${bouton('requete.co2', '--co2', 'voiture', nombre(metres), 'm en voiture')}
    </div>`;
}

/** Les vitesses proposées : un jour de jeu dure `secondesReellesParJour ÷ vitesse` secondes. */
export const VITESSES = [0.25, 0.5, 1, 2, 4, 8];

export function temps(pack: Pack, p: Partie, indexVitesse: number, enPause: boolean, fractionDuJour: number): string {
  const mois = Math.min(Math.floor(p.jour / pack.reglages.joursParMois) + 1, pack.reglages.moisParPartie);
  const jour = (p.jour % pack.reglages.joursParMois) + 1;
  const minutes = Math.floor(fractionDuJour * 24 * 60);
  const heure = `${String(Math.floor(minutes / 60)).padStart(2, '0')} h ${String(minutes % 60).padStart(2, '0')}`;
  const v = VITESSES[indexVitesse]!;
  const secondes = pack.reglages.secondesReellesParJour / v;
  return `<button class="lecture ${enPause ? 'en-pause' : ''}" data-action="lecture" aria-label="${enPause ? 'Lancer le temps' : 'Mettre en pause'}">${enPause ? '▶' : '❚❚'}</button>
    <label class="vitesse">Vitesse ×${v.toLocaleString('fr-FR')} · 1 jour = ${nombre(secondes, 2)} s
      <input id="vitesse" type="range" min="0" max="${VITESSES.length - 1}" step="1" value="${indexVitesse}" data-action="vitesse"></label>
    <span class="horloge"><span class="heure" id="heure">${heure}</span><span class="jour">Mois ${mois} · jour ${jour}</span></span>
    <button class="lien-sources" data-action="aide">Comment jouer</button>
    <button class="lien-sources" data-action="sources">Sources</button>
    ${enPause && p.jour === 0 ? '<span class="conseil">Le jeu est en pause : prends le temps d’explorer, puis lance le temps avec ▶.</span>' : ''}`;
}
