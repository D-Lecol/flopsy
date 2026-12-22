/**
 * Sur téléphone (760 px de large ou moins, ou couché : 500 px de haut ou moins), le tableau de bord est un tiroir posé sur la carte, en bas de l'écran.
 * On le tire avec le doigt par sa poignée ou par ses onglets ; il s'arrête à l'une de trois hauteurs :
 * - replié : seuls les onglets dépassent, la carte prend tout l'écran ;
 * - à moitié : 40 % de l'écran ;
 * - grand : presque tout l'écran (l'en-tête et le temps restent visibles).
 * Toucher la poignée replie le tiroir ou l'ouvre à moitié ; toucher un onglet l'ouvre s'il est replié.
 */
type Hauteur = 'replie' | 'moitie' | 'grand';
const ORDRE: Hauteur[] = ['replie', 'moitie', 'grand'];

export interface TiroirBas {
  /** Ouvre le tiroir à moitié s'il est replié (un onglet vient d'être touché). */
  ouvrirSiReplie(): void;
  replier(): void;
}

/** Un écran étroit, ou très bas (un téléphone tenu à l'horizontale). La même règle est à la fin de style.css. */
export const PETIT_ECRAN = matchMedia('(max-width: 760px), (max-height: 500px)');

export function brancherTiroirBas(tableau: HTMLElement): TiroirBas {
  const poignee = tableau.querySelector<HTMLElement>('.poignee')!;
  const onglets = tableau.querySelector<HTMLElement>('.onglets')!;
  let hauteur: Hauteur = 'replie';

  const hauteurEcran = () => tableau.parentElement!.clientHeight;
  // Grand ouvert, le tiroir s'arrête sous la barre du temps (plus bas quand le jeu installé passe sous l'heure du téléphone).
  const hautLibre = () => {
    const temps = document.querySelector('.rouleau .temps')?.getBoundingClientRect();
    return temps && temps.height > 0 ? temps.bottom - tableau.parentElement!.getBoundingClientRect().top + 8 : 110;
  };
  const pixels = (h: Hauteur) => {
    if (h === 'grand') return hauteurEcran() - hautLibre() - (parseFloat(getComputedStyle(tableau).bottom) || 0);
    if (h === 'moitie') return Math.round(hauteurEcran() * 0.4);
    // Replié : la poignée, les onglets et le petit bord du bas de la carte.
    const style = getComputedStyle(tableau);
    return poignee.offsetHeight + onglets.offsetHeight + (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderTopWidth) || 0);
  };
  const poser = (h: Hauteur) => {
    hauteur = h;
    // Replié, la hauteur vient du CSS (.tableau.replie) : au démarrage, le style n'est peut-être pas encore chargé.
    if (h === 'replie') tableau.style.removeProperty('--haut');
    else tableau.style.setProperty('--haut', `${pixels(h)}px`);
    tableau.classList.toggle('replie', h === 'replie');
    tableau.dataset.hauteur = h; // le CSS assombrit la carte quand le tiroir est grand ouvert
    if (h === 'replie') tableau.scrollTop = 0;
  };
  const appliquer = () => {
    if (PETIT_ECRAN.matches) poser(hauteur);
    else { tableau.style.removeProperty('--haut'); tableau.classList.remove('replie'); delete tableau.dataset.hauteur; }
  };
  PETIT_ECRAN.addEventListener('change', appliquer);
  window.addEventListener('resize', appliquer);
  appliquer();

  // Tirer : le tiroir suit le doigt, puis s'arrête à une des trois hauteurs. Un petit geste reste un toucher.
  let geste: { y: number; h: number; tire: boolean; vitesse: number; t: number; dernierY: number } | null = null;
  const debut = (e: PointerEvent) => {
    if (!PETIT_ECRAN.matches || (e.pointerType === 'mouse' && e.button !== 0)) return;
    geste = { y: e.clientY, h: tableau.getBoundingClientRect().height, tire: false, vitesse: 0, t: e.timeStamp, dernierY: e.clientY };
  };
  const bouger = (e: PointerEvent) => {
    if (!geste) return;
    const dy = e.clientY - geste.y;
    if (!geste.tire) {
      if (Math.abs(dy) < 8) return;
      geste.tire = true;
      tableau.classList.add('tire');
      // Capturer seulement une fois le geste lancé : un simple toucher doit rester un clic sur l'onglet.
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* déjà relâché */ }
    }
    const dt = e.timeStamp - geste.t;
    if (dt > 0) geste.vitesse = (e.clientY - geste.dernierY) / dt;
    geste.t = e.timeStamp; geste.dernierY = e.clientY;
    tableau.style.setProperty('--haut', `${Math.min(pixels('grand'), Math.max(pixels('replie'), geste.h - dy))}px`);
  };
  const fin = () => {
    if (!geste) return;
    const { tire, vitesse } = geste;
    geste = null;
    if (!tire) return;
    tableau.classList.remove('tire');
    // Le clic qui suit un geste ne doit pas changer d'onglet.
    const bloquer = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', bloquer, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', bloquer, { capture: true }), 0);
    const actuelle = tableau.getBoundingClientRect().height;
    if (Math.abs(vitesse) > 0.5) {
      // Un geste rapide (plus de 0,5 pixel par milliseconde) va à la hauteur suivante dans son sens.
      const au = vitesse < 0 ? ORDRE.find((h) => pixels(h) > actuelle + 1) : [...ORDRE].reverse().find((h) => pixels(h) < actuelle - 1);
      poser(au ?? (vitesse < 0 ? 'grand' : 'replie'));
    } else {
      poser(ORDRE.reduce((a, b) => (Math.abs(pixels(b) - actuelle) < Math.abs(pixels(a) - actuelle) ? b : a)));
    }
  };
  for (const el of [poignee, onglets]) {
    el.addEventListener('pointerdown', debut);
    el.addEventListener('pointermove', bouger);
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  }
  poignee.addEventListener('click', () => poser(hauteur === 'replie' ? 'moitie' : 'replie'));

  return {
    ouvrirSiReplie: () => { if (PETIT_ECRAN.matches && hauteur === 'replie') poser('moitie'); },
    replier: () => { if (PETIT_ECRAN.matches) poser('replie'); },
  };
}
