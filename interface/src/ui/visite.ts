/**
 * Le panneau posé sur la carte, et les fiches de ce qu'on touche. Rien n'est écrit sur le décor lui-même.
 * - dehors : suivre un réseau (électricité, eau, données) jusqu'aux maisons, et entrer dans le datacenter ;
 * - dans la salle des serveurs : suivre un flux à la fois, voir quelle IA occupe les puces, et ressortir ;
 * - une fiche par machine : à quoi elle sert, en deux ou trois phrases, et un lien vers le vrai calcul du jeu.
 *
 * Aucun chiffre n'est écrit ici : ceux qui apparaissent viennent du pack, avec leur source (pastilles).
 */
import { gpuDuDatacenter, type Journee, type Partie } from '../../../src/jeu/index.js';
import { PALIERS, type Pack, type Palier } from '../../../src/jeu/pack.js';
import { esc } from '../format.js';
import { NOM_IA, type Valeur } from './calculs.js';
import { ICONES, type NomIcone } from './icones.js';
import { pastille } from './infobulle.js';

export type Flux = 'elec' | 'eau' | 'air' | 'fibre';
interface Lien { cle: string; texte: string }
const VOIR = {
  eau: { cle: 'jauge.eau', texte: 'Combien d’eau pour une question ?' },
  energie: { cle: 'jauge.energie', texte: 'Combien d’électricité pour une question ?' },
  metaux: { cle: 'jauge.metaux', texte: 'Combien de métaux pour une question ?' },
  clients: { cle: 'jauge.satisfaction', texte: 'Mes clients sont-ils contents ?' },
} satisfies Record<string, Lien>;

/** `court` : le trajet en une phrase, pour la bulle du téléphone ; `texte` : l'explication complète. */
interface Suivre { nom: string; icone: NomIcone; court: string; texte: string; voir: (p: Partie) => Lien }
const FLUX: Record<Flux, Suivre> = {
  elec: { nom: 'Électricité', icone: 'eclair', court: 'De la centrale aux puces, en passant par les onduleurs.', texte: 'Elle vient de la centrale, passe par les onduleurs, puis descend dans chaque baie. Les puces la transforment en calcul… et surtout en chaleur.', voir: () => VOIR.energie },
  eau: { nom: 'Eau', icone: 'goutte', court: 'Froide (bleu) vers les puces, chaude (rouge) vers les tours.', texte: 'Froide (bleu), elle prend la chaleur des puces. Chaude (rouge), elle part la perdre dehors, dans les tours, où une partie s’évapore.', voir: () => VOIR.eau },
  air: { nom: 'Air', icone: 'vent', court: 'Froid (bleu) devant les baies, chaud (orange) derrière.', texte: 'Froid (bleu), il sort du plancher devant les baies. Chaud (orange), il ressort derrière et remonte vers les climatiseurs.', voir: (p) => ({ cle: `refroidissement.${p.decisions.refroidissement}`, texte: 'Que coûte mon refroidissement ?' }) },
  fibre: { nom: 'Données', icone: 'bulle', court: 'Les questions entrent, les réponses repartent.', texte: 'Les questions arrivent par la fibre optique, vont vers des puces libres, et les réponses repartent par le même chemin.', voir: () => VOIR.clients },
};
/** Dehors : les mêmes réseaux, vus de la ville. */
const VILLE: Record<Exclude<Flux, 'air'>, Omit<Suivre, 'nom' | 'icone'>> = {
  elec: { court: 'De la centrale aux maisons et au datacenter.', texte: 'La même centrale alimente les maisons, par des câbles sous les rues, et le datacenter, par la ligne à haute tension.', voir: () => VOIR.energie },
  eau: { court: 'Du lac aux maisons et au datacenter.', texte: 'Le lac remplit le château d’eau, qui la distribue aux maisons. Le datacenter puise dans le même lac, pour se refroidir : s’il baisse, il baisse pour tout le monde.', voir: () => VOIR.eau },
  fibre: { court: 'Des maisons aux serveurs, et retour.', texte: 'Une question part d’une maison, suit la fibre optique sous la rue jusqu’aux serveurs, et la réponse revient par le même chemin. La fibre continue vers les autres villes.', voir: () => VOIR.clients },
};

/** Ce qu'on peut toucher, dans l'ordre où le clavier le parcourt. La souris qui passe dessus fait apparaître son nom. */
const LIEUX: Record<'dehors' | 'dedans', readonly [string, string][]> = {
  dehors: [['visite.batiment', 'Le datacenter'], ['scene.centrale', 'Centrale électrique'], ['scene.reservoir', 'Réserve d’eau de la ville'], ['scene.tour', 'Refroidissement par l’eau'], ['scene.fibre', 'Fibre optique'], ['scene.dechets', 'Matériel usagé'], ['scene.clients', 'La ville, tes clients']],
  dedans: [['visite.clims', 'Climatiseurs'], ['visite.reseau', 'Réseau'], ['visite.eau', 'Échangeur d’eau'], ['visite.onduleurs', 'Onduleurs'], ['visite.batteries', 'Batteries'], ['visite.stockage', 'Stockage'], ['visite.controle', 'Poste de contrôle'],
    ['visite.usage', 'Puces usées'], ['visite.cables', 'Chemins de câbles'], ['visite.plancher', 'Faux plancher'], ['visite.feu', 'Protection contre le feu'], ['visite.puces.libres', 'Puces libres']],
};
/** Le nom de ce que la souris survole, pour le panneau. */
export function nomDuLieu(cle: string): string {
  const ia = PALIERS.find((x) => cle === `visite.puces.${x}`);
  return ia ? `Des puces au travail : la ${NOM_IA[ia]} IA` : [...LIEUX.dehors, ...LIEUX.dedans].find(([c]) => c === cle)?.[1] ?? '';
}

interface Panneau { suivi: Flux | null; vue: 'dehors' | 'dedans'; puces: Record<Palier, number>; deplie: boolean }
/**
 * Le panneau de la carte. `suivi` : ce qui est mis en avant, ou `null` pour tout voir. Sur téléphone, les mêmes boutons
 * deviennent une colonne de petites icônes au bord de l'écran, et l'explication une bulle d'une phrase qu'on déplie
 * (`deplie`) si on veut lire la suite (style.css).
 */
export function panneau(p: Partie, { suivi, vue, puces, deplie }: Panneau): string {
  const dehors = vue === 'dehors', cles = (Object.keys(FLUX) as Flux[]).filter((k) => !dehors || k !== 'air');
  const f = suivi && (dehors && suivi !== 'air' ? VILLE[suivi] : FLUX[suivi]), voir = f && f.voir(p);
  const flux = `<div class="flux" role="group" aria-label="${dehors ? 'Suivre un réseau dans la ville' : 'Suivre un flux'}">${cles.map((k) => `<button class="${k}" data-action="suivre" data-flux="${k}" aria-pressed="${k === suivi}" aria-label="${FLUX[k].nom}">${ICONES[FLUX[k].icone]}<span>${FLUX[k].nom}</span></button>`).join('')}</div>`;
  const bouton = dehors ? `<button class="passer entrer" data-action="entrer" aria-label="Entrer dans le datacenter">${ICONES.entree}<span>Entrer<i> dans le datacenter</i></span></button>` : `<button class="passer sortir" data-action="sortir" aria-label="Sortir du datacenter">${ICONES.sortie}<span>Sortir</span></button>`;
  const legende = dehors ? '' : `<div class="legende-ia" role="group" aria-label="Quelle IA occupe les puces">${PALIERS.map((k) => `<button class="${k}" data-info="visite.puces.${k}"><i></i>${NOM_IA[k]} IA <b>${puces[k]}</b></button>`).join('')}<span>puces</span></div>`;
  const aide = dehors ? 'Choisis un réseau pour le suivre jusqu’aux maisons, ou touche un bâtiment.' : 'Choisis ce que tu veux suivre, ou touche une machine pour savoir à quoi elle sert.';
  const explication = f ? `<div class="explication${deplie ? ' deplie' : ''}">
      <p class="court"><b>${FLUX[suivi!].nom}</b> ${esc(f.court)} <button class="lien" data-action="lire" aria-expanded="${deplie}">Lire la suite</button></p>
      <p class="long"><b>${FLUX[suivi!].nom}</b> ${esc(f.texte)} <button class="lien" data-info="${esc(voir!.cle)}">${esc(voir!.texte)}</button></p>
      <button class="fermer-bulle" data-action="suivre" data-flux="${suivi}" aria-label="Ne plus suivre : ${FLUX[suivi!].nom}">×</button></div>` : `<p class="aide"><span id="survol">${esc(aide)}</span></p>`;
  return `<div class="visite-tete"><b>${dehors ? 'Suivre un réseau' : 'Dans le datacenter'}</b>${bouton}</div>${flux}${legende}
    ${explication}
    <div class="lieux" role="group" aria-label="${dehors ? 'Sur la carte' : 'Dans la salle'}">${LIEUX[vue].map(([cle, nom]) => `<button data-info="${esc(cle)}">${esc(nom)}</button>`).join('')}</div>`;
}

interface Fiche { titre: string; icone: NomIcone; texte: string[]; valeurs?: Valeur[]; voir?: Lien; entrer?: boolean }

const FICHES: Record<string, (pack: Pack, p: Partie) => Fiche> = {
  batiment: () => ({ titre: 'Le datacenter', icone: 'rack', texte: [
    'Derrière ces murs sans presque aucune fenêtre, des serveurs répondent aux questions de la ville, le jour comme la nuit.',
    'Dehors, on ne voit que ce qui les fait vivre : l’électricité qui arrive, les moteurs de secours, l’eau et les ventilateurs qui les refroidissent.',
  ], entrer: true }),
  clims: (pack, p) => {
    const choix = pack.refroidissements.find((f) => f.id === p.decisions.refroidissement)!;
    return { titre: 'Les climatiseurs', icone: 'vent', texte: [
      'Ils aspirent l’air chauffé par les puces, le refroidissent contre des tuyaux d’eau froide, puis le soufflent sous le plancher.',
      `Ton réglage actuel : ${choix.nom.toLowerCase()}. ${choix.description}`,
    ], voir: { cle: `refroidissement.${choix.id}`, texte: 'Voir les chiffres et leur source' } };
  },
  reseau: () => ({ titre: 'Le réseau', icone: 'bulle', texte: [
    'Les questions arrivent ici par la fibre optique : des fils de verre, fins comme des cheveux, où passe de la lumière.',
    'Ces armoires envoient chaque question vers des puces libres, puis renvoient la réponse. Si toutes les puces sont prises, la question reste sans réponse.',
  ], voir: VOIR.clients }),
  eau: () => ({ titre: 'L’échangeur d’eau', icone: 'goutte', texte: [
    'Deux circuits d’eau se frôlent sans se mélanger. L’eau de la salle, chauffée par les puces, donne sa chaleur à l’eau qui part vers les tours.',
    'L’eau de la salle tourne en boucle et ne se perd pas. C’est dehors, dans les tours, qu’une partie s’évapore : il faut alors en reprendre dans la réserve de la ville.',
  ], voir: VOIR.eau }),
  onduleurs: () => ({ titre: 'Les onduleurs', icone: 'eclair', texte: [
    'Toute l’électricité de la salle passe par ces armoires. Elles rendent le courant bien régulier : les puces ne supportent pas les à-coups.',
    'Si le courant est coupé, elles basculent sur les batteries sans que les serveurs s’en aperçoivent.',
  ], voir: VOIR.energie }),
  batteries: () => ({ titre: 'Les batteries', icone: 'eclair', texte: [
    'En cas de coupure de courant, elles prennent le relais tout de suite, le temps que les groupes électrogènes (les gros moteurs verts, dehors) démarrent.',
    'Elles contiennent des métaux, comme les puces : il faut les fabriquer, puis les recycler.',
  ], voir: VOIR.metaux }),
  stockage: (_, p) => ({ titre: 'Le stockage', icone: 'document', texte: [
    'Des centaines de disques gardent les données et les modèles d’IA : ce sont de très gros fichiers, remplis de nombres.',
    'Pour répondre, un modèle doit être copié en entier dans la mémoire des puces. Plus il est gros, plus il lui faut de puces.',
  ], voir: { cle: `modele.${PALIERS_DU_PLUS_GROS.find((x) => Object.values(p.decisions.routage).includes(x)) ?? 'grand'}`, texte: 'Combien de puces pour un modèle ?' } }),
  controle: () => ({ titre: 'Le poste de contrôle', icone: 'personne', texte: [
    'D’ici, on surveille la température, l’eau, l’électricité et les pannes, le jour comme la nuit.',
    'Un datacenter est rempli de machines, mais presque vide de gens : quelques techniciens suffisent pour une salle entière.',
  ] }),
  usage: (pack) => ({ titre: 'Les puces usées', icone: 'metal', texte: [
    'Une puce s’use et finit remplacée par un modèle plus récent. On répare ce qu’on peut ; le reste part dans le bac de tri, puis à la déchetterie.',
    'Chaque question use un tout petit peu les puces : le jeu compte cette part de fabrication dans les métaux et dans le CO₂.',
  ], valeurs: [
    { valeur: pack.constantes.dureeDeVieS / (365 * 86400), unite: 'ans', nom: 'durée de vie d’un serveur', cible: 'dechets', ref: 'dureeDeVieS' },
    { valeur: pack.prixGpuEuro, unite: '€', nom: 'prix d’une puce', ref: 'prix.gpuDollar' },
  ], voir: VOIR.metaux }),
  feu: () => ({ titre: 'Contre le feu', icone: 'nuage', texte: [
    'On n’arrose pas des serveurs avec de l’eau. En cas d’incendie, ces bouteilles libèrent un gaz qui étouffe les flammes sans abîmer les machines.',
  ] }),
  cables: () => ({ titre: 'Les chemins de câbles', icone: 'code', texte: [
    'Au-dessus des baies passent l’électricité (orange) et les données (violet). Les tuyaux d’eau froide (bleu) et chaude (rouge) suivent la même route.',
    'Tout est rangé en hauteur : on peut ainsi changer un serveur sans couper les autres.',
  ] }),
  plancher: () => ({ titre: 'Le faux plancher', icone: 'vent', texte: [
    'Le sol est surélevé. Dessous, l’air froid circule comme dans un grand tuyau et ressort par les dalles percées, juste devant les baies.',
    'L’air chaud, plus léger, monte de l’autre côté. On ne mélange pas les deux : c’est autant d’électricité économisée.',
  ] }),
};
const PALIERS_DU_PLUS_GROS: Palier[] = ['grand', 'moyen', 'petit'];

/** La fiche d'une clé `visite.*`, ou `undefined` si elle n'existe pas. */
export function ficheVisite(pack: Pack, p: Partie, j: Journee, cle: string): string | undefined {
  const m = /^visite\.puces\.(petit|moyen|grand|libres)$/.exec(cle)?.[1] as Palier | 'libres' | undefined;
  const f = m ? fichePuces(pack, j, m) : FICHES[cle.replace(/^visite\./, '')]?.(pack, p);
  if (!f) return undefined;
  return `<div class="visite"><div class="t">${ICONES[f.icone]} ${esc(f.titre)}</div>${f.texte.map((t) => `<p>${esc(t)}</p>`).join('')}
    ${f.valeurs ? `<div class="calc-ligne">${f.valeurs.map(pastille).join('')}</div><div class="source-choisie"><span class="meta">Touche une valeur pour lire sa source.</span></div>` : ''}
    ${f.entrer ? '<button class="vers-calcul" data-action="entrer">Entrer dans le datacenter</button>' : ''}
    ${f.voir ? `<button class="vers-calcul" data-info="${esc(f.voir.cle)}">${esc(f.voir.texte)}</button>` : ''}</div>`;
}

function fichePuces(pack: Pack, j: Journee, palier: Palier | 'libres'): Fiche {
  const valeurs: Valeur[] = [
    { valeur: pack.reglages.serveursParRack, unite: '', nom: 'serveurs par baie', ref: 'jeu.serveursParRack' },
    { valeur: pack.constantes.gpuParServeur, unite: '', nom: 'puces par serveur', ref: 'gpuParServeur' },
  ];
  const total = gpuDuDatacenter(pack), occupees = Object.values(j.gpuParPalier).reduce((a, b) => a + b, 0);
  if (palier === 'libres') return { titre: 'Des puces libres', icone: 'rack', valeurs, texte: [
    `Ces puces attendent. En ce moment, ${occupees} puces sur ${total} travaillent.`,
    'Quand les questions seront plus nombreuses, les IA s’installeront ici. Les baies de calcul se remplissent de gauche à droite.',
  ], voir: VOIR.clients };
  const n = j.gpuParPalier[palier];
  return { titre: `La ${NOM_IA[palier]} IA au travail`, icone: 'rack', valeurs, texte: [
    `Chaque carré allumé est une puce (GPU) qui calcule. En ce moment, la ${NOM_IA[palier]} IA en occupe ${n} sur ${total}.`,
    'Une puce ne suffit pas : le modèle doit tenir en entier dans la mémoire. Les puces d’un même serveur se partagent alors le travail.',
  ], voir: { cle: `modele.${palier}`, texte: 'Pourquoi autant de puces ?' } };
}
