/**
 * Le ticket, à droite de la carte : une ligne par jour (ce qu'il a coûté), les alertes en rouge, et le total du mois.
 * Rien de plus : le détail est dans la facture (facture.ts), qui s'ouvre avec le bouton du bas.
 */
import type { Pack } from '../../../src/jeu/pack.js';
import { totalCout, type Partie } from '../../../src/jeu/index.js';
import { entier } from '../format.js';

const $ = (id: string) => document.getElementById(id)!;
const MAX_LIGNES = 60;

/** Fait avancer le papier : les lignes ajoutées montent doucement depuis le bas. */
function avancerLePapier(nouvelles: HTMLElement[]) {
  const ol = $('lignes');
  for (const li of nouvelles) ol.append(li);
  while (ol.children.length > MAX_LIGNES) ol.firstElementChild!.remove();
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
const jours = (pack: Pack, p: Partie) => p.mois.jours.map((j) => ligne('jour', `Jour ${(j.jour % pack.reglages.joursParMois) + 1}`, `${entier(totalCout(j.couts))} €`));

/** Imprime la journée qui vient de se terminer. */
export const imprimerJournee = (pack: Pack, p: Partie) => avancerLePapier(jours(pack, p).slice(-1));
/** Une alerte, imprimée en rouge (une seule fois par partie, comme dans le jeu). */
export const imprimerAlerte = (texte: string) => avancerLePapier([ligne('alerte', texte)]);
export const imprimerCoupure = (texte: string) => avancerLePapier([ligne('coupure', texte)]);
export function viderTicket() { $('lignes').innerHTML = ''; }
/** Une partie reprise retrouve les jours déjà imprimés ce mois-ci. */
export function reimprimer(pack: Pack, p: Partie) { viderTicket(); $('lignes').append(...jours(pack, p)); }

/** Ce qu'il y a à payer ce mois-ci, en bas du ticket. */
export const majTotal = (p: Partie) => { $('total-mois').textContent = `${entier(totalCout(p.mois.couts))} €`; };
