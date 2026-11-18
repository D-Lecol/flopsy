/**
 * Le tableau de bord, en bas de l'écran : ce que tu surveilles (cadrans), l'électricité jour après jour,
 * quelle IA répond, le refroidissement, les puces (GPU) et leur usure, le temps (calendrier à effeuiller + horloge).
 * Tout vient de la partie (moteur du jeu) ; chaque chiffre porte `data-info` (sa fiche de calcul), chaque choix `data-action`.
 */
import { PALIERS, type Pack, type Palier } from '../../../src/jeu/pack.js';
import { coutEuro, coutRequete, equivalence, gpuDuDatacenter, LITRES_PAR_PISCINE, totalCout, type Impacts, type Journee, type Partie } from '../../../src/jeu/index.js';
import { compact, ECHELLES, entier, esc, nombre } from '../format.js';
import { ICONES, type NomIcone } from './icones.js';
import { NOM_IA } from './calculs.js';

const $ = (id: string) => document.getElementById(id)!;
export const COURT: Record<string, string> = {
  'write-an-email': 'Mails', 'small-conversation-with-a-chatbot': 'Conversations', 'write-a-5-page-report': 'Rapports', 'assist-application-development': 'Code',
};
export const ICONE_USAGE: Record<string, NomIcone> = {
  'write-an-email': 'courrier', 'small-conversation-with-a-chatbot': 'bulle', 'write-a-5-page-report': 'document', 'assist-application-development': 'code',
};
const VENT = `<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/></svg>`;
const titre = (icone: string, texte: string) => `<h3 class="titre-bloc">${icone}<span>${esc(texte)}</span></h3>`;

// — Compteurs à rouleaux (comme un compteur d'eau) ———————————————————————————————————————————

interface Jauge { maj: (f: number, valeur: string, detail: string) => void }

/**
 * Un compteur à rouleaux : chaque chiffre est une roue qui tourne quand la valeur change (en temps réel).
 * Dessous : une barre avec ses bornes et sa zone rouge, puis une ligne qui dit ce que la valeur veut dire.
 */
function jauge(conteneur: HTMLElement, o: { info: string; titre: string; icone: NomIcone; couleur: string; unite: string; zone: [number, number]; gauche: string; droite: string; repere?: number }): Jauge {
  const el = document.createElement('button');
  el.className = 'jauge';
  el.dataset.info = o.info;
  el.style.setProperty('--c', `var(${o.couleur})`);
  el.style.setProperty('--zone-debut', `${o.zone[0] * 100}%`);
  el.style.setProperty('--zone-fin', `${o.zone[1] * 100}%`);
  el.innerHTML = `<span class="legende-jauge">${ICONES[o.icone]}${esc(o.titre)}</span>
    <span class="afficheur"><span class="roues" aria-hidden="true"></span><span class="unite">${esc(o.unite)}</span></span>
    <span class="barre"><i class="zone"></i><i class="rempli"></i>${o.repere === undefined ? '' : `<i class="repere" style="left:${o.repere * 100}%"></i>`}</span>
    <span class="bornes"><span>${esc(o.gauche)}</span><span>${esc(o.droite)}</span></span>
    <small class="detail"></small>`;
  conteneur.append(el);
  const roues = el.querySelector<HTMLElement>('.roues')!, rempli = el.querySelector<HTMLElement>('.rempli')!, detail = el.querySelector('.detail')!;
  let affiche = '';
  const bande = `<span class="bande">${'0123456789'.split('').map((c) => `<span>${c}</span>`).join('')}</span>`;
  return { maj: (f, valeur, texte) => {
    const g = Math.max(0, Math.min(1, f));
    rempli.style.width = `${g * 100}%`;
    el.classList.toggle('alerte', g >= o.zone[0] && g <= o.zone[1]);
    if (valeur !== affiche) {
      // Même nombre de caractères : on fait tourner les roues. Sinon (10 → 100) on reconstruit l'afficheur.
      if (valeur.length !== affiche.length) {
        roues.innerHTML = [...valeur].map((c) => (/\d/.test(c) ? `<span class="roue">${bande}</span>` : `<span class="sep">${c === ' ' || c === ' ' ? '' : esc(c)}</span>`)).join('');
      }
      const liste = roues.children;
      [...valeur].forEach((c, i) => { if (/\d/.test(c)) (liste[i] as HTMLElement).style.setProperty('--n', c); });
      affiche = valeur;
      el.setAttribute('aria-label', `${o.titre} : ${valeur} ${o.unite}`);
    }
    if (detail.textContent !== texte) detail.textContent = texte;
  } };
}

let jauges: { eau: Jauge; budget: Jauge; clients: Jauge } | null = null;
const COMPTEURS = [['energie', 'eclair', 'Électricité'], ['co2', 'nuage', 'CO₂'], ['metaux', 'metal', 'Métaux']] as const;

/** Les compteurs, en temps réel (appelé plusieurs fois par seconde). */
export function majCadrans(pack: Pack, p: Partie) {
  if (!jauges) {
    const c = $('cadrans');
    c.innerHTML = titre(ICONES.horloge, 'Ce que tu surveilles');
    const ligne = document.createElement('div');
    ligne.className = 'ligne-jauges';
    c.append(ligne);
    const budget = entier(pack.reglages.budgetEuro), mini = pack.reglages.satisfactionMinimale;
    jauges = {
      eau: jauge(ligne, { info: 'jauge.eau', titre: 'Réserve d’eau', icone: 'goutte', couleur: '--eau', unite: '% restant', zone: [0, 0.15], gauche: 'vide', droite: 'pleine' }),
      budget: jauge(ligne, { info: 'jauge.argent', titre: 'Budget dépensé', icone: 'argent', couleur: '--metaux', unite: '€', zone: [0.85, 1], gauche: '0 €', droite: `${budget} €` }),
      clients: jauge(ligne, { info: 'jauge.satisfaction', titre: 'Clients contents', icone: 'sourire', couleur: '--argent', unite: '%', zone: [0, mini], gauche: '0 %', droite: '100 %', repere: mini }),
    };
    $('compteurs').innerHTML = COMPTEURS.map(([k, icone, nom]) =>
      `<button class="compteur" data-info="jauge.${k}" style="--c: var(--${k})"><i class="pastille-courbe"></i>${ICONES[icone]}<span class="nom">${nom}</span><output></output><small class="eq"></small></button>`).join('');
  }
  const reserve = pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE;
  const reste = Math.max(0, 1 - p.total.eauL / reserve);
  const eq = (cle: string) => equivalence(pack, p.total, cle).valeur;
  jauges.eau.maj(reste, String(Math.round(reste * 100)), `${nombre(eq('BEER_PINT'))} pintes d’eau utilisées`);
  jauges.budget.maj(totalCout(p.couts) / pack.reglages.budgetEuro, entier(totalCout(p.couts)), `zone rouge à partir de ${entier(pack.reglages.budgetEuro * 0.85)} €`);
  jauges.clients.maj(p.satisfaction, String(Math.round(p.satisfaction * 100)), `il en faut au moins ${Math.round(pack.reglages.satisfactionMinimale * 100)} %`);
  const valeurs: Record<string, [number, typeof ECHELLES.energieKwh, string]> = {
    energie: [p.total.energieKwh, ECHELLES.energieKwh, `≈ ${nombre(eq('EV_ENERGY_EQ'))} km en voiture électrique`],
    co2: [p.total.gwpKg, ECHELLES.co2Kg, `≈ ${nombre(eq('THERMIC_VEHICLE_GHG_EQ'))} km en voiture essence`],
    metaux: [p.total.adpeKgSb, ECHELLES.metauxKg, `≈ ${nombre(eq('IPHONE'))} iPhone fabriqués`],
  };
  for (const [k, [v, echelle, texte]] of Object.entries(valeurs)) {
    const b = document.querySelector<HTMLElement>(`.compteur[data-info="jauge.${k}"]`)!;
    const c = compact(v, echelle);
    const o = b.querySelector('output')!, e = b.querySelector('.eq')!;
    if (o.textContent !== `${c.nombre} ${c.unite}`) o.textContent = `${c.nombre} ${c.unite}`;
    if (e.textContent !== texte) e.textContent = texte;
  }
}

// — Petit graphique : électricité, CO₂ et métaux, jour après jour ————————————————————————————————

/** Les trois courbes, chacune dans sa bande et à sa propre échelle. Le graphique en grand donne les valeurs. */
export function majEnregistreur(jours: Impacts[]) {
  const svg = $('trace');
  const n = Math.max(30, jours.length);
  let grille = '';
  for (let i = 1; i < 4; i++) grille += `<line x1="0" x2="200" y1="${(i * 52) / 4}" y2="${(i * 52) / 4}" class="g"/>`;
  for (let i = 1; i < 10; i++) grille += `<line y1="0" y2="52" x1="${i * 20}" x2="${i * 20}" class="g"/>`;
  // Une bande par courbe : le CO₂ et les métaux suivent l'électricité, superposées on n'en verrait qu'une.
  const bande = 52 / 3;
  const courbe = (valeur: (i: Impacts) => number, classe: string, rang: number) => {
    const max = Math.max(1e-12, ...jours.map(valeur)) * 1.1, haut = rang * bande + 2, h = bande - 4;
    const pts = jours.map((j, i) => `${(((i + 0.5) / n) * 200).toFixed(1)},${(haut + h - (valeur(j) / max) * h).toFixed(1)}`);
    const separation = rang < 2 ? `<line x1="0" x2="200" y1="${(rang + 1) * bande}" y2="${(rang + 1) * bande}" class="separation"/>` : '';
    return `${separation}<polyline points="${pts.join(' ')}" class="courbe ${classe}"/>`;
  };
  svg.innerHTML = grille + (jours.length ? courbe((j) => j.energieKwh, 'energie', 0) + courbe((j) => j.gwpKg, 'co2', 1) + courbe((j) => j.adpeKgSb, 'metaux', 2) : '');
  $('trace-echelle').textContent = jours.length ? `${jours.length} jour${jours.length > 1 ? 's' : ''} · touche pour agrandir` : 'les courbes commencent au premier jour';
}

// — Quelle IA répond ? ————————————————————————————————————————————————————————————————————

export function aiguillage(pack: Pack, p: Partie): string {
  const lignes = pack.usages.map((u) => {
    const choix = PALIERS.map((palier) => {
      const trop = PALIERS.indexOf(palier) < PALIERS.indexOf(u.palierMinimum);
      const c = coutRequete(pack, p.zone, p.decisions, palier, u);
      const cout = coutEuro(pack, p.zone, c);
      return `<button class="choix ${palier} ${trop ? 'trop' : ''}" data-action="routage" data-usage="${esc(u.id)}" data-palier="${palier}" aria-pressed="${p.decisions.routage[u.id] === palier}"
          aria-label="${esc(u.libelle)} : ${NOM_IA[palier]} IA${trop ? ', trop petite' : ''}">
        <span class="eau">${ICONES.goutte}${nombre(c.eauL / 0.00005, 2)}</span>
        <span class="prix">${ICONES.argent}${nombre((cout.electriciteEuro + cout.materielEuro) * 1000, 2)} €</span>
        ${trop ? '<span class="mention">trop petite</span>' : ''}</button>`;
    }).join('');
    return `<div class="rangee"><button class="usage" title="${esc(u.libelle)}" data-info="usage.${esc(u.id)}.${p.decisions.routage[u.id]}">
        ${ICONES[ICONE_USAGE[u.id] ?? 'bulle']}<b>${esc(COURT[u.id] ?? u.libelle)}</b><small>${Math.round(u.part * 100)} %</small></button>${choix}</div>`;
  }).join('');
  return `${titre(ICONES.rack, 'Quelle IA répond ?')}
    <div class="entetes"><span></span>${PALIERS.map((pa) => `<button class="nom-ia ${pa}" data-info="modele.${pa}">${NOM_IA[pa]} IA</button>`).join('')}</div>${lignes}
    <p class="note">${ICONES.goutte} gouttes d’eau pour une question · ${ICONES.argent} prix de 1 000 questions</p>`;
}

// — Refroidir ———————————————————————————————————————————————————————————————————————————

export function reglages(pack: Pack, p: Partie): string {
  const noms: [string, string][] = [['Eau', ICONES.goutte], ['Mixte', ICONES.goutte], ['Air', VENT]];
  const froids = pack.refroidissements.map((f, i) => {
    const [nom, icone] = noms[i] ?? [f.nom, ''];
    return `<button class="froid" data-action="froid" data-froid="${esc(f.id)}" aria-pressed="${p.decisions.refroidissement === f.id}">
       <b><span class="icones">${icone}</span>${esc(nom)}</b><small>${nombre(f.wueLParKwh, 2)} L · +${Math.round((f.pue - 1) * 100)} %</small></button>`;
  }).join('');
  return `${titre(VENT, 'Refroidir')}
    <div class="froids" role="group" aria-label="Refroidissement">${froids}</div>
    <p class="aide-froid">L d’eau évaporée par kWh · % d’électricité en plus <button class="lien-info" data-info="refroidissement.${esc(p.decisions.refroidissement)}">(source)</button></p>`;
}

/**
 * Les puces (GPU) : chaque carré est une puce du datacenter, colorée si une IA l'occupe.
 * L'usure se lit en « puces neuves » : ce que le mois a usé, divisé par le prix d'une puce.
 */
export function puces(pack: Pack, p: Partie, j: Journee): string {
  const total = gpuDuDatacenter(pack);
  const carres: string[] = [];
  for (const palier of PALIERS) for (let i = 0; i < j.gpuParPalier[palier] && carres.length < total; i++) carres.push(`<i class="${palier}"></i>`);
  const occupees = carres.length;
  while (carres.length < total) carres.push('<i></i>');
  const usure = p.mois.couts.materielEuro, neuves = usure / pack.prixGpuEuro;
  const vie = Math.round(pack.constantes.dureeDeVieS / (365 * 86400));
  return `${titre(ICONES.rack, 'Les puces (GPU)')}
    <button class="grille-puces" data-info="modele.grand" aria-label="${total} puces, dont ${occupees} occupées">${carres.join('')}</button>
    <p class="puce-ligne"><b>${occupees}</b>/${total} au travail · <b>${entier(pack.prixGpuEuro)} €</b> l’une · ${vie} ans de vie</p>
    <button class="usure" data-info="jauge.argent">
      <span class="jauge-usure" aria-hidden="true"><i style="width:${Math.min(100, neuves * 100).toFixed(0)}%"></i></span>
      <span>Usure du mois : <b>${entier(usure)} €</b> = <b>${nombre(neuves, 2)}</b> puce${neuves >= 2 ? 's' : ''} neuve${neuves >= 2 ? 's' : ''}</span></button>
    <details class="paquets"><summary>Questions traitées par paquet</summary><div class="rang-paquets">${pack.reglages.batchs.map((b) => `<button class="petit-bouton" data-action="batch" data-batch="${b}" aria-pressed="${p.decisions.batch === b}">${b}</button>`).join('')}</div></details>`;
}

// — Le temps : un calendrier à effeuiller et une horloge ——————————————————————————————————————

export const VITESSES = [0.5, 1, 2, 4, 8];

export function temps(pack: Pack, p: Partie, indexVitesse: number, enPause: boolean): string {
  const mois = Math.min(Math.floor(p.jour / pack.reglages.joursParMois) + 1, pack.reglages.moisParPartie);
  const jour = (p.jour % pack.reglages.joursParMois) + 1;
  let graduations = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    graduations += `<line x1="${(20 + Math.sin(a) * 14.5).toFixed(2)}" y1="${(20 - Math.cos(a) * 14.5).toFixed(2)}" x2="${(20 + Math.sin(a) * 17).toFixed(2)}" y2="${(20 - Math.cos(a) * 17).toFixed(2)}" stroke="#2a2723" stroke-width="${i % 3 ? 0.7 : 1.4}"/>`;
  }
  return `${titre(ICONES.horloge, 'Le temps')}
    <div class="calendrier-horloge">
      <div class="calendrier" aria-label="Mois ${mois}, jour ${jour} sur ${pack.reglages.joursParMois}">
        <span class="mois">Mois ${mois} / ${pack.reglages.moisParPartie}</span><span class="jour">${jour}</span><span class="sur">sur ${pack.reglages.joursParMois} jours</span>
      </div>
      <svg class="horloge" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19.5" class="lunette"/><circle cx="20" cy="20" r="18" class="face"/>${graduations}
        <line id="aiguille-h" x1="20" y1="20" x2="20" y2="11" stroke="#2a2723" stroke-width="2" stroke-linecap="round"/>
        <line id="aiguille-m" x1="20" y1="20" x2="20" y2="6" stroke="#c8372d" stroke-width="1.2" stroke-linecap="round"/><circle cx="20" cy="20" r="1.6" fill="#2a2723"/></svg>
    </div>
    <div class="commande-temps">
      <button class="lecture ${enPause ? 'en-pause' : ''}" data-action="lecture" aria-label="${enPause ? 'Lancer le temps' : 'Mettre en pause'}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${enPause ? '<path d="M8 5l11 7-11 7z"/>' : '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>'}</svg><span>${enPause ? 'Lancer' : 'Pause'}</span></button>
      <div class="vitesses" role="group" aria-label="Vitesse">${VITESSES.map((v, i) => `<button data-action="vitesse" data-index="${i}" aria-pressed="${i === indexVitesse}">×${v === 0.5 ? '½' : v}</button>`).join('')}</div>
    </div>`;
}

/** Fait tourner les aiguilles de l'horloge (fraction du jour, de 0 à 1). */
export function majHorloge(fraction: number) {
  const h = document.getElementById('aiguille-h'), m = document.getElementById('aiguille-m');
  if (!h || !m) return;
  const heures = fraction * 24;
  h.setAttribute('transform', `rotate(${(heures % 12) * 30} 20 20)`);
  m.setAttribute('transform', `rotate(${(heures % 1) * 360} 20 20)`);
}

/** Arrache la page du calendrier : l'ancienne page s'envole, la nouvelle est dessous. */
export function effeuiller(ancienJour: number) {
  const cal = document.querySelector('.calendrier');
  if (!cal || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const page = document.createElement('span');
  page.className = 'page-arrachee';
  page.textContent = String(ancienJour);
  cal.append(page);
  setTimeout(() => page.remove(), 900);
}
