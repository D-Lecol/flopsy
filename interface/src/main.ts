/**
 * Point d'entrée de l'interface : charge le pack de données, relie le moteur du jeu (src/jeu/),
 * la scène 3D (scene/) et les panneaux (ui/). Aucune règle du jeu n'est écrite ici.
 */
import './style.css';
import type { Pack, Palier } from '../../src/jeu/pack.js';
import {
  avancer, coutRequete, decider, finDeMois, LITRES_PAR_PISCINE, modeleDe, nouveauMois, nouvellePartie, type Partie,
} from '../../src/jeu/index.js';
import { nombre } from './format.js';
import { Plateau } from './scene/plateau.js';
import { accueil, facture, fin, sources } from './ui/fenetres.js';
import { brancherInfobulles, contenuSource, contenuTexte, montrer } from './ui/infobulle.js';
import { jauges, pilotage, requete, temps } from './ui/panneaux.js';

const $ = (id: string) => document.getElementById(id)!;

async function demarrer() {
  const pack = (await (await fetch('./pack.json')).json()) as Pack;
  // Sans WebGL (vieille tablette, navigateur bridé), le jeu reste jouable avec ses panneaux.
  let plateau: Plateau | null = null;
  try {
    plateau = new Plateau($('scene'), pack.reglages.emplacementsDeRacks);
  } catch {
    $('scene').innerHTML = '<p class="sans-3d">La vue 3D n’est pas disponible sur cet appareil : le jeu continue avec les panneaux.</p>';
  }

  let zone = pack.pays[0]!.zone;
  let partie: Partie = nouvellePartie(pack, zone);
  let vitesse = 0;
  let accumule = 0;
  let maxEauParJour = 1;
  let usageAffiche = 0;
  type Fenetre = 'accueil' | 'facture' | 'fin' | 'sources' | null;
  let fenetreOuverte: Fenetre = 'accueil';
  let retourSources: Fenetre = null;

  // — Contenu des infobulles —————————————————————————————————————————————————
  const ref = (cle: string) => pack.references[cle];
  const sourceDe = (cle: string, titre?: string) => { const r = ref(cle); return r ? contenuSource(r, titre) : ''; };
  const usageCourant = () => pack.usages[usageAffiche % pack.usages.length]!;
  const infos: Record<string, () => string> = {
    'jauge.argent': () => contenuTexte('Caisse', 'Chaque token généré est vendu au prix public du modèle sur OpenRouter. Les gros modèles rapportent plus par réponse.') + sourceDe(`modele.grand.prix`),
    'jauge.satisfaction': () => contenuTexte('Clients satisfaits', `Part des requêtes bien servies : assez de racks pour répondre, un modèle assez grand, et une réponse à temps. Sous ${Math.round(pack.reglages.satisfactionMinimale * 100)} % pendant 7 jours, les clients partent. Ces seuils sont des choix de jeu.`),
    'jauge.eau': () => contenuTexte('Réserve d’eau', `Le datacenter partage une réserve de ${nombre(pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE / 1000)} m³ avec la ville voisine (taille choisie pour le jeu). L’eau compte le refroidissement sur place et l’eau utilisée pour produire l’électricité.`) + sourceDe(`pays.${partie.zone}.mix.eau`),
    'jauge.energie': () => contenuTexte('Électricité', 'L’électricité des GPU, du reste des serveurs et du refroidissement (PUE). Une éolienne de 2 MW produit environ 4,2 GWh par an.') + sourceDe('eq.YEARLY_WIND_ENERGY_EQ'),
    'jauge.co2': () => contenuTexte('CO₂', 'Les émissions de l’électricité consommée, plus la part de fabrication des serveurs et des GPU utilisés.') + sourceDe(`pays.${partie.zone}.mix.gwp`),
    'jauge.metaux': () => contenuTexte('Métaux', 'L’épuisement des ressources minérales (ADPe, en grammes d’antimoine équivalent) : surtout la fabrication des GPU et des serveurs.') + sourceDe('fabricationGpu.adpe'),
    'detail.eau': () => sourceDe(`pays.${partie.zone}.mix.eau`, 'Eau d’une requête') + sourceDe(`refroidissement.${partie.decisions.refroidissement}.wue`),
    'detail.energie': () => sourceDe(`modele.${partie.decisions.routage[usageCourant().id]}.paramsActifsMd`, 'Énergie d’une requête') + sourceDe('regressionEnergie.alpha'),
    'detail.co2': () => sourceDe(`pays.${partie.zone}.mix.gwp`, 'CO₂ d’une requête') + sourceDe('eq.THERMIC_VEHICLE_GHG_EQ'),
    'scene.racks': () => contenuTexte('Racks de GPU', 'Chaque rack contient des serveurs de 8 GPU H100. Les lumières clignotent quand le modèle travaille ; leur couleur indique le modèle (cyan : petit, violet : moyen, orange : grand).') + sourceDe('fabricationGpu.gwp'),
    'scene.datacenter': () => contenuTexte('Le datacenter', 'Le bâtiment et ses emplacements de racks. Ajoute ou retire des racks dans le panneau de droite.'),
    'scene.reservoir': () => contenuTexte('La réserve d’eau', 'Son niveau baisse avec l’eau consommée par le datacenter : refroidissement sur place et production de l’électricité.') + sourceDe(`pays.${partie.zone}.mix.eau`),
    'scene.tour': () => contenuTexte('La tour de refroidissement', 'La vapeur montre l’eau évaporée chaque jour. Avec le refroidissement à air, elle disparaît presque.') + sourceDe(`refroidissement.${partie.decisions.refroidissement}.wue`),
    'scene.centrale': () => contenuTexte('La centrale du pays', 'La fumée dépend du CO₂ d’un kWh dans le pays choisi et de l’activité du datacenter.') + sourceDe(`pays.${partie.zone}.mix.gwp`),
    'scene.eoliennes': () => contenuTexte('Les éoliennes', 'Le nombre d’éoliennes de 2 MW qu’il faudrait pour produire, sur une année, l’électricité consommée au rythme actuel.') + sourceDe('eq.YEARLY_WIND_ENERGY_EQ'),
    'scene.ville': () => contenuTexte('La ville voisine', 'Elle partage la réserve d’eau. Quand la réserve est presque vide, ses lumières baissent.'),
    'scene.dechets': () => contenuTexte('Le tas de matériel', 'Il grandit avec les métaux consommés pour fabriquer les GPU et les serveurs (en équivalent iPhone).') + sourceDe('eq.IPHONE'),
  };
  const contenu = (cle: string) => {
    if (infos[cle]) return infos[cle]();
    const m = /^modele\.(petit|moyen|grand)$/.exec(cle);
    if (m) return sourceDe(`modele.${m[1]}.paramsTotalMd`, modeleDe(pack, m[1] as Palier).libelle) + sourceDe(`modele.${m[1]}.prix`);
    const p = /^pays\.(\w+)$/.exec(cle);
    if (p) return sourceDe(`pays.${p[1]}.mix.gwp`) + sourceDe(`pays.${p[1]}.mix.eau`);
    const f = /^refroidissement\.(\w+)$/.exec(cle);
    if (f) return sourceDe(`refroidissement.${f[1]}.pue`, 'PUE') + sourceDe(`refroidissement.${f[1]}.wue`, 'Eau sur place (WUE)');
    return ref(cle) ? sourceDe(cle) : undefined;
  };
  brancherInfobulles(contenu);
  $('scene').addEventListener('click', (e) => {
    const cle = plateau?.elementSous(e.clientX, e.clientY);
    const html = cle && contenu(cle);
    if (html) montrer(html, { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY });
  });

  // — Affichage —————————————————————————————————————————————————————————————
  const ouvrir = (quoi: Fenetre) => {
    fenetreOuverte = quoi;
    const f = $('fenetre');
    f.hidden = quoi === null;
    f.innerHTML = quoi === 'accueil' ? accueil(pack, zone) : quoi === 'facture' ? facture(pack, partie) : quoi === 'fin' ? fin(pack, partie) : quoi === 'sources' ? sources(pack) : '';
    (f.querySelector('.principal') as HTMLElement | null)?.focus();
  };

  const rafraichir = () => {
    $('jauges').innerHTML = jauges(pack, partie);
    $('pilotage').innerHTML = pilotage(pack, partie);
    $('temps').innerHTML = temps(pack, partie, vitesse);
    const u = usageCourant();
    $('requete').innerHTML = requete(pack, partie, u.id, coutRequete(pack, partie.zone, partie.decisions, partie.decisions.routage[u.id]!, u));
    const j = partie.derniereJournee;
    const charge = { petit: 0, moyen: 0, grand: 0 } as Record<Palier, number>;
    const totalCharge = j ? Math.max(1, j.servies) : 1;
    if (j) for (const p of ['petit', 'moyen', 'grand'] as Palier[]) charge[p] = j.chargeParPalier[p] / totalCharge;
    if (j) maxEauParJour = Math.max(maxEauParJour, j.impacts.eauL);
    plateau?.afficher({
      racks: partie.decisions.racks,
      charge,
      emplacements: pack.reglages.emplacementsDeRacks,
      eauRestante: Math.max(0, 1 - partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE)),
      intensiteEau: j ? j.impacts.eauL / maxEauParJour : 0.2,
      eoliennes: j ? (j.impacts.energieKwh * 365) / 4_200_000 : 0,
      gwpParKwh: pack.pays.find((p) => p.zone === partie.zone)!.mix.parKwh.gwp,
      activite: j ? Math.min(1, j.servies / Math.max(1, j.demande)) : 0,
      metauxIphone: partie.total.adpeKgSb / 0.002,
      refroidissement: partie.decisions.refroidissement,
      restrictionsEau: partie.total.eauL > 0.85 * pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE,
    });
  };

  // — Actions ———————————————————————————————————————————————————————————————
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (!b) return;
    const a = b.dataset;
    switch (a.action) {
      case 'pays': zone = a.zone!; ouvrir('accueil'); return;
      case 'commencer': partie = nouvellePartie(pack, zone); vitesse = 1; ouvrir(null); break;
      case 'rejouer': ouvrir('accueil'); vitesse = 0; break;
      case 'continuer': partie = nouveauMois(partie); vitesse = 1; ouvrir(null); break;
      case 'sources': retourSources = fenetreOuverte; ouvrir('sources'); return;
      case 'fermer': ouvrir(retourSources); retourSources = null; return;
      case 'vitesse': vitesse = Number(a.vitesse); break;
      case 'rack': {
        const palier = a.palier as Palier;
        partie = decider(pack, partie, { racks: { ...partie.decisions.racks, [palier]: partie.decisions.racks[palier] + Number(a.delta) } });
        break;
      }
      case 'routage': partie = decider(pack, partie, { routage: { ...partie.decisions.routage, [a.usage!]: a.palier as Palier } }); break;
      case 'batch': partie = decider(pack, partie, { batch: Number(a.batch) }); break;
      case 'froid': partie = decider(pack, partie, { refroidissement: a.froid! }); break;
    }
    rafraichir();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' && fenetreOuverte === null && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      vitesse = vitesse === 0 ? 1 : 0;
      rafraichir();
    }
  });

  // — Le temps ——————————————————————————————————————————————————————————————
  let avant = performance.now();
  const boucle = (maintenant: number) => {
    const dt = (maintenant - avant) / 1000;
    avant = maintenant;
    if (vitesse > 0 && fenetreOuverte === null) {
      accumule += dt * vitesse;
      if (accumule >= pack.reglages.secondesReellesParJour) {
        accumule = 0;
        partie = avancer(pack, partie);
        usageAffiche++;
        rafraichir();
        if (partie.fin) { vitesse = 0; ouvrir('fin'); }
        else if (finDeMois(pack, partie)) { vitesse = 0; ouvrir('facture'); }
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
