/** Les fenêtres : accueil (choix du pays), facture du monde réel (chaque mois), fin de partie, sources. */
import type { Pack } from '../../../src/jeu/pack.js';
import { equivalence, LITRES_PAR_PISCINE, type Fin, type Impacts, type Partie } from '../../../src/jeu/index.js';
import { date, dollars, entier, esc, lien, nombre } from '../format.js';

export function accueil(pack: Pack, zone: string): string {
  const pays = pack.pays.map((p) =>
    `<button data-action="pays" data-zone="${p.zone}" aria-pressed="${p.zone === zone}" data-info="pays.${p.zone}">
       <span class="n">${esc(p.nom)}</span>
       <span class="c">${nombre(p.mix.parKwh.gwp * 1000)} gCO₂ / kWh</span>
       <span class="c">${nombre(p.mix.eauLParKwh)} L d’eau / kWh</span></button>`).join('');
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

/** Les cases de la facture : un total d'impacts traduit en choses qu'on connaît. */
function cases(pack: Pack, i: Impacts): string {
  const eq = (cle: string) => equivalence(pack, i, cle).valeur;
  const c = (couleur: string, info: string, gros: string, petit: string) =>
    `<div class="case" style="--c: var(${couleur})" data-info="${info}"><span class="gros">${gros}</span><span class="petit">${petit}</span></div>`;
  return `<div class="facture">
    ${c('--eau', 'eq.OLYMPIC_POOL', nombre(i.eauL / LITRES_PAR_PISCINE, 2), `piscine olympique d’eau (${nombre(i.eauL / 1000)} m³)`)}
    ${c('--eau', 'eq.BEER_PINT', nombre(eq('BEER_PINT')), 'pintes d’eau')}
    ${c('--energie', 'eq.EV_ENERGY_EQ', nombre(eq('EV_ENERGY_EQ')), `km en voiture électrique avec la même électricité (${nombre(i.energieKwh / 1000)} MWh)`)}
    ${c('--energie', 'eq.STREAMING_GWP_EQ', nombre(eq('STREAMING_GWP_EQ')), 'heures de streaming vidéo pour le même CO₂')}
    ${c('--co2', 'eq.THERMIC_VEHICLE_GHG_EQ', nombre(eq('THERMIC_VEHICLE_GHG_EQ')), `km en voiture thermique (${nombre(i.gwpKg / 1000)} t CO₂)`)}
    ${c('--metaux', 'eq.IPHONE', nombre(eq('IPHONE')), 'iPhone fabriqués (métaux)')}
  </div>`;
}

export function facture(pack: Pack, p: Partie): string {
  const mois = p.jour / pack.reglages.joursParMois;
  const { impacts, impactsSobres, recettesDollar, servies } = p.mois;
  const economie = impacts.eauL > 0 ? 1 - impactsSobres.eauL / impacts.eauL : 0;
  return `<div class="carte">
    <h2>Facture du monde réel · mois ${mois}</h2>
    <p>Ton datacenter a servi <b>${entier(servies)}</b> requêtes et gagné <b>${dollars(recettesDollar)}</b>. Voici ce que ça a coûté :</p>
    ${cases(pack, impacts)}
    <div class="fantome">
      <span>Et si chaque requête avait été servie par le plus petit modèle qui suffit ?</span>
      <span><b>${nombre(impactsSobres.eauL / 1000)} m³</b> d’eau au lieu de ${nombre(impacts.eauL / 1000)} m³, <b>${nombre(impactsSobres.energieKwh / 1000)} MWh</b> au lieu de ${nombre(impacts.energieKwh / 1000)}, soit ${Math.round(economie * 100)} % d’eau en moins.</span>
    </div>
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
    <p>En ${p.jour} jours, ton datacenter a gagné <b>${dollars(p.recettesDollar)}</b>.</p>
    ${cases(pack, p.total)}
    <div class="fantome"><span>Avec le plus petit modèle suffisant pour chaque requête :</span>
      <span><b>${nombre(p.totalSobre.eauL / 1000)} m³</b> d’eau au lieu de ${nombre(p.total.eauL / 1000)} m³ et <b>${nombre(p.totalSobre.gwpKg / 1000)} t</b> de CO₂ au lieu de ${nombre(p.total.gwpKg / 1000)}.</span></div>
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
