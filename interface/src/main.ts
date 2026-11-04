/**
 * Point d'entrée de l'interface : charge le pack de données, relie le moteur du jeu (src/jeu/),
 * la scène 3D (scene/) et les panneaux (ui/). Aucune règle du jeu n'est écrite ici.
 */
// Polices installées avec le jeu (pas de Google Fonts : aucune requête vers un autre site).
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import { verifierPack, type Pack, type Palier } from '../../src/jeu/pack.js';
import {
  avancer, coutRequete, decider, finDeMois, LITRES_PAR_PISCINE, nouveauMois, nouvellePartie, simulerJournee, totalCout, type Partie,
} from '../../src/jeu/index.js';
import { Plateau } from './scene/plateau.js';
import { contexte, explication, type Cible } from './ui/calculs.js';
import { accueil, avance, commentJouer, facture, fin, sources } from './ui/fenetres.js';
import { brancherInfobulles, contenuExplication, contenuSource, montrer } from './ui/infobulle.js';
import { jauges, pilotage, requete, temps, VITESSES } from './ui/panneaux.js';

const $ = (id: string) => document.getElementById(id)!;

/** Les éléments du décor désignés par un clic dans la scène. */
const CIBLE_DE_LA_SCENE: Record<string, Cible> = {
  'scene.reservoir': 'reservoir', 'scene.tour': 'tour', 'scene.centrale': 'centrale', 'scene.eoliennes': 'eoliennes',
  'scene.dechets': 'dechets', 'scene.ville': 'ville',
};

async function demarrer() {
  /** Le pack standard (livré avec le jeu), et le pack joué : le standard ou une partie préparée par un professeur. */
  const packStandard = verifierPack(await (await fetch('./pack.json')).json());
  let pack: Pack = packStandard;
  let plateau: Plateau | null = null;
  /** (Re)crée la scène 3D pour le pack joué. Sans WebGL, le jeu reste jouable avec ses panneaux. */
  const creerScene = () => {
    plateau?.detruire();
    plateau = null;
    try {
      plateau = new Plateau($('scene'), pack.reglages.emplacementsDeRacks);
    } catch (e) {
      console.error('La scène 3D n’a pas pu démarrer :', e);
      $('scene').innerHTML = '<p class="sans-3d">La vue 3D n’est pas disponible sur cet appareil : le jeu continue avec les panneaux.</p>';
    }
  };
  creerScene();

  type Fenetre = 'accueil' | 'aide' | 'avance' | 'facture' | 'fin' | 'sources' | null;
  let erreurFichier = '';
  let zone = pack.pays[0]!.zone;
  let partie: Partie = nouvellePartie(pack, zone);
  let indexVitesse = VITESSES.indexOf(1);
  let enPause = true;
  /** Avancée dans la journée en cours, de 0 à 1. */
  let fraction = 0;
  let maxEauParJour = 1;
  let maxEnergieParJour = 1;
  /** Les messages déjà montrés pendant la partie (chacun une seule fois). */
  let dejaDit = new Set<string>();
  let fenetreOuverte: Fenetre = 'accueil';
  let retourSources: Fenetre = null;

  /** La journée en cours, calculée d'avance : les jauges avancent à son rythme pendant que l'horloge tourne. */
  let enCours = simulerJournee(pack, partie);
  const recalculer = () => { enCours = simulerJournee(pack, partie); };
  /** L'état affiché : le total des jours passés, plus la part déjà écoulée de la journée en cours. */
  const affichee = (): Partie => ({
    ...partie,
    recettesDollar: partie.recettesDollar + enCours.recettesDollar * fraction,
    couts: {
      electriciteEuro: partie.couts.electriciteEuro + enCours.couts.electriciteEuro * fraction,
      materielEuro: partie.couts.materielEuro + enCours.couts.materielEuro * fraction,
    },
    total: {
      energieKwh: partie.total.energieKwh + enCours.impacts.energieKwh * fraction,
      eauL: partie.total.eauL + enCours.impacts.eauL * fraction,
      gwpKg: partie.total.gwpKg + enCours.impacts.gwpKg * fraction,
      adpeKgSb: partie.total.adpeKgSb + enCours.impacts.adpeKgSb * fraction,
      peMj: partie.total.peMj + enCours.impacts.peMj * fraction,
    },
  });
  /** Met à jour les chiffres des jauges sans reconstruire les boutons (un clic en cours n'est pas perdu). */
  const majJauges = () => {
    const modele = document.createElement('template');
    modele.innerHTML = jauges(pack, affichee());
    for (const nouvelle of modele.content.querySelectorAll<HTMLElement>('.jauge')) {
      const actuelle = $('jauges').querySelector<HTMLElement>(`.jauge[data-info="${nouvelle.dataset.info}"]`);
      if (!actuelle) continue;
      actuelle.style.cssText = nouvelle.style.cssText;
      for (const sel of ['.valeur', '.equiv']) {
        const a = actuelle.querySelector(sel), n = nouvelle.querySelector(sel);
        if (a && n && a.innerHTML !== n.innerHTML) a.innerHTML = n.innerHTML;
      }
      const a = actuelle.querySelector<HTMLElement>('.barre i'), n = nouvelle.querySelector<HTMLElement>('.barre i');
      if (a && n) a.style.width = n.style.width;
    }
  };

  // La requête montrée change toutes les 3 heures de jeu, en faisant le tour des usages.
  const tranche = () => partie.jour * 8 + Math.floor(fraction * 8);
  const usageCourant = () => pack.usages[tranche() % pack.usages.length]!;

  // — Infobulles : le calcul avec les valeurs de la partie ——————————————————————
  const contenu = (cle: string): string | undefined => {
    const e = explication(contexte(pack, partie, usageCourant()), cle);
    if (e) return contenuExplication(e);
    const ref = (k: string) => pack.references[k];
    const p = /^pays\.(\w+)$/.exec(cle);
    if (p) return contenuSource(ref(`pays.${p[1]}.mix.gwp`)!) + contenuSource(ref(`pays.${p[1]}.mix.eau`)!);
    const f = /^refroidissement\.(\w+)$/.exec(cle);
    if (f) return contenuSource(ref(`refroidissement.${f[1]}.pue`)!, 'PUE : électricité en plus pour refroidir') + contenuSource(ref(`refroidissement.${f[1]}.wue`)!, 'Eau évaporée sur place');
    return ref(cle) ? contenuSource(ref(cle)!) : undefined;
  };
  brancherInfobulles({ contenu, surligner: (c) => plateau?.surligner(c), source: (r) => pack.references[r] });
  $('scene').addEventListener('click', (e) => {
    const cle = plateau?.elementSous(e.clientX, e.clientY);
    const html = cle && contenu(cle);
    if (!cle || !html) return;
    montrer(html, { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY });
    const cible = CIBLE_DE_LA_SCENE[cle] ?? (cle === 'scene.racks' ? (`racks-${partie.decisions.routage[usageCourant().id]}` as Cible) : null);
    if (cible) plateau?.surligner(cible);
  });

  // — Affichage —————————————————————————————————————————————————————————————
  const ouvrir = (quoi: Fenetre) => {
    fenetreOuverte = quoi;
    const f = $('fenetre');
    f.hidden = quoi === null;
    f.innerHTML = quoi === 'accueil' ? accueil(pack, zone) : quoi === 'aide' ? commentJouer(pack) : quoi === 'avance' ? avance(pack, erreurFichier) : quoi === 'facture' ? facture(pack, partie) : quoi === 'fin' ? fin(pack, partie) : quoi === 'sources' ? sources(pack) : '';
    (f.querySelector('.principal') as HTMLElement | null)?.focus();
  };

  const afficherTemps = () => { $('temps').innerHTML = temps(pack, partie, indexVitesse, enPause, fraction); };
  const afficherRequete = () => {
    const u = usageCourant();
    $('requete').innerHTML = requete(pack, partie, u.id, coutRequete(pack, partie.zone, partie.decisions, partie.decisions.routage[u.id]!, u));
  };

  const rafraichir = () => {
    recalculer();
    $('jauges').innerHTML = jauges(pack, affichee());
    // Le premier jour, l'état des machines vient de la journée qui s'annonce.
    $('pilotage').innerHTML = pilotage(pack, { ...partie, derniereJournee: partie.derniereJournee ?? enCours });
    afficherTemps();
    afficherRequete();
    // Avant le premier jour, on montre la journée qui s'annonce avec les choix en cours.
    const j = partie.derniereJournee ?? simulerJournee(pack, partie);
    const charge = { petit: 0, moyen: 0, grand: 0 } as Record<Palier, number>;
    const racks = { petit: 0, moyen: 0, grand: 0 } as Record<Palier, number>;
    const gpuParRack = pack.reglages.serveursParRack * pack.constantes.gpuParServeur;
    for (const p of ['petit', 'moyen', 'grand'] as Palier[]) {
      charge[p] = j.chargeParPalier[p] / Math.max(1, j.servies);
      racks[p] = Math.ceil(j.gpuParPalier[p] / gpuParRack);
    }
    maxEauParJour = Math.max(maxEauParJour, j.impacts.eauL);
    maxEnergieParJour = Math.max(maxEnergieParJour, j.impacts.energieKwh);
    plateau?.afficher({
      racks,
      charge,
      emplacements: pack.reglages.emplacementsDeRacks,
      eauRestante: Math.max(0, 1 - partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE)),
      intensiteEau: j.impacts.eauL / maxEauParJour,
      intensiteEnergie: j.impacts.energieKwh / maxEnergieParJour,
      eoliennes: partie.derniereJournee ? (j.impacts.energieKwh * 365) / 4_200_000 : 0,
      gwpParKwh: pack.pays.find((p) => p.zone === partie.zone)!.mix.parKwh.gwp,
      activite: Math.min(1, j.servies / Math.max(1, j.demande)),
      metauxIphone: partie.total.adpeKgSb / 0.002,
      refroidissement: partie.decisions.refroidissement,
      restrictionsEau: partie.total.eauL > 0.85 * pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE,
    });
  };

  // — Actions ———————————————————————————————————————————————————————————————
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (!b || b instanceof HTMLInputElement) return;
    const a = b.dataset;
    switch (a.action) {
      case 'pays': zone = a.zone!; ouvrir('accueil'); return;
      case 'commencer': partie = nouvellePartie(pack, zone); fraction = 0; enPause = true; dejaDit = new Set(); ouvrir('aide'); break;
      case 'compris': ouvrir(null); break;
      case 'avance': erreurFichier = ''; ouvrir('avance'); return;
      case 'fermer-avance': ouvrir('accueil'); return;
      case 'partie-standard': changerDePack(packStandard); return;
      case 'aide': ouvrir('aide'); return;
      case 'rejouer': ouvrir('accueil'); enPause = true; break;
      case 'continuer': partie = nouveauMois(partie); enPause = false; ouvrir(null); break;
      case 'sources': retourSources = fenetreOuverte; ouvrir('sources'); return;
      case 'fermer': ouvrir(retourSources); retourSources = null; return;
      case 'lecture': enPause = !enPause; break;
      case 'routage': partie = decider(pack, partie, { routage: { ...partie.decisions.routage, [a.usage!]: a.palier as Palier } }); break;
      case 'batch': partie = decider(pack, partie, { batch: Number(a.batch) }); break;
      case 'froid': partie = decider(pack, partie, { refroidissement: a.froid! }); break;
    }
    rafraichir();
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id !== 'vitesse') return;
    indexVitesse = Number(t.value);
    // Seule l'étiquette change : le curseur garde le focus pendant qu'on le fait glisser.
    const label = t.closest('label');
    const v = VITESSES[indexVitesse]!;
    if (label?.firstChild) label.firstChild.textContent = `Vitesse ×${v.toLocaleString('fr-FR')} · 1 jour = ${(pack.reglages.secondesReellesParJour / v).toLocaleString('fr-FR', { maximumSignificantDigits: 2 })} s `;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' && fenetreOuverte === null && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      enPause = !enPause;
      afficherTemps();
    }
  });

  // — Avancé : jouer une partie préparée par un professeur ——————————————————————————
  const changerDePack = (nouveau: Pack) => {
    // On essaie d'abord le nouveau pack dans chaque pays (une partie et une journée).
    for (const p of nouveau.pays) simulerJournee(nouveau, nouvellePartie(nouveau, p.zone));
    const avant = { pack, zone, partie, dejaDit, fraction, maxEauParJour, maxEnergieParJour };
    try {
      pack = nouveau;
      zone = pack.pays[0]!.zone;
      partie = nouvellePartie(pack, zone);
      dejaDit = new Set();
      fraction = 0;
      enPause = true;
      maxEauParJour = 1;
      maxEnergieParJour = 1;
      creerScene();
      rafraichir();
      derniereTranche = tranche();
      ouvrir('accueil');
    } catch (err) {
      // Un plantage à l'affichage : on remet la partie d'avant, intacte.
      ({ pack, zone, partie, dejaDit, fraction, maxEauParJour, maxEnergieParJour } = avant);
      creerScene();
      rafraichir();
      throw err;
    }
  };
  document.addEventListener('change', async (e) => {
    const champ = e.target as HTMLInputElement;
    if (champ.id !== 'fichier-partie' || !champ.files?.[0]) return;
    try {
      changerDePack(verifierPack(JSON.parse(await champ.files[0].text())));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      erreurFichier = err instanceof SyntaxError ? 'Ce fichier n’est pas un fichier JSON.'
        // Les messages de verifierPack disent ce qui manque ; une autre erreur est technique : on ne la montre pas telle quelle.
        : message.startsWith('ce fichier') ? `${message.charAt(0).toUpperCase()}${message.slice(1)}. Demande à ton professeur de refaire le fichier.`
        : 'Cette partie ne peut pas être jouée (le fichier est abîmé ou d’une ancienne version). Demande à ton professeur de refaire le fichier.';
      ouvrir('avance');
    }
  });

  // — Les messages : ce qui ne va pas, dit simplement, une fois par partie ———————————————
  const dire = (cle: string, texte: string, gravite: 'info' | 'alerte' = 'alerte') => {
    if (dejaDit.has(cle)) return;
    dejaDit.add(cle);
    const m = document.createElement('div');
    m.className = `message ${gravite}`;
    m.textContent = texte;
    $('messages').appendChild(m);
    setTimeout(() => m.remove(), 7000);
  };
  const surveiller = () => {
    const j = partie.derniereJournee;
    if (!j) return;
    const reste = 1 - partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE);
    if (j.occupation > 1) dire('plein', 'Tes machines sont pleines : des questions restent sans réponse. Une petite IA prend beaucoup moins de place.');
    if (j.qualite < pack.reglages.satisfactionMinimale) dire('qualite', 'Des clients sont déçus : certaines questions sont trop difficiles pour l’IA choisie, ou restent sans réponse.');
    const budget = totalCout(partie.couts) / pack.reglages.budgetEuro;
    if (budget > 0.5) dire('budget50', 'La moitié du budget est déjà dépensée.');
    if (budget > 0.8) dire('budget80', 'Attention : 80 % du budget est dépensé !');
    if (reste < 0.5) dire('eau50', 'La moitié de la réserve d’eau est déjà utilisée.');
    if (reste < 0.2) dire('eau20', 'Attention : il ne reste que 20 % de la réserve d’eau !');
  };

  // — Le temps : l'horloge avance en continu, la simulation jour par jour —————————————
  let avant = performance.now();
  let derniereTranche = tranche();
  let derniereMinute = -1;
  let derniereMaj = 0;
  const boucle = (maintenant: number) => {
    const dt = Math.min(0.25, (maintenant - avant) / 1000);
    avant = maintenant;
    if (!enPause && fenetreOuverte === null) {
      fraction += (dt * VITESSES[indexVitesse]!) / pack.reglages.secondesReellesParJour;
      if (fraction >= 1) {
        // On garde le temps en trop (vitesse ×8), sans prendre plus d'une journée de retard.
        fraction = Math.min(fraction - 1, 0.99);
        partie = avancer(pack, partie);
        rafraichir();
        surveiller();
        if (partie.fin) { enPause = true; ouvrir('fin'); }
        else if (finDeMois(pack, partie)) { enPause = true; ouvrir('facture'); }
      }
      if (tranche() !== derniereTranche) { derniereTranche = tranche(); afficherRequete(); }
      if (maintenant - derniereMaj > 150) { derniereMaj = maintenant; majJauges(); }
      const minute = Math.floor(fraction * 24 * 4);
      const heure = document.getElementById('heure');
      if (heure && minute !== derniereMinute) {
        derniereMinute = minute;
        const m = Math.floor(fraction * 24 * 60);
        heure.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')} h ${String(Math.floor((m % 60) / 15) * 15).padStart(2, '0')}`;
      }
    }
    requestAnimationFrame(boucle);
  };
  rafraichir();
  ouvrir('accueil');
  requestAnimationFrame(boucle);
}

demarrer().catch((e: unknown) => {
  document.body.insertAdjacentHTML('beforeend', `<p style="padding:16px">Le jeu n’a pas pu démarrer : ${String(e instanceof Error ? e.message : e)}</p>`);
});
