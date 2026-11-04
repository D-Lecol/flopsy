/**
 * Les panneaux de l'interface, sous forme de HTML produit à partir de l'état de la partie.
 * Les actions passent par des attributs `data-action` (voir main.ts), les infobulles par `data-info`.
 */
import { PALIERS, type Pack, type Palier } from '../../../src/jeu/pack.js';
import { copies, equivalence, gpuParCopie, LITRES_PAR_PISCINE, modeleDe, racksUtilises, type Partie } from '../../../src/jeu/index.js';
import { dollars, entier, esc, nombre, pourcent } from '../format.js';

export const NOMS_PALIERS: Record<Palier, string> = { petit: 'Petit', moyen: 'Moyen', grand: 'Grand' };

const jauge = (info: string, nom: string, couleur: string, valeur: string, equiv: string, barre?: number) =>
  `<button class="jauge" style="--c: var(${couleur})" data-info="${info}">
     <span class="nom">${esc(nom)}</span><span class="valeur">${valeur}</span>
     ${barre === undefined ? '' : `<span class="barre"><i style="width:${Math.round(Math.max(0, Math.min(1, barre)) * 100)}%"></i></span>`}
     <span class="equiv">${equiv}</span></button>`;

export function jauges(pack: Pack, p: Partie): string {
  const reserveL = pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE;
  const reste = Math.max(0, 1 - p.total.eauL / reserveL);
  const iphone = equivalence(pack, p.total, 'IPHONE').valeur;
  const voiture = equivalence(pack, p.total, 'THERMIC_VEHICLE_GHG_EQ').valeur;
  const jours = p.derniereJournee ? p.derniereJournee.impacts.energieKwh * 365 : 0;
  const eoliennes = jours / 4_200_000;
  return `
    <div class="marque">Flopsy<small>Datacenter · ${esc(pack.pays.find((x) => x.zone === p.zone)?.nom ?? p.zone)}</small></div>
    ${jauge('jauge.argent', 'Caisse', '--argent', dollars(p.recettesDollar), 'recettes des réponses vendues')}
    ${jauge('jauge.satisfaction', 'Clients satisfaits', p.satisfaction < pack.reglages.satisfactionMinimale ? '--alerte' : '--argent', pourcent(p.satisfaction), `minimum ${pourcent(pack.reglages.satisfactionMinimale)}`, p.satisfaction)}
    ${jauge('jauge.eau', 'Réserve d’eau', reste < 0.25 ? '--alerte' : '--eau', pourcent(reste), `${nombre(p.total.eauL / 1000)} m³ utilisés · ${nombre(p.total.eauL / LITRES_PAR_PISCINE)} piscine`, reste)}
    ${jauge('jauge.energie', 'Électricité', '--energie', `${nombre(p.total.energieKwh / 1000)} MWh`, `${nombre(eoliennes, 2)} éoliennes à temps plein`)}
    ${jauge('jauge.co2', 'CO₂', '--co2', `${nombre(p.total.gwpKg / 1000)} t`, `${nombre(voiture)} km en voiture`)}
    ${jauge('jauge.metaux', 'Métaux', '--metaux', `${nombre(p.total.adpeKgSb * 1000)} g Sb éq.`, `fabrication de ${nombre(iphone)} iPhone`)}`;
}

export function pilotage(pack: Pack, p: Partie): string {
  const d = p.decisions;
  const libres = pack.reglages.emplacementsDeRacks - racksUtilises(d);
  const racks = PALIERS.map((palier) => {
    const m = modeleDe(pack, palier);
    return `<div class="ligne-rack" style="--p: var(--${palier})">
      <span class="pastille"></span>
      <div><div class="nom" data-info="modele.${palier}">${esc(m.libelle)}</div>
        <div class="detail">${gpuParCopie(pack, palier)} GPU par copie · ${copies(pack, d, palier)} copie(s) · ${nombre(m.prixParTokenDollar * 1e6, 2)} $ / M tokens</div></div>
      <div class="compteur">
        <button data-action="rack" data-palier="${palier}" data-delta="-1" aria-label="Retirer un rack ${m.libelle}" ${d.racks[palier] === 0 ? 'disabled' : ''}>−</button>
        <span>${d.racks[palier]}</span>
        <button data-action="rack" data-palier="${palier}" data-delta="1" aria-label="Ajouter un rack ${m.libelle}" ${libres === 0 ? 'disabled' : ''}>+</button>
      </div></div>`;
  }).join('');

  const usages = pack.usages.map((u) => {
    const boutons = PALIERS.map((palier) => {
      const insuffisant = PALIERS.indexOf(palier) < PALIERS.indexOf(u.palierMinimum);
      return `<button style="--p: var(--${palier})" data-action="routage" data-usage="${u.id}" data-palier="${palier}" aria-pressed="${d.routage[u.id] === palier}" class="${insuffisant ? 'insuffisant' : ''}" ${insuffisant ? 'title="Trop petit : les clients ne seront pas satisfaits"' : ''}>${NOMS_PALIERS[palier]}</button>`;
    }).join('');
    return `<div class="usage"><div class="titre"><span data-info="usage.${u.id}">${esc(u.libelle)}</span><em>${entier(u.tokens)} tokens · ${pourcent(u.part)}</em></div><div class="segments">${boutons}</div></div>`;
  }).join('');

  const batchs = pack.reglages.batchs.map((b) =>
    `<button data-action="batch" data-batch="${b}" aria-pressed="${d.batch === b}">${b}</button>`).join('');

  const froids = pack.refroidissements.map((f) =>
    `<button data-action="froid" data-froid="${f.id}" aria-pressed="${d.refroidissement === f.id}" data-info="refroidissement.${f.id}">
       <b>${esc(f.nom)}</b><span class="chiffres">PUE ${nombre(f.pue)} · ${nombre(f.wueLParKwh)} L d’eau / kWh</span></button>`).join('');

  return `
    <section><h2>Racks de GPU <span>${racksUtilises(d)} / ${pack.reglages.emplacementsDeRacks} emplacements</span></h2>
      <p class="aide">Un rack = ${pack.reglages.serveursParRack} serveurs de ${pack.constantes.gpuParServeur} GPU H100. Plus le modèle est gros, plus il faut de GPU pour le charger.</p>${racks}</section>
    <section><h2>Qui répond à quoi ?</h2>
      <p class="aide">En rouge : modèle trop petit pour bien répondre. Un gros modèle rapporte plus… et consomme plus.</p>${usages}</section>
    <section><h2 data-info="tailleBatch">Requêtes traitées en même temps</h2>
      <p class="aide">Grouper les requêtes économise de l’énergie par token, mais chaque réponse arrive plus lentement.</p>
      <div class="segments cinq">${batchs}</div></section>
    <section><h2>Refroidissement</h2><div class="froid">${froids}</div></section>
    <p class="regle">Les impacts viennent du moteur de calcul et de sources publiques (survolez une valeur). Le rythme des requêtes, la part de chaque usage et le modèle minimum sont des choix de jeu.</p>`;
}

/** Une requête de la journée, détaillée : ce qu'elle a coûté, en choses qu'on connaît. */
export function requete(pack: Pack, p: Partie, usageId: string, detail: { energieKwh: number; eauL: number; total: { gwp: number } }): string {
  const u = pack.usages.find((x) => x.id === usageId)!;
  const palier = p.decisions.routage[usageId]!;
  const m = modeleDe(pack, palier);
  const impacts = { energieKwh: detail.energieKwh, eauL: detail.eauL, gwpKg: detail.total.gwp, adpeKgSb: 0, peMj: 0 };
  const gouttes = equivalence(pack, impacts, 'WATER_DROP').valeur;
  const metres = equivalence(pack, impacts, 'THERMIC_VEHICLE_GHG_EQ').valeur * 1000;
  return `<div class="etiquette">Une requête servie à l’instant</div>
    <p>« ${esc(u.libelle)} », servie par <span style="color: var(--${palier})" data-info="modele.${palier}">${esc(m.libelle)}</span></p>
    <div class="chiffres">
      <span data-info="detail.eau"><b style="color: var(--eau)">${nombre(gouttes)}</b> gouttes d’eau</span>
      <span data-info="detail.energie"><b style="color: var(--energie)">${nombre(detail.energieKwh * 1000)}</b> Wh</span>
      <span data-info="detail.co2"><b style="color: var(--co2)">${nombre(metres)}</b> m en voiture</span>
    </div>`;
}

export function temps(pack: Pack, p: Partie, vitesse: number): string {
  const mois = Math.floor(p.jour / pack.reglages.joursParMois) + 1;
  const jour = (p.jour % pack.reglages.joursParMois) + 1;
  return `${[0, 1, 2].map((v) => `<button data-action="vitesse" data-vitesse="${v}" aria-pressed="${vitesse === v}" aria-label="${v === 0 ? 'Pause' : `Vitesse ×${v}`}">${v === 0 ? '❚❚' : `×${v}`}</button>`).join('')}
    <span class="date">Mois ${Math.min(mois, pack.reglages.moisParPartie)} · jour ${jour}</span>
    <button data-action="sources" aria-label="Sources et méthode">Sources</button>`;
}
