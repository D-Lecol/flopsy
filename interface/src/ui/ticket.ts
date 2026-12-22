/**
 * Le ticket, à droite de la carte : une ligne par jour (son prix, son eau, son électricité), les alertes en rouge, et le
 * total du mois. Toucher un jour ouvre sa facture ; le bouton du bas, celle du mois (facture.ts).
 */
import type { Pack } from '../../../src/jeu/pack.js';
import { journeePassee, totalCout, type Couts, type Impacts, type Partie } from '../../../src/jeu/index.js';
import { entier, esc } from '../format.js';
import { jourDuMois } from './facture.js';

const $ = (id: string) => document.getElementById(id)!;
/** Toute une partie : trois mois, leurs totaux et les alertes. */
const MAX_LIGNES = 130;

/** Fait avancer le papier : les lignes ajoutées montent doucement depuis le bas. */
function avancerLePapier(nouvelles: HTMLElement[]) {
  const ol = $('lignes'), defile = ol.closest('.defile')!;
  // Le joueur relit des jours plus anciens : on ne le ramène pas en bas.
  const enBas = defile.scrollHeight - defile.scrollTop - defile.clientHeight < 40;
  for (const li of nouvelles) ol.append(li);
  while (ol.children.length > MAX_LIGNES) ol.firstElementChild!.remove();
  if (!enBas) return;
  allerEnBas();
  const hauteur = nouvelles.reduce((s, li) => s + li.getBoundingClientRect().height, 0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ol.style.transition = 'none';
  ol.style.transform = `translateY(${hauteur}px)`;
  void ol.offsetHeight;
  ol.style.transition = 'transform 0.7s cubic-bezier(0.22, 0.8, 0.25, 1)';
  ol.style.transform = 'translateY(0)';
}

const ligne = (classe: string, ...textes: string[]) => {
  const li = document.createElement('li');
  li.className = classe;
  li.append(...textes.map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));
  return li;
};
interface Jour { jour: number; impacts: Impacts; couts: Couts }
/** Un jour : une vraie ligne de facture, qu'on touche pour voir ce qu'elle contient. */
function ligneDuJour(pack: Pack, j: Jour): HTMLElement {
  const li = document.createElement('li'), nom = `Jour ${jourDuMois(pack, j.jour).jour}`, prix = `${entier(totalCout(j.couts))} €`;
  li.className = 'jour';
  li.innerHTML = `<button data-action="jour" data-jour="${j.jour}" aria-label="${esc(`${nom}, ${prix} : voir la facture du jour`)}">
    <span>${esc(nom)}</span><span>${esc(prix)}</span><small>${entier(j.impacts.eauL)} L d’eau</small><small>${entier(j.impacts.energieKwh)} kWh</small></button>`;
  return li;
}
const finDuMois = (mois: number, euros: number) => ligne('coupure', `Fin du mois ${mois}`, `${entier(euros)} €`);

/** Imprime la journée qui vient de se terminer. */
export const imprimerJournee = (pack: Pack, p: Partie) => { if (p.derniereJournee) avancerLePapier([ligneDuJour(pack, p.derniereJournee)]); };
/** Une alerte, imprimée en rouge (une seule fois par partie, comme dans le jeu). */
export const imprimerAlerte = (texte: string) => avancerLePapier([ligne('alerte', texte)]);
/** Le mois est réglé : son total, puis un trait. */
export const imprimerFinDuMois = (mois: number, euros: number) => avancerLePapier([finDuMois(mois, euros)]);
export function viderTicket() { $('lignes').innerHTML = ''; }
/** Une partie reprise retrouve son ticket : les mois déjà réglés, puis les jours de celui-ci. */
export function reimprimer(pack: Pack, p: Partie) {
  const debut = p.jour - p.mois.jours.length, n = pack.reglages.joursParMois, lignes: HTMLElement[] = [];
  let mois = 0;
  for (let i = 0; i < debut; i++) {
    const j = journeePassee(pack, p, i);
    // Un jour qu'on n'a plus (ancienne version) : on repart du mois suivant, le total d'un mois incomplet serait faux.
    if (!j) { lignes.length = 0; mois = NaN; } else { lignes.push(ligneDuJour(pack, j)); mois += totalCout(j.couts); }
    if ((i + 1) % n === 0) { if (!Number.isNaN(mois)) lignes.push(finDuMois((i + 1) / n, mois)); mois = 0; }
  }
  viderTicket();
  $('lignes').append(...lignes, ...p.mois.jours.map((j) => ligneDuJour(pack, j)));
  allerEnBas();
}
/** Montre les derniers jours (le ticket s'ouvre sur téléphone, ou une partie reprend). */
export function allerEnBas() { const defile = $('lignes').closest('.defile')!; defile.scrollTop = defile.scrollHeight; }

/** Ce qu'il y a à payer ce mois-ci, en bas du ticket. */
export const majTotal = (p: Partie) => { $('total-mois').textContent = `${entier(totalCout(p.mois.couts))} €`; };
