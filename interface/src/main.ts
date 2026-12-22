/**
 * Point d'entrée de l'interface : le vrai moteur du jeu (src/jeu/), les vraies explications (ui/calculs.ts)
 * et les vraies sources (ui/infobulle.ts), avec la nouvelle présentation : paysage, tableau de bord, ticket, documents papier.
 * Aucune règle du jeu n'est écrite ici.
 */
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import { verifierPack, type Pack, type Palier } from '../../src/jeu/pack.js';
import { avancer, decider, finDeMois, gpuDuDatacenter, journeePassee, LITRES_PAR_PISCINE, modeleDe, nouveauMois, nouvellePartie, simulerJournee, totalCout, type Impacts, type Partie } from '../../src/jeu/index.js';
import { ACTION_USAGE, contexte, explication, NOM_IA, type Cible } from './ui/calculs.js';
import { brancherInfobulles, cacher, contenuExplication, contenuSource, montrer } from './ui/infobulle.js';
import { entier, esc } from './format.js';
import { ICONES } from './ui/icones.js';
import { aiguillage, effeuiller, ICONE_USAGE, majCadrans, majEnregistreur, majHorloge, puces, reglages, temps, VITESSES } from './ui/tableau.js';
import { accueil, avance, commentJouer, fin, graphique, installer, sources, type OptionsAccueil } from './ui/fenetres.js';
import { Paysage } from './scene/paysage.js';
import { brancherTiroirBas, PETIT_ECRAN } from './ui/tiroir.js';
import { ficheVisite, nomDuLieu, panneau, type Flux } from './ui/visite.js';
import { detailFacture, facture, factureDuJour, jourDuMois } from './ui/facture.js';
import { allerEnBas, imprimerAlerte, imprimerFinDuMois, imprimerJournee, majTotal, reimprimer, viderTicket } from './ui/ticket.js';
import { CLE_SAUVEGARDE, depuisTexte, factureEnAttente, ouEnEst, versTexte, type Reprise } from './appli/sauvegarde.js';
import { brancherHorsLigne, estInstalle, installationDirecte, installerMaintenant, systeme, tactile } from './appli/hors-ligne.js';

const $ = (id: string) => document.getElementById(id)!;

/** La version du jeu (vite.config.ts) : à côté du logo, le détail au survol. */
declare const __FLOPSY_VERSION__: { numero: string; commit: string; date: string };
function afficherVersion() {
  const { numero, commit, date } = __FLOPSY_VERSION__;
  const el = $('version');
  el.textContent = `v${numero}`;
  el.title = `Flopsy ${numero} · ${commit} · construit le ${new Date(date).toLocaleDateString('fr-FR')}`;
}
afficherVersion();
document.querySelector('#commandes-carte .recentrer')!.innerHTML = ICONES.cible;
// Installé sur l'écran d'accueil : le style s'adapte (tiroir posé sur le bord, hauteur de l'écran sur iPhone).
document.documentElement.classList.toggle('appli', estInstalle());

/**
 * Le cadre de focus (orange) montre au clavier quel bouton s'active avec Entrée. On ne le pose tout seul sur le bouton
 * principal d'une fenêtre que si le joueur utilise le clavier : au doigt ou à la souris, il ne sert à rien.
 */
let auClavier = false;
document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') auClavier = true; }, true);
document.addEventListener('pointerdown', () => { auClavier = false; }, true);

/** Posé juste avant une mise à jour : au redémarrage, la partie reprend directement, sans repasser par l'accueil. */
const REPRENDRE_APRES_MAJ = 'flopsy.reprendre-apres-mise-a-jour';
/** localStorage peut être refusé (navigation privée, réglages) : le jeu marche alors sans sauvegarde. */
const stockage = {
  lire: (cle: string) => { try { return localStorage.getItem(cle); } catch { return null; } },
  ecrire: (cle: string, valeur: string) => { try { localStorage.setItem(cle, valeur); } catch { /* plein ou refusé */ } },
  effacer: (cle: string) => { try { localStorage.removeItem(cle); } catch { /* refusé */ } },
};

/** « il y a 5 min », « hier »… pour la partie gardée. */
function ilYA(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(min) || min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  if (min < 24 * 60) return `il y a ${Math.round(min / 60)} h`;
  return min < 48 * 60 ? 'hier' : `le ${new Date(iso).toLocaleDateString('fr-FR')}`;
}

const CIBLE_DE_LA_SCENE: Record<string, Cible> = {
  'scene.reservoir': 'reservoir', 'scene.tour': 'tour', 'scene.centrale': 'centrale', 'scene.dechets': 'dechets', 'scene.clients': 'ville', 'scene.fibre': 'fibre',
};

/** Pour le décor : la part de l'eau et celle des ventilateurs dans le refroidissement choisi (de 0 à 1). */
function partDuFroid(pack: Pack, id: string) {
  const choisi = pack.refroidissements.find((f) => f.id === id)!, maximum = Math.max(...pack.refroidissements.map((f) => f.wueLParKwh), 1e-9);
  const eau = Math.min(1, choisi.wueLParKwh / maximum);
  return { eau, air: 1 - 0.6 * eau };
}

async function demarrer() {
  const packStandard = verifierPack(await (await fetch('./pack.json')).json());
  let pack: Pack = packStandard;
  // Sans WebGL (vieux PC), la scène ne démarre pas : le jeu reste jouable avec le tableau de bord et la facture.
  let paysage: Paysage | null = null;
  try { paysage = new Paysage($('scene') as HTMLCanvasElement); } catch (e) {
    console.error('La scène 3D n’a pas pu démarrer :', e);
    $('vue').insertAdjacentHTML('beforeend', '<p class="sans-3d">La vue 3D n’est pas disponible sur cet appareil : le jeu continue avec le tableau de bord et la facture.</p>');
  }

  const tiroirBas = brancherTiroirBas(document.querySelector<HTMLElement>('.tableau')!);

  type Fenetre = 'accueil' | 'aide' | 'avance' | 'facture' | 'detail' | 'jour' | 'fin' | 'sources' | 'graphique' | 'installer' | null;
  let erreurFichier = '';
  let zone = pack.pays[0]!.zone;
  let partie: Partie = nouvellePartie(pack, zone);
  let indexVitesse = 1;
  let enPause = true;
  let fraction = 0;
  let dejaDit = new Set<string>();
  let fenetreOuverte: Fenetre = 'accueil';
  let retour: Fenetre = null;
  /** Le jour dont la facture est ouverte (compté depuis le début de la partie). */
  let jourOuvert = 0;
  /** Les impacts de chaque jour passé, pour les graphiques. */
  let historique: Impacts[] = [];
  let enCours = simulerJournee(pack, partie);
  /** Une partie est signée (ou reprise) et pas finie : c'est elle qu'on garde dans l'appareil. */
  let enJeu = false;
  /** La partie gardée lors d'une visite précédente, proposée à l'accueil. */
  let reprise: Reprise | null = depuisTexte(stockage.lire(CLE_SAUVEGARDE), packStandard);

  /** L'état montré par les cadrans : les jours passés plus la part écoulée du jour en cours (en temps réel). */
  const affichee = (): Partie => ({
    ...partie,
    recettesDollar: partie.recettesDollar + enCours.recettesDollar * fraction,
    couts: { electriciteEuro: partie.couts.electriciteEuro + enCours.couts.electriciteEuro * fraction, materielEuro: partie.couts.materielEuro + enCours.couts.materielEuro * fraction },
    total: {
      energieKwh: partie.total.energieKwh + enCours.impacts.energieKwh * fraction, eauL: partie.total.eauL + enCours.impacts.eauL * fraction,
      gwpKg: partie.total.gwpKg + enCours.impacts.gwpKg * fraction, adpeKgSb: partie.total.adpeKgSb + enCours.impacts.adpeKgSb * fraction, peMj: partie.total.peMj + enCours.impacts.peMj * fraction,
    },
  });

  // — Fiches de calcul : les vraies explications du jeu (titres en clair : ui/calculs.ts) ————————————————
  const usageMontre = () => pack.usages[Math.floor(fraction * 8 + partie.jour * 8) % pack.usages.length]!;
  const contenu = (cle: string): string | undefined => {
    // Sur la facture d'un jour passé, les fiches montrent le calcul avec les réglages de ce jour-là.
    const passe = fenetreOuverte === 'jour' ? journeePassee(pack, partie, jourOuvert) : null;
    const montree: Partie = passe ? { ...partie, decisions: partie.decisionsPassees[jourOuvert]!, derniereJournee: passe } : partie;
    const quand = passe ? `Le jour ${jourDuMois(pack, jourOuvert).jour}` : 'Hier';
    const avecPalier = (usageId: string, palier: Palier): Partie => ({ ...montree, decisions: { ...montree.decisions, routage: { ...montree.decisions.routage, [usageId]: palier } } });
    // La ville et la ferme : ce sont les clients du datacenter.
    if (cle === 'scene.clients') cle = 'jauge.satisfaction';
    const l = /^ligne\.([\w-]+)\.(petit|moyen|grand)\.(eau|energie|argent|co2)$/.exec(cle);
    if (l) {
      const usage = pack.usages.find((u) => u.id === l[1]);
      const e = usage && explication(contexte(pack, avecPalier(usage.id, l[2] as Palier), usage, quand), `jauge.${l[3]}`);
      return e ? contenuExplication(e) : undefined;
    }
    // Un usage (Mails, Code…) : l'eau, l'électricité et le coût d'une question, sous un seul titre.
    const u = /^usage\.([\w-]+)\.(petit|moyen|grand)$/.exec(cle);
    if (u) {
      const usage = pack.usages.find((x) => x.id === u[1]);
      if (!usage) return undefined;
      const palier = u[2] as Palier;
      const c = contexte(pack, avecPalier(usage.id, palier), usage);
      const parties = (['eau', 'energie', 'argent'] as const).map((g) => contenuExplication(explication(c, `jauge.${g}`)!));
      // Une seule zone « source » (la dernière) : les pastilles de toute la fiche y affichent leur provenance.
      const sansSource = parties.map((h, i) => (i < parties.length - 1 ? h.replace(/<div class="source-choisie">[\s\S]*<\/div>\s*$/, '') : h));
      return `<div class="titre-usage">${ICONES[ICONE_USAGE[usage.id] ?? 'bulle']}<div><b>${esc(usage.libelle)}</b><small>pour ${esc(ACTION_USAGE[usage.id]?.[0] ?? 'une question')}, avec la ${NOM_IA[palier]} IA (${esc(modeleDe(pack, palier).libelle)})</small></div></div><div class="sections">${sansSource.join('')}</div>`;
    }
    if (cle.startsWith('visite.')) return ficheVisite(pack, partie, partie.derniereJournee ?? enCours, cle);
    const e = explication(contexte(pack, montree, usageMontre(), quand), cle);
    if (e) return contenuExplication(e);
    const ref = (k: string) => pack.references[k];
    const p = /^pays\.(\w+)$/.exec(cle);
    if (p) return contenuSource(ref(`pays.${p[1]}.mix.gwp`)!) + contenuSource(ref(`pays.${p[1]}.mix.eau`)!);
    const f = /^refroidissement\.(\w+)$/.exec(cle);
    if (f) return contenuSource(ref(`refroidissement.${f[1]}.pue`)!, 'PUE : électricité en plus pour refroidir') + contenuSource(ref(`refroidissement.${f[1]}.wue`)!, 'Eau évaporée sur place');
    return ref(cle) ? contenuSource(ref(cle)!) : undefined;
  };
  brancherInfobulles({ contenu, surligner: (c) => paysage?.surligner(c), source: (r) => pack.references[r] });
  // Clic dans le décor : ouvre la fiche de l'objet touché. Dans le vide, ou un second clic sur le même objet : la ferme.
  let ouverteDansLaScene: string | null = null;
  $('scene').addEventListener('click', (e) => {
    const doigt = paysage?.dernierPointeur === 'touch' || paysage?.dernierPointeur === 'pen';
    const cle = paysage?.elementSous(e.clientX, e.clientY, doigt ? 24 : 0);
    const html = cle && contenu(cle);
    const dejaOuverte = cle === ouverteDansLaScene && !$('infobulle').hidden;
    if (!cle || !html || dejaOuverte) { cacher(); ouverteDansLaScene = null; return; }
    ouverteDansLaScene = cle;
    montrer(html, { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY });
    const cible = CIBLE_DE_LA_SCENE[cle] ?? (cle === 'scene.racks' ? (`racks-${partie.decisions.routage[usageMontre().id]}` as Cible) : null);
    if (cible) paysage?.surligner(cible);
  });

  // — Le panneau de la carte (ce qu'on suit, entrer, sortir), et la place que l'interface laisse à la carte ——————————
  let suivi: Flux | null = null, deplie = false, panneauMontre = '';
  const majVisite = () => {
    if (!paysage) return;
    const html = panneau(partie, { suivi, deplie, vue: paysage.vue, puces: (partie.derniereJournee ?? enCours).gpuParPalier });
    // Le même panneau : on n'y touche pas (un bouton visé au clavier garderait mal le focus).
    if (html !== panneauMontre) $('visite').innerHTML = panneauMontre = html;
  };
  if (paysage) {
    // Rien n'est écrit sur le décor : le nom de ce que la souris survole s'affiche dans le panneau.
    let aide = '';
    paysage.surSurvol = (cle) => {
      const ici = document.getElementById('survol');
      if (!ici) return;
      if (!ici.dataset.nom) aide = ici.textContent!;
      const nom = cle ? nomDuLieu(cle) : '';
      ici.dataset.nom = nom; ici.textContent = nom || aide;
    };
    $('visite').hidden = false; majVisite();
    paysage.surVue = (vue) => {
      suivi = null; deplie = false; majVisite();
      document.documentElement.classList.toggle('dedans', vue === 'dedans');
      cadrer();
      $('scene').setAttribute('aria-label', vue === 'dedans' ? 'La salle des serveurs, vue en 3D. Touche une machine pour savoir à quoi elle sert. Échap pour sortir.' : 'Le datacenter et son paysage, vus en 3D. Touche un élément pour voir son calcul.');
    };
    // La carte se centre sur ce que l'interface ne cache pas : le ticket à droite, le tiroir en bas sur téléphone.
    const cadrer = () => {
      const v = $('vue').getBoundingClientRect(), place = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const petit = PETIT_ECRAN.matches, haut = place(petit ? '.rouleau .temps' : '.enseigne').bottom - v.top;
      const tiroir = place('.tableau').top, couche = petit && v.width > v.height;
      // Sur téléphone, les icônes sont au bord droit : couché, on s'en écarte ; tenu droit, la salle remonte un peu.
      paysage.cadrer({ gauche: 0, droite: petit ? (couche ? 60 : 0) : Math.max(0, v.right - place('.rouleau').left), haut, bas: petit ? Math.min(v.height * 0.42, v.bottom - tiroir + (paysage.vue === 'dedans' && !couche ? 90 : 0)) : 0 });
    };
    const guetteur = new ResizeObserver(cadrer);
    for (const s of ['#vue', '.tableau', '.enseigne', '.rouleau']) guetteur.observe(document.querySelector(s)!);
    cadrer();
  }

  // — Affichage ——————————————————————————————————————————————————————————————————
  const ouvrir = (quoi: Fenetre) => {
    fenetreOuverte = quoi;
    if (paysage) paysage.economie = quoi !== null;
    const f = $('fenetre');
    // D'un document à l'autre, pas d'animation : seul le premier glisse (sinon l'œil voit une image rémanente).
    f.classList.toggle('enchaine', !f.hidden && quoi !== null);
    f.hidden = quoi === null;
    f.innerHTML = quoi === 'accueil' ? accueil(pack, zone, optionsAccueil()) : quoi === 'aide' ? commentJouer(pack, proposerInstallation())
      : quoi === 'avance' ? avance(pack, erreurFichier) : quoi === 'facture' ? facture(pack, partie) : quoi === 'detail' ? detailFacture(pack, partie) : quoi === 'jour' ? factureDuJour(pack, partie, jourOuvert) : quoi === 'fin' ? fin(pack, partie)
        : quoi === 'sources' ? sources(pack) : quoi === 'graphique' ? graphique(pack, historique)
          : quoi === 'installer' ? installer({ systeme: systeme(), directe: installationDirecte() }) : '';
    const principal = f.querySelector<HTMLElement>('.principal');
    if (auClavier) principal?.focus(); else (document.activeElement as HTMLElement | null)?.blur();
  };
  /** Ferme un document qu'on consultait, et revient à celui d'avant (la facture du mois attend toujours d'être réglée). */
  const fermer = () => { const avant = retour; retour = null; ouvrir(avant ?? (enJeu && factureEnAttente(pack, partie) ? 'facture' : null)); };
  const proposerInstallation = () => tactile() && !estInstalle();
  const optionsAccueil = (): OptionsAccueil => {
    if (!reprise) return { proposerInstallation: proposerInstallation() };
    const { mois, jour } = ouEnEst(reprise.pack, reprise.partie);
    const lieu = reprise.pack.pays.find((p) => p.zone === reprise!.partie.zone)?.nom ?? reprise.partie.zone;
    return { proposerInstallation: proposerInstallation(), reprise: { lieu, mois, jour, quand: ilYA(reprise.enregistreeLe), prof: reprise.pack.nom } };
  };
  const nomPays = () => pack.pays.find((p) => p.zone === partie.zone)?.nom ?? partie.zone;

  const rafraichir = () => {
    enCours = simulerJournee(pack, partie);
    $('aiguillage').innerHTML = aiguillage(pack, partie);
    $('reglages').innerHTML = reglages(pack, partie);
    $('puces').innerHTML = puces(pack, partie, partie.derniereJournee ?? enCours);
    $('temps').innerHTML = temps(pack, partie, indexVitesse, enPause);
    majHorloge(fraction);
    $('lieu').textContent = `Datacenter · ${nomPays()}`;
    $('entete-mois').textContent = `Mois ${Math.min(Math.floor(partie.jour / pack.reglages.joursParMois) + 1, pack.reglages.moisParPartie)}`;
    majCadrans(pack, affichee());
    majTotal(partie);
    majEnregistreur(historique);
    majVisite();
    const j = partie.derniereJournee ?? enCours;
    if (paysage) paysage.etat = {
      charge: Math.min(1, j.servies / Math.max(1, j.demande)) * Math.min(1, 0.35 + j.occupation),
      eau: Math.max(0, 1 - partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE)),
      co2ParKwh: pack.pays.find((p) => p.zone === partie.zone)!.mix.parKwh.gwp * 1000,
      sature: j.occupation > 1,
      puces: { total: gpuDuDatacenter(pack), baies: pack.reglages.emplacementsDeRacks, parPalier: j.gpuParPalier },
      froid: partDuFroid(pack, partie.decisions.refroidissement),
    };
  };

  // — La partie gardée dans l'appareil (appli/sauvegarde.ts) ————————————————————————————————
  const enregistrer = () => {
    if (!enJeu || partie.fin) return;
    stockage.ecrire(CLE_SAUVEGARDE, versTexte({ pack, deProf: pack !== packStandard, partie, historique, fraction, dejaDit: [...dejaDit], indexVitesse }));
  };
  const oublier = () => { stockage.effacer(CLE_SAUVEGARDE); reprise = null; };
  const reprendre = (r: Reprise) => {
    pack = r.pack; zone = r.partie.zone; partie = r.partie; historique = r.historique; fraction = r.fraction;
    dejaDit = new Set(r.dejaDit); indexVitesse = Math.min(r.indexVitesse, VITESSES.length - 1); enPause = true; enJeu = true; reprise = null;
    reimprimer(pack, partie);
    rafraichir();
    ouvrir(factureEnAttente(pack, partie) ? 'facture' : null);
  };
  // Quitter le jeu, changer d'appli, fermer l'onglet : on garde aussi l'heure du jour en cours.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enregistrer(); });
  window.addEventListener('pagehide', enregistrer);

  // — Actions ——————————————————————————————————————————————————————————————————————
  const nouvelle = () => { partie = nouvellePartie(pack, zone); fraction = 0; enPause = true; dejaDit = new Set(); historique = []; viderTicket(); };
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.action === 'pays') { zone = t.dataset.zone!; partie = nouvellePartie(pack, zone); rafraichir(); }
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (!b || b instanceof HTMLInputElement) return;
    const a = b.dataset;
    switch (a.action) {
      case 'entrer': cacher(); paysage?.entrer(); return;
      case 'sortir': cacher(); paysage?.sortir(); return;
      case 'suivre': suivi = suivi === a.flux ? null : (a.flux as Flux); deplie = false; paysage?.suivre(suivi); majVisite(); $('visite').querySelector<HTMLElement>(`[data-flux="${a.flux}"]`)?.focus({ preventScroll: true }); return;
      case 'lire': deplie = true; majVisite(); $('visite').querySelector<HTMLElement>('.long .lien')?.focus({ preventScroll: true }); return;
      case 'zoom-plus': paysage?.approcher(1.4); return;
      case 'zoom-moins': paysage?.approcher(1 / 1.4); return;
      case 'recentrer': paysage?.recentrer(); return;
      case 'commencer': nouvelle(); oublier(); enJeu = true; ouvrir('aide'); break;
      case 'reprendre': if (reprise) reprendre(reprise); return;
      case 'installer': retour = fenetreOuverte; ouvrir('installer'); return;
      case 'installer-maintenant': void installerMaintenant().then(() => { ouvrir(retour); retour = null; }); return;
      case 'compris': ouvrir(null); break;
      case 'avance': erreurFichier = ''; ouvrir('avance'); return;
      case 'fermer-avance': ouvrir('accueil'); return;
      case 'partie-standard': changerDePack(packStandard); return;
      case 'aide': ouvrir('aide'); return;
      case 'rejouer': enJeu = false; oublier(); ouvrir('accueil'); enPause = true; break;
      case 'continuer':
        imprimerFinDuMois(partie.jour / pack.reglages.joursParMois, totalCout(partie.mois.couts));
        partie = nouveauMois(partie); enPause = false; ouvrir(null); break;
      case 'sources': case 'graphique': case 'detail': retour = fenetreOuverte; ouvrir(a.action); return;
      // D'un jour à l'autre, « Fermer » ramène toujours là d'où on est parti : la carte, ou la facture du mois.
      case 'jour': if (fenetreOuverte !== 'jour') retour = fenetreOuverte; jourOuvert = Number(a.jour); ouvrir('jour'); $('fenetre').scrollTop = 0; return;
      case 'fermer': fermer(); return;
      case 'lecture': enPause = !enPause; break;
      case 'vitesse': indexVitesse = Number(a.index); break;
      case 'routage': partie = decider(pack, partie, { routage: { ...partie.decisions.routage, [a.usage!]: a.palier as Palier } }); break;
      case 'batch': partie = decider(pack, partie, { batch: Number(a.batch) }); break;
      case 'froid': partie = decider(pack, partie, { refroidissement: a.froid! }); break;
      // Petit écran : un onglet du tableau de bord à la fois, et la facture dans un tiroir.
      case 'onglet': document.querySelector<HTMLElement>('.tableau')!.dataset.onglet = a.onglet!; document.querySelectorAll('.onglets button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); tiroirBas.ouvrirSiReplie(); return;
      // La facture s'ouvre sous le tableau de bord : on replie celui-ci pour la voir.
      case 'tiroir': { const r = document.querySelector('.rouleau')!; const ouvert = r.classList.toggle('ouvert'); b.setAttribute('aria-expanded', String(ouvert)); if (ouvert) { tiroirBas.replier(); allerEnBas(); } return; }
    }
    rafraichir();
    enregistrer();
  });
  // Échap ferme une seule chose à la fois : la fiche, puis le document qu'on consultait, puis la visite du datacenter.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !$('infobulle').hidden || !['detail', 'jour', 'sources', 'graphique', 'installer'].includes(fenetreOuverte ?? '')) return;
    e.stopImmediatePropagation(); fermer();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' && fenetreOuverte === null && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) { e.preventDefault(); enPause = !enPause; rafraichir(); }
  });
  // La carte au clavier : flèches pour glisser, + et − pour zoomer, 0 pour revenir au départ, Échap pour sortir du
  // datacenter. Échap ferme d'abord la fiche ouverte (d'où `capture` : on regarde avant que la fiche ne se ferme).
  const PAS: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  document.addEventListener('keydown', (e) => {
    if (!paysage || fenetreOuverte !== null || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    const pas = PAS[e.key];
    if (pas) { e.preventDefault(); paysage.pousser(pas[0] * 90, pas[1] * 90); } else if (e.key === '+' || e.key === '=') paysage.approcher(1.25);
    else if (e.key === '-') paysage.approcher(0.8); else if (e.key === '0' || e.key === 'Home') paysage.recentrer();
    else if (e.key === 'Escape' && $('infobulle').hidden && paysage.vue === 'dedans') paysage.sortir();
  }, true);

  // — Partie du professeur ——————————————————————————————————————————————————————————
  /**
   * Une partie de professeur : on l'essaie entièrement (chaque pays, et tout ce qui s'affiche) AVANT de toucher à la
   * partie en cours. Si quelque chose casse, l'erreur remonte et la partie d'avant (avec son ticket) reste intacte.
   */
  const changerDePack = (nouveau: Pack) => {
    for (const p of nouveau.pays) {
      const essai = nouvellePartie(nouveau, p.zone), jour = simulerJournee(nouveau, essai);
      accueil(nouveau, p.zone); aiguillage(nouveau, essai); reglages(nouveau, essai); puces(nouveau, essai, jour); temps(nouveau, essai, indexVitesse, true);
    }
    pack = nouveau; zone = pack.pays[0]!.zone; enJeu = false; nouvelle(); rafraichir(); ouvrir('accueil');
  };
  document.addEventListener('change', async (e) => {
    const champ = e.target as HTMLInputElement;
    if (champ.id !== 'fichier-partie' || !champ.files?.[0]) return;
    try { changerDePack(verifierPack(JSON.parse(await champ.files[0].text()))); } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      erreurFichier = err instanceof SyntaxError ? 'Ce fichier n’est pas un fichier JSON.'
        : message.startsWith('ce fichier') ? `${message.charAt(0).toUpperCase()}${message.slice(1)}. Demande à ton professeur de refaire le fichier.`
          : 'Cette partie ne peut pas être jouée (fichier abîmé ou ancienne version). Demande à ton professeur de refaire le fichier.';
      ouvrir('avance');
    }
  });

  // — Alertes : imprimées en rouge sur le ticket, une fois par partie ——————————————————————————
  const dire = (cle: string, texte: string) => { if (!dejaDit.has(cle)) { dejaDit.add(cle); imprimerAlerte(texte); } };
  const surveiller = () => {
    const j = partie.derniereJournee;
    if (!j) return;
    const reste = 1 - partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE);
    if (j.occupation > 1) dire('plein', 'Machines pleines : des questions restent sans réponse. Une petite IA prend bien moins de place.');
    if (j.qualite < pack.reglages.satisfactionMinimale) dire('qualite', 'Des clients sont déçus : IA trop petite, ou réponse trop lente.');
    const budget = totalCout(partie.couts) / pack.reglages.budgetEuro;
    if (budget > 0.5) dire('budget50', 'La moitié du budget est dépensée.');
    if (budget > 0.8) dire('budget80', '80 % du budget est dépensé !');
    if (reste < 0.5) dire('eau50', 'La moitié de la réserve d’eau est utilisée.');
    if (reste < 0.2) dire('eau20', 'Il ne reste que 20 % de la réserve d’eau !');
  };

  // — Le temps ——————————————————————————————————————————————————————————————————————
  let avant = performance.now(), derniereMaj = 0;
  const boucle = (maintenant: number) => {
    const dt = Math.min(0.25, (maintenant - avant) / 1000);
    avant = maintenant;
    if (!enPause && fenetreOuverte === null) {
      fraction += (dt * VITESSES[indexVitesse]!) / pack.reglages.secondesReellesParJour;
      if (fraction >= 1) {
        fraction = Math.min(fraction - 1, 0.99);
        const jourAvant = (partie.jour % pack.reglages.joursParMois) + 1;
        partie = avancer(pack, partie);
        imprimerJournee(pack, partie);
        historique.push(partie.derniereJournee!.impacts);
        surveiller();
        if (partie.fin) { enPause = true; enJeu = false; oublier(); rafraichir(); ouvrir('fin'); } else if (finDeMois(pack, partie)) { enPause = true; rafraichir(); ouvrir('facture'); } else rafraichir();
        enregistrer();
        effeuiller(jourAvant);
      }
      if (maintenant - derniereMaj > 120) {
        derniereMaj = maintenant;
        majCadrans(pack, affichee());
        majHorloge(fraction);
      }
    }
    requestAnimationFrame(boucle);
  };
  // — Comme une appli : mise à jour proposée, installation (appli/hors-ligne.ts) ————————————————————
  brancherHorsLigne({
    // Juste avant la mise à jour : garder la partie, et la reprendre directement au redémarrage.
    avantMiseAJour: () => { enregistrer(); if (enJeu) try { sessionStorage.setItem(REPRENDRE_APRES_MAJ, '1'); } catch { /* refusé */ } },
    // Chrome vient d'autoriser son bouton « Installer » : la fiche ouverte peut maintenant le proposer.
    installable: () => { if (fenetreOuverte === 'installer' || fenetreOuverte === 'accueil') ouvrir(fenetreOuverte); },
  });

  rafraichir();
  let apresMiseAJour = false;
  try { apresMiseAJour = sessionStorage.getItem(REPRENDRE_APRES_MAJ) === '1'; sessionStorage.removeItem(REPRENDRE_APRES_MAJ); } catch { /* refusé */ }
  if (apresMiseAJour && reprise) reprendre(reprise); else ouvrir('accueil');
  requestAnimationFrame(boucle);
  // L'écran d'ouverture s'efface quand le jeu est prêt.
  const ecranOuverture = $('chargement');
  ecranOuverture.classList.add('fini');
  setTimeout(() => ecranOuverture.remove(), 400);
}

demarrer().catch((e: unknown) => {
  document.getElementById('chargement')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<p style="padding:16px">Le jeu n’a pas pu démarrer : ${String(e instanceof Error ? e.message : e)}</p>`);
  console.error(e);
});
