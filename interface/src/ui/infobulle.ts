/**
 * Les infobulles : le calcul d'une valeur, avec les vraies valeurs de la partie.
 * Elles ne s'ouvrent qu'au clic (jamais au survol), et se ferment avec ✕, Échap ou un clic ailleurs.
 * Dans la bulle, un clic sur une valeur met en évidence l'élément du décor concerné et affiche sa source.
 */
import type { ValeurSourcee } from '../../../src/calcul/types.js';
import { date, esc, lien, nombre } from '../format.js';
import type { Cible, Explication, Valeur } from './calculs.js';
import { ICONES } from './icones.js';

const bulle = () => document.getElementById('infobulle')!;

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

export const pastille = (v: Valeur) =>
  `<button class="pastille-valeur" ${v.cible ? `data-cible="${esc(v.cible)}"` : ''} ${v.ref ? `data-ref="${esc(v.ref)}"` : ''}>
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
export function montrer(contenu: string, r: { left: number; right: number; top: number; bottom: number }): void {
  const b = bulle();
  b.innerHTML = `<button class="fermer" data-fermer aria-label="Fermer">✕</button>${contenu}`;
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

export const cacher = () => { bulle().hidden = true; };

/**
 * Branche les infobulles sur tout élément portant `data-info` (un clic l'ouvre, un second la ferme).
 * `contenu(cle)` donne son HTML ; `surligner(cible)` met en évidence un élément du décor ;
 * `source(ref)` donne la provenance d'une valeur.
 */
export function brancherInfobulles(o: {
  contenu: (cle: string) => string | undefined;
  surligner: (cible: Cible) => void;
  source: (ref: string) => ValeurSourcee | undefined;
}): void {
  let ouverte: string | null = null;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cacher(); ouverte = null; } });
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-fermer]')) { cacher(); ouverte = null; return; }
    const el = t.closest<HTMLElement>('[data-info]');
    // Dans la bulle, seul un lien vers une autre fiche fait quelque chose ici : elle prend la place de celle-ci.
    if (t.closest('#infobulle')) {
      const html = el && o.contenu(el.dataset.info!), b = bulle();
      if (html) { ouverte = el!.dataset.info!; const r = b.getBoundingClientRect(); montrer(html, { left: r.left, right: r.left, top: r.top - 8, bottom: r.top - 8 }); }
      return;
    }
    if (el && !t.closest('#scene canvas')) {
      const cle = el.dataset.info!;
      if (ouverte === cle && !bulle().hidden) { cacher(); ouverte = null; return; }
      const html = o.contenu(cle);
      if (html) { montrer(html, el.getBoundingClientRect()); ouverte = cle; }
      return;
    }
    // Un clic dans la scène est traité par main.ts (il peut ouvrir une autre bulle) ; ailleurs, on ferme.
    if (!t.closest('#scene')) { cacher(); ouverte = null; }
  });
  bulle().addEventListener('click', (e) => {
    const p = (e.target as Element).closest<HTMLElement>('.pastille-valeur');
    if (!p) return;
    bulle().querySelectorAll('.pastille-valeur.choisie').forEach((x) => x.classList.remove('choisie'));
    p.classList.add('choisie');
    if (p.dataset.cible) o.surligner(p.dataset.cible as Cible);
    const ref = p.dataset.ref;
    const detail = !ref ? '<div class="src meta">Calculé par le moteur à partir des autres valeurs.</div>'
      : ref.startsWith('jeu.') ? '<div class="src meta">Choix de jeu : pas une donnée sourcée.</div>'
        : ligneSource(o.source(ref));
    const zone = bulle().querySelector('.source-choisie');
    if (zone) zone.innerHTML = `<b>${esc(p.querySelector('small')?.textContent ?? '')}</b>${detail}`;
  });
}
