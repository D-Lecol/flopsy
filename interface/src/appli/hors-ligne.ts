/**
 * Flopsy comme une appli : installé sur l'écran d'accueil, jouable sans réseau, mis à jour avec l'accord du joueur.
 *
 * - Le service worker (sw.js, construit par vite.config.ts depuis hors-ligne/modele-sw.js) garde tout le jeu dans
 *   l'appareil. Il n'est branché que dans le jeu construit, pas pendant le développement (bun run jeu:dev).
 * - Une nouvelle version se télécharge en arrière-plan : un bandeau montre l'avancée, puis propose « Mettre à jour ».
 *   La partie est enregistrée juste avant (avantMiseAJour), puis reprise après le rechargement.
 * - Installer : Chrome sur Android propose son propre bouton (beforeinstallprompt), que le jeu peut déclencher ;
 *   sur iPhone, Safari ne le permet pas : le jeu explique les deux gestes (fenetres.ts, « installer »).
 */
declare const __FLOPSY_VERSION__: { numero: string; commit: string; date: string };

interface Version { numero: string; commit: string; date: string }
type Message =
  | { type: 'progression'; fait: number; total: number; version: Version; premiere: boolean }
  | { type: 'prete' | 'echec'; version: Version; premiere: boolean };

/** L'événement de Chrome qui permet d'afficher sa fenêtre « Installer l'application » au bon moment. */
interface InvitationInstallation extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export type Systeme = 'ios' | 'android' | 'autre';

export const estInstalle = () =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Un téléphone ou une tablette : écran tactile comme pointeur principal. */
export const tactile = () => matchMedia('(pointer: coarse)').matches;

export function systeme(): Systeme {
  const ua = navigator.userAgent;
  // Les iPad récents se présentent comme un Mac : on les reconnaît à leur écran tactile.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'autre';
}

let invitation: InvitationInstallation | null = null;
/** Vrai si le navigateur laisse le jeu ouvrir lui-même la fenêtre d'installation (Chrome, Edge, Samsung…). */
export const installationDirecte = () => invitation !== null;

/** Ouvre la fenêtre d'installation du navigateur ; vrai si le joueur a accepté. */
export async function installerMaintenant(): Promise<boolean> {
  if (!invitation) return false;
  const i = invitation;
  invitation = null;
  await i.prompt();
  return (await i.userChoice).outcome === 'accepted';
}

/** Le bandeau de mise à jour (index.html, #mise-a-jour). */
function bandeau() {
  const el = document.getElementById('mise-a-jour')!;
  const titre = el.querySelector('b')!, detail = el.querySelector('small')!, rempli = el.querySelector<HTMLElement>('.barre-maj span')!;
  let cacherPlusTard = 0;
  const montrer = (etat: string, t: string, d: string, part: number | null) => {
    clearTimeout(cacherPlusTard);
    el.hidden = false;
    el.dataset.etat = etat;
    titre.textContent = t;
    detail.textContent = d;
    el.classList.toggle('indetermine', part === null);
    if (part !== null) rempli.style.width = `${Math.round(part * 100)}%`;
  };
  return {
    montrer,
    cacher: () => { el.hidden = true; },
    cacherDans: (ms: number) => { cacherPlusTard = window.setTimeout(() => { el.hidden = true; }, ms); },
    element: el,
  };
}

const nomVersion = (v: Version) => (v.numero === __FLOPSY_VERSION__.numero ? `v${v.numero} (${v.commit})` : `v${v.numero}`);

export function brancherHorsLigne(o: { avantMiseAJour: () => void; installable: () => void }) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    invitation = e as InvitationInstallation;
    o.installable();
  });
  window.addEventListener('appinstalled', () => { invitation = null; });

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // Installé sur l'écran d'accueil : demander au navigateur de ne pas effacer le jeu pour faire de la place.
  if (estInstalle()) void navigator.storage?.persist?.();

  const b = bandeau();
  let demandee = false;
  let attente: ServiceWorker | null = null;

  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<Message>) => {
    const m = e.data;
    if (!m?.type || demandee) return;
    if (m.premiere) {
      // Première visite : on ne dérange que si le jeu est installé (le joueur attend alors le mode hors ligne).
      if (!estInstalle()) return;
      if (m.type === 'progression') b.montrer('premiere', 'Préparation du mode hors ligne', `${Math.round((100 * m.fait) / m.total)} %`, m.fait / m.total);
      if (m.type === 'prete') { b.montrer('fini', 'Flopsy marche maintenant sans réseau', 'Tout le jeu est dans ton téléphone.', 1); b.cacherDans(4000); }
      if (m.type === 'echec') b.cacher();
      return;
    }
    if (m.type === 'progression') b.montrer('telechargement', 'Nouvelle version de Flopsy', `${nomVersion(m.version)} · téléchargement… ${Math.round((100 * m.fait) / m.total)} %`, m.fait / m.total);
    if (m.type === 'prete') b.montrer('prete', 'Nouvelle version prête', `${nomVersion(m.version)} · ta partie est gardée, tu la retrouves juste après.`, 1);
    // Réseau coupé pendant le téléchargement : on réessaiera plus tard, sans rien dire.
    if (m.type === 'echec') b.cacher();
  });

  b.element.addEventListener('click', async (e) => {
    const action = (e.target as Element).closest<HTMLElement>('[data-maj]')?.dataset.maj;
    if (action === 'plus-tard') b.cacher();
    if (action !== 'installer' || demandee) return;
    // « prete » arrive juste avant que le navigateur range la nouvelle version en attente : on la cherche aussi là.
    const reg = await navigator.serviceWorker.getRegistration();
    const nouvelle = attente ?? reg?.waiting ?? reg?.installing;
    if (!nouvelle) return;
    demandee = true;
    b.montrer('installation', 'Mise à jour…', 'Flopsy redémarre dans un instant.', null);
    o.avantMiseAJour();
    nouvelle.postMessage('activer');
  });
  // La nouvelle version a pris la main : on recharge la page pour l'utiliser (seulement si le joueur l'a demandé).
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (demandee) location.reload(); });

  // Après le chargement de la page, pour ne pas lui voler de bande passante (souvent déjà passé : main.ts attend le pack).
  const enregistrer = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const suivre = (sw: ServiceWorker | null) => {
        if (!sw) return;
        const noter = () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) attente = sw; };
        noter();
        sw.addEventListener('statechange', noter);
      };
      suivre(reg.installing);
      reg.addEventListener('updatefound', () => suivre(reg.installing));
      // Une version attend déjà (téléchargée lors d'une visite précédente) : on la propose tout de suite.
      if (reg.waiting && navigator.serviceWorker.controller) { attente = reg.waiting; reg.waiting.postMessage('version'); }
      // Une partie peut durer : on regarde s'il y a du nouveau toutes les 30 minutes et au retour sur le jeu.
      let derniere = Date.now();
      const verifier = () => { if (Date.now() - derniere > 60_000) { derniere = Date.now(); void reg.update().catch(() => {}); } };
      setInterval(verifier, 30 * 60_000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier(); });
    } catch (e) {
      console.warn('Mode hors ligne indisponible :', e);
    }
  };
  if (document.readyState === 'complete') void enregistrer(); else window.addEventListener('load', () => void enregistrer());
}
