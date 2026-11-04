/**
 * Les infobulles « D'où vient ce chiffre ? » : une seule bulle, placée près de l'élément survolé
 * ou touché. On peut entrer dans la bulle pour cliquer ses liens.
 */
import type { ValeurSourcee } from '../../../src/services/provenance.js';
import { date, esc, lien, nombre } from '../format.js';

const bulle = () => document.getElementById('infobulle')!;
let minuteur: ReturnType<typeof setTimeout> | undefined;

/** Le contenu d'une infobulle pour une valeur sourcée. */
export function contenuSource(p: ValeurSourcee, titre = p.libelle): string {
  const v = p.valeur.bas;
  const valeur = v === null ? 'non mesurée' : p.valeur.bas === p.valeur.haut ? `${nombre(v!, 4)} ${p.unite}` : `${nombre(v!, 4)} – ${nombre(p.valeur.haut!, 4)} ${p.unite}`;
  const sources = p.sources
    .map((s) => `<div class="src">Source : ${lien(s.page, s.nom)}<div class="meta">${esc(s.licence)}${s.recupereLe ? ` · récupéré le ${date(s.recupereLe)}` : ''}</div></div>`)
    .join('');
  const liens = p.liens.length ? `<div class="meta">Vérifier :</div><ul>${p.liens.map((l) => `<li>${lien(l.url, l.texte)}</li>`).join('')}</ul>` : '';
  return `<div class="t">${esc(titre)}</div><div class="val">${esc(valeur)}</div><div class="p">${esc(p.precision)}</div>${liens}${sources}`;
}

/** Une infobulle libre (texte déjà mis en forme). */
export const contenuTexte = (titre: string, texte: string, extra = '') =>
  `<div class="t">${esc(titre)}</div><div class="p">${esc(texte)}</div>${extra}`;

/** Affiche la bulle près du rectangle `r` : dessous, sinon dessus, sinon à côté. Elle ne le recouvre jamais. */
export function montrer(contenu: string, r: { left: number; right: number; top: number; bottom: number }): void {
  clearTimeout(minuteur);
  const b = bulle();
  b.innerHTML = contenu;
  b.hidden = false;
  const l = b.offsetWidth, h = b.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  let x = Math.min(Math.max(8, r.left), W - l - 8);
  let y: number;
  if (r.bottom + 8 + h <= H - 8) y = r.bottom + 8;
  else if (r.top - 8 - h >= 8) y = r.top - 8 - h;
  else {
    y = Math.min(Math.max(8, r.top), H - h - 8);
    x = r.right + 8 + l <= W - 8 ? r.right + 8 : Math.max(8, r.left - 8 - l);
  }
  b.style.left = `${x}px`;
  b.style.top = `${y}px`;
}

export const cacherBientot = () => { minuteur = setTimeout(() => { bulle().hidden = true; }, 220); };
export const cacher = () => { bulle().hidden = true; };

/**
 * Branche les infobulles sur tout élément portant `data-info` : `contenu(cle)` donne son HTML.
 * Survol à la souris, focus au clavier, toucher au doigt.
 */
export function brancherInfobulles(contenu: (cle: string) => string | undefined): void {
  const afficher = (cible: Element | null) => {
    const el = cible?.closest<HTMLElement>('[data-info]');
    const html = el && contenu(el.dataset.info!);
    if (!el || !html) return false;
    const r = el.getBoundingClientRect();
    montrer(html, r);
    return true;
  };
  document.addEventListener('mouseover', (e) => { afficher(e.target as Element); });
  document.addEventListener('mouseout', (e) => { if ((e.target as Element).closest?.('[data-info]')) cacherBientot(); });
  document.addEventListener('focusin', (e) => { afficher(e.target as Element); });
  document.addEventListener('focusout', (e) => { if ((e.target as Element).closest?.('[data-info]')) cacherBientot(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cacher(); });
  bulle().addEventListener('mouseenter', () => clearTimeout(minuteur));
  bulle().addEventListener('mouseleave', cacherBientot);
}
