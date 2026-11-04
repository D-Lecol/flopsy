/** Les fenêtres : accueil (choix du pays), facture du monde réel (chaque mois), fin de partie, sources. */
import type { Pack } from '../../../src/jeu/pack.js';
import { equivalence, LITRES_PAR_PISCINE, type Fin, type Impacts, type Partie } from '../../../src/jeu/index.js';
import { date, dollars, entier, esc, lien, nombre } from '../format.js';
import { ICONES, type NomIcone } from './icones.js';

export function accueil(pack: Pack, zone: string): string {
  const pays = pack.pays.map((p) =>
    `<button data-action="pays" data-zone="${p.zone}" aria-pressed="${p.zone === zone}">
       <span class="n">${esc(p.nom)}</span>
       <span class="c" style="color: var(--co2)">${ICONES.nuage} ${nombre(p.mix.parKwh.gwp * 1000)} g CO₂ / kWh</span>
       <span class="c" style="color: var(--eau)">${ICONES.goutte} ${nombre(p.mix.eauLParKwh)} L d’eau / kWh</span></button>`).join('');
  return `<div class="carte">
    <h1>Tu diriges un datacenter.</h1>
    <p>Des milliers de personnes envoient des questions à l’IA. Ton datacenter leur répond, et chaque réponse vendue rapporte de l’argent. Mais chaque réponse consomme aussi de l’électricité, de l’eau et des métaux. Ces coûts sont réels : ils sont calculés avec la méthode d’EcoLogits et des données publiques.</p>
    <p class="sous">Ton objectif : tenir ${pack.reglages.moisParPartie} mois en gardant tes clients satisfaits, sans vider la réserve d’eau de la ville.</p>
    <h2>Où construis-tu ton datacenter ?</h2>
    <div class="pays">${pays}</div>
    <div class="actions"><button class="principal" data-action="commencer">Ouvrir le datacenter</button>
      <button class="secondaire" data-action="sources">Sources et méthode</button></div>
  </div>`;
}

/** Comment jouer : trois étapes et l'objectif, montrés au début de chaque partie. */
export function commentJouer(pack: Pack): string {
  const etape = (n: number, icone: NomIcone, titre: string, texte: string) =>
    `<div class="etape"><span class="numero">${n}</span>${ICONES[icone]}<b>${esc(titre)}</b><span>${esc(texte)}</span></div>`;
  return `<div class="carte">
    <h2>Comment jouer</h2>
    <div class="etapes">
      ${etape(1, 'bulle', 'Des questions arrivent', 'Des gens écrivent des mails, discutent, demandent des rapports ou du code. Les questions arrivent par le câble internet.')}
      ${etape(2, 'rack', 'Tu choisis quelle IA répond', 'À droite. Une grande IA sait tout faire et rapporte plus, mais elle consomme beaucoup d’eau et d’électricité. Une petite IA suffit souvent.')}
      ${etape(3, 'goutte', 'Tu surveilles les jauges', 'En haut : l’argent, les clients satisfaits, la réserve d’eau. Touche une jauge ou un élément du décor pour voir le calcul.')}
    </div>
    <p class="objectif">${ICONES.sourire}<span><b>Objectif :</b> tenir ${pack.reglages.moisParPartie} mois avec au moins ${Math.round(pack.reglages.satisfactionMinimale * 100)} % de clients satisfaits, sans vider la réserve d’eau partagée avec la ville.</span></p>
    <p class="sous">Le jeu est en pause. Lance le temps avec ▶ quand tu es prêt.</p>
    <div class="actions"><button class="principal" data-action="compris">C’est parti</button></div>
  </div>`;
}

/** Les cases de la facture : une grande icône, un grand chiffre, trois mots. Le détail est au survol. */
function cases(pack: Pack, i: Impacts): string {
  const eq = (cle: string) => equivalence(pack, i, cle).valeur;
  const c = (couleur: string, info: string, icone: NomIcone, gros: string, petit: string, reel: string) =>
    `<div class="case" style="--c: var(${couleur})" data-info="${info}">${ICONES[icone]}<span class="gros">${gros}</span><span class="petit">${petit}</span><span class="reel">${reel}</span></div>`;
  return `<div class="facture">
    ${c('--eau', 'eq.OLYMPIC_POOL', 'piscine', nombre(i.eauL / LITRES_PAR_PISCINE, 2), 'piscine olympique', `${nombre(i.eauL / 1000)} m³ d’eau`)}
    ${c('--eau', 'eq.BEER_PINT', 'pinte', nombre(eq('BEER_PINT')), 'pintes d’eau', `${nombre(i.eauL)} L`)}
    ${c('--energie', 'eq.EV_ENERGY_EQ', 'voitureElectrique', nombre(eq('EV_ENERGY_EQ')), 'km en voiture électrique', `${nombre(i.energieKwh / 1000)} MWh`)}
    ${c('--co2', 'eq.THERMIC_VEHICLE_GHG_EQ', 'voiture', nombre(eq('THERMIC_VEHICLE_GHG_EQ')), 'km en voiture essence', `${nombre(i.gwpKg / 1000)} t de CO₂`)}
    ${c('--co2', 'eq.STREAMING_GWP_EQ', 'streaming', nombre(eq('STREAMING_GWP_EQ')), 'heures de vidéo', 'même CO₂ en streaming')}
    ${c('--metaux', 'eq.IPHONE', 'telephone', nombre(eq('IPHONE')), 'iPhone fabriqués', `${nombre(i.adpeKgSb * 1000)} g Sb éq.`)}
  </div>`;
}

/** Le fantôme sobre : la même partie, chaque requête servie par le plus petit modèle suffisant. */
function fantome(sobre: Impacts, reel: Impacts, quand: string): string {
  const baisse = reel.eauL > 0 ? Math.round((1 - sobre.eauL / reel.eauL) * 100) : 0;
  return `<div class="fantome"><span class="gros">−${baisse} %</span>
    <span>d’eau ${quand} si chaque requête avait été servie par <b>le plus petit modèle qui suffit</b>.</span>
    <span class="regle">${ICONES.goutte} ${nombre(sobre.eauL / 1000)} m³ au lieu de ${nombre(reel.eauL / 1000)} · ${ICONES.eclair} ${nombre(sobre.energieKwh / 1000)} MWh au lieu de ${nombre(reel.energieKwh / 1000)}</span></div>`;
}

export function facture(pack: Pack, p: Partie): string {
  const mois = p.jour / pack.reglages.joursParMois;
  const { impacts, impactsSobres, recettesDollar, servies } = p.mois;
  return `<div class="carte">
    <h2>Facture du monde réel · mois ${mois}</h2>
    <p>${ICONES.rack} <b>${entier(servies)}</b> requêtes servies · ${ICONES.argent} <b>${dollars(recettesDollar)}</b> gagnés. Ce mois a coûté autant que :</p>
    ${cases(pack, impacts)}
    ${fantome(impactsSobres, impacts, 'en moins ce mois-ci')}
    <div class="actions"><button class="principal" data-action="continuer">Continuer</button></div>
  </div>`;
}

const FINS: Record<Fin, { titre: string; texte: string }> = {
  eau: { titre: 'La ville coupe l’eau du datacenter.', texte: 'La réserve d’eau partagée avec la ville est vide. Dans la réalité aussi, l’eau qu’utilisent les datacenters fait débat là où elle manque.' },
  clients: { titre: 'Tes clients sont partis.', texte: 'Trop de requêtes refusées, trop lentes ou mal servies pendant une semaine. Il faut assez de racks, et le bon modèle pour chaque usage.' },
  terminee: { titre: 'Ton datacenter a tenu.', texte: 'Tes clients sont restés et la réserve d’eau n’est pas vide. Regarde ce que ta partie a coûté, et ce qu’elle aurait pu coûter.' },
};

export function fin(pack: Pack, p: Partie): string {
  const f = FINS[p.fin!];
  return `<div class="carte">
    <h1>${esc(f.titre)}</h1>
    <p>${esc(f.texte)}</p>
    <p>${ICONES.horloge} ${p.jour} jours · ${ICONES.argent} <b>${dollars(p.recettesDollar)}</b> gagnés. Ta partie a coûté autant que :</p>
    ${cases(pack, p.total)}
    ${fantome(p.totalSobre, p.total, 'en moins sur la partie')}
    <div class="actions"><button class="principal" data-action="rejouer">Rejouer</button><button class="secondaire" data-action="sources">Sources et méthode</button></div>
  </div>`;
}

export function sources(pack: Pack): string {
  const vues = new Map<string, { nom: string; page: string; licence: string; recupereLe: string | null }>();
  for (const r of Object.values(pack.references)) for (const s of r.sources) vues.set(s.id, s);
  const liste = [...vues.values()].map((s) => `<li>${lien(s.page, s.nom)} <span class="regle">— ${esc(s.licence)}${s.recupereLe ? `, récupéré le ${date(s.recupereLe)}` : ''}</span></li>`).join('');
  return `<div class="carte">
    <h2>Sources et méthode</h2>
    <p>Le coût de chaque requête est calculé par le moteur de calcul de Flopsy, qui reprend la méthodologie et les formules d’${lien('https://ecologits.ai/latest/methodology/llm_inference/', 'EcoLogits')} (licence MPL-2.0) : mémoire du modèle, nombre de GPU, durée, énergie, eau, fabrication du matériel. Les données viennent de sources publiques :</p>
    <ul class="sources-liste">${liste}</ul>
    <p class="regle">Choix de jeu (pas des données) : le rythme des requêtes, la part de chaque usage, le modèle minimum pour bien répondre, l’attente acceptable et la taille de la réserve d’eau. Ce sont des estimations : un vrai datacenter dépend de son matériel, de son site et de son trafic.</p>
    <p class="regle">Données récupérées le ${date(pack.genereLe)}.</p>
    <div class="actions"><button class="principal" data-action="fermer">Fermer</button></div>
  </div>`;
}
