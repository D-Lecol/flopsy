/**
 * Les étiquettes accrochées au décor. Ce sont des boutons : elles ouvrent la fiche de ce qu'elles nomment, ou lancent
 * une action (« Entrer dans le datacenter »).
 *
 * Deux étiquettes ne se recouvrent jamais : la plus importante garde sa place, l'autre se décale au-dessus ou, s'il n'y a
 * vraiment pas la place, s'efface jusqu'à ce qu'on zoome.
 */
import { ICONES } from './icones.js';

export interface EtiquetteDuDecor { cle: string; texte: string; info?: string; action?: string; priorite: number; palier?: string }
interface Decor<A extends EtiquetteDuDecor> {
  readonly ancres: A[];
  projeter: (p: A extends { position: infer P } ? P : never) => { x: number; y: number };
  readonly camera: { enVol: boolean };
}
interface Rect { g: number; d: number; h: number; b: number }
const TIGE = 20, ECART = 4;
const seGenent = (a: Rect, b: Rect) => a.g < b.d + ECART && b.g < a.d + ECART && a.h < b.b + ECART && b.h < a.b + ECART;

/** `obstacles` : ce que l'interface pose sur la carte (enseigne, ticket, boutons) ; une étiquette n'y va pas. */
export function brancherEtiquettes<A extends EtiquetteDuDecor & { position: unknown }>(zone: HTMLElement, decor: Decor<A>, obstacles: () => HTMLElement[]) {
  const boutons = new Map<string, { el: HTMLButtonElement; b: HTMLElement; tige: HTMLElement; l: number; h: number; place: string }>();
  let signature = '';
  const creer = (a: A) => {
    const el = document.createElement('button');
    el.className = `etiquette${a.action ? ' vers' : ''}${a.palier ? ` ia ${a.palier}` : ''}`;
    if (a.info) el.dataset.info = a.info;
    if (a.action) el.dataset.action = a.action;
    el.innerHTML = `<b></b><i></i>`;
    zone.append(el);
    const r = { el, b: el.querySelector('b')!, tige: el.querySelector('i')!, l: 0, h: 0, place: '?' };
    boutons.set(a.cle, r);
    return r;
  };
  const placer = () => {
    requestAnimationFrame(placer);
    const enVol = decor.camera.enVol;
    zone.classList.toggle('en-vol', enVol);
    if (enVol) { signature = ''; return; }
    const ancres = decor.ancres, points = ancres.map((a) => decor.projeter(a.position as never));
    // Rien n'a bougé depuis la dernière image : on ne touche pas à la page.
    const s = ancres.map((a, i) => `${a.cle}|${a.texte}|${points[i]!.x.toFixed(1)}|${points[i]!.y.toFixed(1)}`).join() + `${zone.clientWidth}x${zone.clientHeight}`;
    if (s === signature) return;
    signature = s;
    const vues = new Set(ancres.map((a) => a.cle));
    for (const [cle, r] of boutons) if (!vues.has(cle)) { r.el.remove(); boutons.delete(cle); }
    const cadre = zone.getBoundingClientRect();
    const pris: Rect[] = obstacles().map((o) => o.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ g: r.left - cadre.left, d: r.right - cadre.left, h: r.top - cadre.top, b: r.bottom - cadre.top }));
    const ordre = ancres.map((a, i) => ({ a, p: points[i]! })).sort((x, y) => y.a.priorite - x.a.priorite);
    for (const { a, p } of ordre) {
      const r = boutons.get(a.cle) ?? creer(a);
      if (r.b.dataset.texte !== a.texte) { r.b.dataset.texte = a.texte; r.b.innerHTML = `${a.action ? ICONES.rack : ''}<span></span>`; r.b.querySelector('span')!.textContent = a.texte; r.l = 0; }
      if (!r.l) { r.l = r.b.offsetWidth; r.h = r.b.offsetHeight; }
      // Près du bord, l'étiquette glisse pour rester entière ; sa tige, elle, reste sur l'objet.
      const bord = Math.max(4 + r.l / 2, Math.min(zone.clientWidth - 4 - r.l / 2, p.x)) - p.x;
      const essai = (leve: number): Rect => ({ g: p.x + bord - r.l / 2, d: p.x + bord + r.l / 2, h: p.y - TIGE - leve - r.h, b: p.y - TIGE - leve });
      const dehors = Math.abs(bord) > r.l / 2 + 6 || p.y < (a.action ? 0 : TIGE + r.h) || p.y > zone.clientHeight + 30;
      const cran = r.h + ECART * 2, bas = 4 - TIGE; // le plus bas : juste sous le point
      // Une action (« Entrer… ») doit rester visible : faute de place au-dessus, elle descend sur l'objet lui-même.
      const essais = a.action ? [0, cran, -cran, bas - TIGE - r.h, bas - TIGE - 1.5 * r.h] : [0, cran, -cran, 2 * cran].filter((k) => TIGE + k > bas);
      const leve = dehors ? undefined : essais.find((k) => !pris.some((q) => seGenent(essai(k), q)));
      const place = leve === undefined ? '' : `${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px|${leve}`;
      if (leve !== undefined) pris.push(essai(leve));
      if (place === r.place) continue;
      r.place = place;
      r.el.classList.toggle('effacee', leve === undefined);
      r.el.tabIndex = leve === undefined ? -1 : 0;
      if (leve !== undefined) { r.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; r.tige.style.height = `${Math.max(0, TIGE + leve)}px`; r.b.style.left = `${bord.toFixed(1)}px`; }
    }
  };
  placer();
}
