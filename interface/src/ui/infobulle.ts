/**
 * Les infobulles : le calcul d'une valeur, avec les vraies valeurs de la partie.
 * Survol = aperçu ; clic = la bulle reste ouverte. Dans la bulle, un clic sur une valeur met en évidence
 * l'élément du décor concerné et affiche sa source en une ligne.
 */
import type { ValeurSourcee } from '../../../src/services/provenance.js';
import { date, esc, lien, nombre } from '../format.js';
import type { Cible, Explication, Valeur } from './calculs.js';
import { ICONES } from './icones.js';

const bulle = () => document.getElementById('infobulle')!;
let minuteur: ReturnType<typeof setTimeout> | undefined;
let epinglee = false;

/** Une valeur sourcée seule (pays, refroidissement, équivalence…) : la valeur et sa source, sans plus. */
export function contenuSource(p: ValeurSourcee, titre = p.libelle): string {
  const v = p.valeur.bas;
  const valeur = v === null ? 'non mesurée' : `${nombre(v, 4)} ${p.unite}`;
  return `<div class="t">${esc(titre)}</div><div class="val">${esc(valeur)}</div>${ligneSource(p)}`;
}

/** Une ligne : « Source : nom », la date, et le détail repliable. */
export function ligneSource(p: ValeurSourcee | undefined): string {
  if (!p) return '<div class="src meta">Choix de jeu : pas une donnée.</div>';
  const s = p.sources[0];
  const tete = s ? `Source : ${lien(s.page, s.nom)}${s.recupereLe ? ` <span class="meta">· ${date(s.recupereLe)}</span>` : ''}` : 'Valeur saisie.';
  const liens = p.liens.map((l) => lien(l.url, l.texte)).join(' · ');
  return `<div class="src">${tete}<details><summary>D’où vient ce chiffre ?</summary><p>${esc(p.precision)}</p>${liens ? `<p>${liens}</p>` : ''}</details></div>`;
}

const pastille = (v: Valeur) =>
  `<button class="pastille-valeur" ${v.cible ? `data-cible="${v.cible}"` : ''} ${v.ref ? `data-ref="${esc(v.ref)}"` : ''}>
     <b>${nombre(v.valeur)}${v.unite ? ` ${esc(v.unite)}` : ''}</b><small>${esc(v.nom)}</small></button>`;

/** Le calcul, ligne par ligne : des pastilles de valeurs reliées par les opérations. */
export function contenuExplication(e: Explication): string {
  const lignes = e.lignes.map((l) => `<div class="calc">
      ${l.titre ? `<div class="calc-titre">${esc(l.titre)}</div>` : ''}
      <div class="calc-ligne">${l.termes.map((t) => (typeof t === 'string' ? `<span class="op">${esc(t)}</span>` : pastille(t))).join('')}
        <span class="op">=</span><span class="resultat">${nombre(l.resultat.valeur)} ${esc(l.resultat.unite)}</span></div></div>`).join('');
  return `<div class="t" style="color: var(${e.couleur})">${ICONES[e.icone]} ${esc(e.titre)}</div>${lignes}
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}<div class="source-choisie"><span class="meta">Touche une valeur pour la voir dans le décor et lire sa source.</span></div>`;
}

/** Affiche la bulle près du rectangle `r` : dessous, sinon dessus, sinon à côté. Elle ne le recouvre jamais. */
export function montrer(contenu: string, r: { left: number; right: number; top: number; bottom: number }, epingler = false): void {
  clearTimeout(minuteur);
  epinglee = epingler;
  const b = bulle();
  b.innerHTML = contenu;
  b.hidden = false;
  b.classList.toggle('epinglee', epingler);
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

export const cacher = () => { epinglee = false; bulle().hidden = true; };
const cacherBientot = () => { if (!epinglee) minuteur = setTimeout(() => { bulle().hidden = true; }, 250); };

/**
 * Branche les infobulles sur tout élément portant `data-info`.
 * `contenu(cle)` donne son HTML ; `surligner(cible)` met en évidence un élément du décor ;
 * `source(ref)` donne la provenance d'une valeur.
 */
export function brancherInfobulles(o: {
  contenu: (cle: string) => string | undefined;
  surligner: (cible: Cible) => void;
  source: (ref: string) => ValeurSourcee | undefined;
}): void {
  const ouvrir = (cible: Element | null, epingler: boolean) => {
    const el = cible?.closest<HTMLElement>('[data-info]');
    const html = el && o.contenu(el.dataset.info!);
    if (!el || !html) return false;
    montrer(html, el.getBoundingClientRect(), epingler);
    return true;
  };
  document.addEventListener('mouseover', (e) => { if (!epinglee) ouvrir(e.target as Element, false); });
  document.addEventListener('mouseout', (e) => { if ((e.target as Element).closest?.('[data-info]')) cacherBientot(); });
  document.addEventListener('focusin', (e) => { if (!epinglee) ouvrir(e.target as Element, false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cacher(); });
  // Un clic épingle la bulle ; un clic ailleurs la ferme.
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('#infobulle')) return;
    if (t.closest('[data-info]') && !t.closest('[data-action]')) { ouvrir(t, true); return; }
    if (epinglee && !t.closest('#scene')) cacher();
  });
  bulle().addEventListener('mouseenter', () => clearTimeout(minuteur));
  bulle().addEventListener('mouseleave', cacherBientot);
  bulle().addEventListener('click', (e) => {
    const p = (e.target as Element).closest<HTMLElement>('.pastille-valeur');
    if (!p) return;
    epinglee = true;
    bulle().classList.add('epinglee');
    bulle().querySelectorAll('.pastille-valeur.choisie').forEach((x) => x.classList.remove('choisie'));
    p.classList.add('choisie');
    if (p.dataset.cible) o.surligner(p.dataset.cible as Cible);
    const zone = bulle().querySelector('.source-choisie');
    const ref = p.dataset.ref;
    const detail = !ref ? '<div class="src meta">Calculé par le moteur à partir des autres valeurs.</div>'
      : ref.startsWith('jeu.') ? '<div class="src meta">Choix de jeu : pas une donnée sourcée.</div>'
        : ligneSource(o.source(ref));
    if (zone) zone.innerHTML = `<b>${esc(p.querySelector('small')?.textContent ?? '')}</b>${detail}`;
  });
}
