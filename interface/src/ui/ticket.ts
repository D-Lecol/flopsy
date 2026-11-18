/**
 * Le ticket qui s'imprime : à la fin de chaque journée, une ligne par usage (ce que le moteur a compté),
 * puis le total du jour. Les alertes s'impriment en rouge. Le papier avance en douceur, comme dans une vraie imprimante.
 * Chaque chiffre se touche : `data-info="ligne.<usage>.<palier>.<grandeur>"` ouvre la fiche de calcul de cette ligne.
 */
import { PALIERS, type Pack, type Palier } from '../../../src/jeu/pack.js';
import { coutEuro, coutRequete, equivalence, totalCout, type Journee, type Partie } from '../../../src/jeu/index.js';
import { compact, ECHELLES, entier, esc, nombre } from '../format.js';
import { ICONES } from './icones.js';
import { NOM_IA } from './calculs.js';
import { COURT, ICONE_USAGE } from './tableau.js';

const $ = (id: string) => document.getElementById(id)!;
const MAX_LIGNES = 60;

/** Fait avancer le papier : les lignes ajoutées montent doucement depuis le bas. */
function avancerLePapier(nouvelles: HTMLElement[]) {
  const ol = $('lignes');
  for (const li of nouvelles) ol.append(li);
  while (ol.children.length > MAX_LIGNES) ol.firstElementChild!.remove();
  const hauteur = nouvelles.reduce((s, li) => s + li.getBoundingClientRect().height, 0) + nouvelles.length * 6;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ol.style.transition = 'none';
  ol.style.transform = `translateY(${hauteur}px)`;
  void ol.offsetHeight;
  ol.style.transition = 'transform 1.1s cubic-bezier(0.22, 0.8, 0.25, 1)';
  ol.style.transform = 'translateY(0)';
}

const valeur = (info: string, texte: string) => `<button class="chiffre" data-info="${esc(info)}">${texte}</button>`;
const litres = (l: number) => (l >= 1000 ? `${nombre(l / 1000)} m³` : `${nombre(l)} L`);
const kwh = (k: number) => { const c = compact(k, ECHELLES.energieKwh); return `${c.nombre} ${c.unite}`; };

/** Imprime la journée qui vient de se terminer, avec les choix qui étaient en cours ce jour-là. */
export function imprimerJournee(pack: Pack, avant: Partie, j: Journee) {
  const lignes: HTMLElement[] = [];
  const d = avant.decisions;
  // Part des requêtes de chaque taille d'IA réellement servie (si les machines étaient pleines).
  const demandeParPalier = Object.fromEntries(PALIERS.map((p) => [p, pack.usages.filter((u) => d.routage[u.id] === p).reduce((s, u) => s + j.demande * u.part, 0)])) as Record<Palier, number>;
  for (const u of pack.usages) {
    const palier = d.routage[u.id]!;
    const servi = demandeParPalier[palier] > 0 ? j.chargeParPalier[palier] / demandeParPalier[palier] : 0;
    const n = j.demande * u.part * servi;
    const c = coutRequete(pack, avant.zone, d, palier, u);
    const cout = coutEuro(pack, avant.zone, c);
    const cle = `ligne.${u.id}.${palier}`;
    const li = document.createElement('li');
    const trop = PALIERS.indexOf(palier) < PALIERS.indexOf(u.palierMinimum);
    li.innerHTML = `<span class="quoi">${ICONES[ICONE_USAGE[u.id] ?? 'bulle']}${entier(n)} × ${esc(COURT[u.id] ?? u.libelle)}</span><span class="ia ${palier}">${NOM_IA[palier]}</span>
      <span class="detail">${valeur(`${cle}.eau`, litres(n * c.eauL))}${valeur(`${cle}.energie`, kwh(n * c.energieKwh))}${valeur(`${cle}.argent`, `${nombre(n * (cout.electriciteEuro + cout.materielEuro))} €`)}</span>
      ${trop ? '<span class="remarque">IA trop petite : clients déçus</span>' : ''}`;
    lignes.push(li);
  }
  if (j.refusees > 1) {
    const li = document.createElement('li');
    li.className = 'alerte';
    li.innerHTML = `${entier(j.refusees)} questions sans réponse : machines pleines`;
    lignes.push(li);
  }
  const total = document.createElement('li');
  total.className = 'jour';
  total.innerHTML = `<span>Jour ${j.jour + 1}</span>${valeur('jauge.argent', `${entier(totalCout(j.couts))} €`)}
    <small>dont ${entier(j.couts.materielEuro)} € d’usure des puces</small>`;
  lignes.push(total);
  avancerLePapier(lignes);
}

/** Une alerte, imprimée en rouge (une seule fois par partie, comme dans le jeu). */
export function imprimerAlerte(texte: string) {
  const li = document.createElement('li');
  li.className = 'alerte';
  li.textContent = `⚠ ${texte}`;
  avancerLePapier([li]);
}

export function imprimerCoupure(texte: string) {
  const li = document.createElement('li');
  li.className = 'coupure';
  li.textContent = texte;
  avancerLePapier([li]);
}

export function viderTicket() { $('lignes').innerHTML = ''; }

/** Les totaux du mois en bas du ticket, et le tampon d'équivalence. */
export function majTotaux(pack: Pack, p: Partie, enCours: string) {
  const m = p.mois;
  const eau = equivalence(pack, m.impacts, 'WATER_PERSON_DAY').valeur;
  const co2 = compact(m.impacts.gwpKg, ECHELLES.co2Kg), metaux = compact(m.impacts.adpeKgSb, ECHELLES.metauxKg);
  $('en-cours').innerHTML = enCours;
  $('totaux').innerHTML = `
    <div><span>${ICONES.goutte}Eau</span>${valeur('jauge.eau', litres(m.impacts.eauL))}</div>
    <div><span>${ICONES.eclair}Électricité</span>${valeur('jauge.energie', kwh(m.impacts.energieKwh))}</div>
    <div><span>${ICONES.nuage}CO₂</span>${valeur('jauge.co2', `${co2.nombre} ${co2.unite}`)}</div>
    <div><span>${ICONES.metal}Métaux</span>${valeur('jauge.metaux', `${metaux.nombre} ${metaux.unite}`)}</div>
    <div class="grand"><span>${ICONES.argent}À payer</span>${valeur('jauge.argent', `${entier(totalCout(m.couts))} €`)}</div>
    <button class="tampon" data-info="eq.WATER_PERSON_DAY">${ICONES.personne} = <b>${nombre(eau)}</b> jours d’eau d’un habitant</button>`;
}
