/** Les fenêtres : accueil (choix du pays), facture du monde réel (chaque mois), fin de partie, sources. */
import type { Pack } from '../../../src/jeu/pack.js';
import { equivalence, LITRES_PAR_PISCINE, totalCout, type Couts, type Fin, type Impacts, type Partie } from '../../../src/jeu/index.js';
import { date, entier, esc, lien, nombre } from '../format.js';
import { ICONES, type NomIcone } from './icones.js';

export function accueil(pack: Pack, zone: string): string {
  const pays = pack.pays.map((p) =>
    `<button data-action="pays" data-zone="${esc(p.zone)}" aria-pressed="${p.zone === zone}">
       <span class="n">${esc(p.nom)}</span>
       <span class="c" style="color: var(--co2)">${ICONES.nuage} ${nombre(p.mix.parKwh.gwp * 1000)} g CO₂ / kWh</span>
       <span class="c" style="color: var(--eau)">${ICONES.goutte} ${nombre(p.mix.eauLParKwh)} L d’eau / kWh</span></button>`).join('');
  return `<div class="carte">
    ${pack.nom ? `<p class="partie-prof">${ICONES.document} Partie préparée : <b>${esc(pack.nom)}</b></p>` : ''}
    <h1>Tu diriges un datacenter.</h1>
    <p>Des milliers de personnes envoient des questions à l’IA. Ton datacenter leur répond. Chaque réponse consomme de l’électricité, de l’eau et des métaux, et use les puces des serveurs. Ces coûts sont réels : ils sont calculés par le moteur de Flopsy, d’après la méthode d’EcoLogits, avec des données publiques.</p>
    <p class="sous">Ton objectif : tenir ${pack.reglages.moisParPartie} mois en gardant tes clients satisfaits, sans dépasser ton budget ni vider la réserve d’eau de la ville.</p>
    <h2>Où construis-tu ton datacenter ?</h2>
    <div class="pays">${pays}</div>
    <div class="actions"><button class="principal" data-action="commencer">Ouvrir le datacenter</button>
      <button class="secondaire" data-action="sources">Sources et méthode</button>
      <button class="secondaire" data-action="avance">Avancé</button></div>
  </div>`;
}

/** Avancé : charger une partie préparée par un professeur (fichier .json produit par la page « Préparer une partie »). */
export function avance(pack: Pack, erreur = ''): string {
  return `<div class="carte">
    <h2>Avancé : charger une partie</h2>
    <p>Un professeur peut préparer une partie (pays, IA, durée, budget, réserve d’eau…) sur la page « Préparer une partie » de l’API de Flopsy (adresse <code>/prof</code>), puis télécharger son fichier.</p>
    <p class="sous">Partie actuelle : <b>${esc(pack.nom ?? 'partie standard')}</b> · ${pack.pays.length} pays · ${pack.modeles.map((m) => esc(m.libelle)).join(', ')}</p>
    <label class="fichier">Fichier de partie (.json) <input type="file" id="fichier-partie" accept="application/json,.json"></label>
    ${erreur ? `<p class="erreur-fichier" role="alert">${esc(erreur)}</p>` : ''}
    <div class="actions">${pack.nom ? '<button class="secondaire" data-action="partie-standard">Revenir à la partie standard</button>' : ''}
      <button class="principal" data-action="fermer-avance">Retour</button></div>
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
      ${etape(2, 'rack', 'Tu choisis quelle IA répond', 'À droite. Une grande IA sait tout faire, mais elle consomme beaucoup d’eau et d’électricité et coûte cher. Une petite IA suffit souvent.')}
      ${etape(3, 'goutte', 'Tu surveilles les jauges', 'En haut : le coût, les clients satisfaits, la réserve d’eau. Touche une jauge ou un élément du décor pour voir le calcul.')}
    </div>
    <p class="objectif">${ICONES.sourire}<span><b>Objectif :</b> tenir ${pack.reglages.moisParPartie} mois avec au moins ${Math.round(pack.reglages.satisfactionMinimale * 100)} % de clients satisfaits, sans dépasser ${pack.reglages.budgetEuro.toLocaleString('fr-FR')} € de budget ni vider la réserve d’eau partagée avec la ville.</span></p>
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
    ${c('--eau', 'eq.WATER_PERSON_DAY', 'personne', nombre(eq('WATER_PERSON_DAY')), 'jours d’eau d’un habitant', `${nombre(i.eauL / 1000)} m³ d’eau`)}
    ${c('--eau', 'eq.WATER_PERSON_DAY', 'classe', nombre(eq('WATER_PERSON_DAY') / 30), 'jours d’eau pour toute ta classe (30)', 'à la maison, en France')}
    ${c('--energie', 'eq.EV_ENERGY_EQ', 'voitureElectrique', nombre(eq('EV_ENERGY_EQ')), 'km en voiture électrique', `${nombre(i.energieKwh / 1000)} MWh`)}
    ${c('--co2', 'eq.THERMIC_VEHICLE_GHG_EQ', 'voiture', nombre(eq('THERMIC_VEHICLE_GHG_EQ')), 'km en voiture essence', `${nombre(i.gwpKg / 1000)} t de CO₂`)}
    ${c('--co2', 'eq.STREAMING_GWP_EQ', 'streaming', nombre(eq('STREAMING_GWP_EQ')), 'heures de vidéo', 'même CO₂ en streaming')}
    ${c('--metaux', 'eq.IPHONE', 'telephone', nombre(eq('IPHONE')), 'iPhone fabriqués', `${nombre(i.adpeKgSb * 1000)} g Sb éq.`)}
  </div>`;
}

/**
 * Le fantôme sobre : la même partie, chaque requête servie par le plus petit modèle suffisant.
 * Trois cas : il y avait des économies à faire, le joueur a déjà fait au plus sobre, ou il a pris des IA trop petites.
 */
export function fantome(sobre: Impacts, reel: Impacts, quand: string, coutSobre?: Couts, coutReel?: Couts): string {
  if (reel.eauL <= 0) return '';
  const ecart = 1 - sobre.eauL / reel.eauL;
  if (Math.abs(ecart) < 0.01) {
    return `<div class="fantome bravo"><span class="gros">${ICONES.sourire}</span>
      <span><b>Bravo, impossible de faire plus sobre ${quand} :</b> chaque question a été servie par la plus petite IA qui suffit.</span>
      <span class="regle">Pour consommer encore moins d’eau, essaie un autre refroidissement ou un autre pays.</span></div>`;
  }
  if (ecart < 0) {
    return `<div class="fantome attention"><span class="gros">${ICONES.sourire}</span>
      <span><b>Tu as consommé moins d’eau ${quand}…</b> mais certaines questions ont été confiées à une IA trop petite, et des clients ont été déçus.</span>
      <span class="regle">Chaque question doit avoir une IA assez grande pour bien répondre.</span></div>`;
  }
  return `<div class="fantome"><span class="gros">−${Math.max(1, Math.round(ecart * 100))} %</span>
    <span>d’eau ${quand} si chaque question avait été servie par <b>la plus petite IA qui suffit</b>.</span>
    <span class="regle">${ICONES.goutte} ${nombre(sobre.eauL / 1000)} m³ au lieu de ${nombre(reel.eauL / 1000)} · ${ICONES.eclair} ${nombre(sobre.energieKwh / 1000)} MWh au lieu de ${nombre(reel.energieKwh / 1000)}${coutSobre && coutReel ? ` · ${ICONES.argent} ${entier(totalCout(coutSobre))} € au lieu de ${entier(totalCout(coutReel))}` : ''}</span></div>`;
}

/** Ce qu'a coûté le datacenter, et ce que les clients ont payé : la phrase suit les chiffres. */
function argent(pack: Pack, c: Couts, recettesDollar: number): string {
  // Le taux est exigé par verifierPack : pas de repli silencieux (des dollars affichés comme des euros).
  const taux = pack.references['prix.dollarsParEuro']!.valeur.bas!;
  const recettes = recettesDollar / taux, cout = totalCout(c);
  const comparaison = recettes < cout ? 'moins que ce que coûte le datacenter' : recettes > cout ? 'plus que ce que coûte le datacenter' : 'autant que ce que coûte le datacenter';
  return `<div class="cout-total" data-info="jauge.argent"><span class="gros">${ICONES.argent} ${entier(cout)} €</span>
    <span>de coût : ${ICONES.eclair} ${entier(c.electriciteEuro)} € d’électricité + ${ICONES.rack} ${entier(c.materielEuro)} € d’usure des puces</span>
    <span class="regle">Les clients ont payé ${entier(recettes)} € : ${comparaison}.</span></div>`;
}

export function facture(pack: Pack, p: Partie): string {
  const mois = p.jour / pack.reglages.joursParMois;
  const { impacts, impactsSobres, recettesDollar, couts, servies } = p.mois;
  return `<div class="carte">
    <h2>Facture du monde réel · mois ${mois}</h2>
    <p>${ICONES.rack} <b>${entier(servies)}</b> questions servies ce mois-ci.</p>
    ${argent(pack, couts, recettesDollar)}
    <p>Et pour la planète, ce mois a coûté autant que :</p>
    ${cases(pack, impacts)}
    ${fantome(impactsSobres, impacts, 'ce mois-ci', p.mois.coutsSobres, couts)}
    <div class="actions"><button class="principal" data-action="continuer">Continuer</button></div>
  </div>`;
}

const FINS: Record<Fin, { titre: string; texte: string }> = {
  budget: { titre: 'Le budget est dépassé.', texte: 'Ton datacenter a coûté plus que son budget : l’électricité et surtout l’usure des puces. Les grandes IA occupent beaucoup de puces, même pour des questions faciles.' },
  eau: { titre: 'La ville coupe l’eau du datacenter.', texte: 'La réserve d’eau partagée avec la ville est vide. Dans la réalité aussi, l’eau qu’utilisent les datacenters fait débat là où elle manque.' },
  clients: { titre: 'Tes clients sont partis.', texte: 'Trop de requêtes refusées, trop lentes ou mal servies pendant une semaine. Il faut assez de racks, et le bon modèle pour chaque usage.' },
  terminee: { titre: 'Ton datacenter a tenu.', texte: 'Tes clients sont restés et la réserve d’eau n’est pas vide. Regarde ce que ta partie a coûté, et ce qu’elle aurait pu coûter.' },
};

export function fin(pack: Pack, p: Partie): string {
  const f = FINS[p.fin!];
  return `<div class="carte">
    <h1>${esc(f.titre)}</h1>
    <p>${esc(f.texte)}</p>
    <p>${ICONES.horloge} ${p.jour} jours.</p>
    ${argent(pack, p.couts, p.recettesDollar)}
    <p>Et pour la planète, ta partie a coûté autant que :</p>
    ${cases(pack, p.total)}
    ${fantome(p.totalSobre, p.total, 'sur la partie', p.coutsSobres, p.couts)}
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
