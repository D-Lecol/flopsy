/**
 * Les écrans, comme des documents papier :
 * bon de commande (accueil), mode d'emploi, facture du monde réel (chaque mois) avec son coupon « sobre »,
 * fin de partie (un tampon), annexe des sources, partie du professeur.
 * Les chiffres viennent du moteur du jeu ; chacun porte `data-info` pour ouvrir sa fiche de calcul.
 */
import type { Pack } from '../../../src/jeu/pack.js';
import { equivalence, gpuParCopie, modeleDe, totalCout, type Couts, type Fin, type Impacts, type Partie } from '../../../src/jeu/index.js';
import { date, entier, esc, lien, nombre } from '../format.js';
import { ICONES, type NomIcone } from './icones.js';

const chiffre = (info: string, texte: string) => `<button class="chiffre" data-info="${esc(info)}">${texte}</button>`;
const doc = (classe: string, contenu: string) => `<article class="document ${classe}">${contenu}</article>`;

/** Ce que l'accueil propose en plus : reprendre la partie gardée, installer le jeu sur le téléphone. */
export interface OptionsAccueil {
  reprise?: { lieu: string; mois: number; jour: number; quand: string; prof?: string };
  proposerInstallation?: boolean;
}

/** Sur téléphone, et seulement si le jeu n'est pas déjà installé : une ligne discrète, qui ouvre « installer ». */
const invitationInstallation = () => `<p class="installer-appli">${ICONES.telephone}<span><b>Sur ton téléphone :</b> installe Flopsy, en plein écran et même sans réseau.</span><button class="lien" data-action="installer">Comment faire ?</button></p>`;

export function accueil(pack: Pack, zone: string, options: OptionsAccueil = {}): string {
  const r = options.reprise;
  const reprise = r ? `
    <div class="reprise">
      <b>Ta partie continue</b>
      <small>${esc(r.lieu)} · mois ${r.mois}, jour ${r.jour}${r.prof ? ` · ${esc(r.prof)}` : ''} · ${esc(r.quand)}</small>
      <button class="principal" data-action="reprendre">Reprendre</button>
    </div>` : '';
  const pays = pack.pays.map((p) => `
    <label class="case-pays">
      <input type="radio" name="pays" data-action="pays" data-zone="${esc(p.zone)}" ${p.zone === zone ? 'checked' : ''}>
      <span class="coche" aria-hidden="true"></span>
      <b>${esc(p.nom)}</b>
      ${chiffre(`pays.${p.zone}`, `${ICONES.nuage}${nombre(p.mix.parKwh.gwp * 1000)} g CO₂/kWh`)}
      ${chiffre(`pays.${p.zone}`, `${ICONES.goutte}${nombre(p.mix.eauLParKwh)} L d’eau/kWh`)}
      ${chiffre(`pays.${p.zone}.prix`, `${ICONES.argent}${nombre(p.prixElectriciteEuroParKwh)} €/kWh`)}
    </label>`).join('');
  return doc('bon', `
    <header><span class="numero">Bon de commande n° 001</span><h1>Ouverture d’un datacenter</h1>
      ${pack.nom ? `<p class="prof">Partie préparée par ton professeur : <b>${esc(pack.nom)}</b></p>` : ''}</header>
    ${reprise}
    <p>Des milliers de personnes posent des questions à l’IA. Ton datacenter leur répond. Chaque réponse consomme de l’électricité et de l’eau, use les puces des serveurs et coûte de l’argent.</p>
    <p class="vrai"><b>Ces chiffres sont vrais :</b> le moteur de Flopsy les calcule avec la méthode d’EcoLogits et des données publiques. Touche n’importe quel chiffre pour voir son calcul et sa source.</p>
    <h2>1. Où construis-tu ton datacenter ?</h2>
    <fieldset class="pays"><legend class="cache">Pays</legend>${pays}</fieldset>
    <h2>2. Les conditions du contrat</h2>
    <ul class="conditions">
      <li>Tenir <b>${pack.reglages.moisParPartie} mois</b>.</li>
      <li>Garder au moins <b>${Math.round(pack.reglages.satisfactionMinimale * 100)} %</b> de clients satisfaits.</li>
      <li>Ne pas dépasser <b>${entier(pack.reglages.budgetEuro)} €</b> de budget.</li>
      <li>Ne pas vider la réserve d’eau partagée avec la ville.</li>
    </ul>
    <footer>
      <button class="signer ${r ? 'secondaire' : 'principal'}" data-action="commencer"><span>${r ? 'Signer pour une nouvelle partie' : 'Signer et ouvrir le datacenter'}</span></button>
      <button class="secondaire" data-action="sources">D’où viennent les chiffres ?</button>
      <button class="secondaire" data-action="avance">Partie du professeur</button>
    </footer>
    ${options.proposerInstallation ? invitationInstallation() : ''}`);
}

/**
 * Installer Flopsy sur l'écran d'accueil : ce qu'on y gagne, puis comment faire. Sur Android (Chrome, Edge, Samsung),
 * le jeu ouvre directement la fenêtre d'installation du navigateur ; sur iPhone, Safari ne le permet pas : deux gestes.
 */
export function installer(o: { systeme: 'ios' | 'android' | 'autre'; directe: boolean }): string {
  const touche = (contenu: string) => `<span class="touche">${contenu}</span>`;
  const etapes = o.directe ? '' : o.systeme === 'ios' ? `
    <ol class="etapes-installation">
      <li><span>Dans la barre de Safari, touche ${touche('•••')} puis ${touche(ICONES.partager)} <b>Partager</b>.</span></li>
      <li><span>Fais défiler et choisis ${touche(ICONES.ajouter)} <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</span></li>
      <li><span>Ouvre Flopsy depuis sa nouvelle icône, à côté de tes autres applis.</span></li>
    </ol>` : `
    <ol class="etapes-installation">
      <li><span>Ouvre le menu du navigateur ${touche('⋮')} (en haut ou en bas de l’écran).</span></li>
      <li><span>Choisis <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</span></li>
      <li><span>Ouvre Flopsy depuis sa nouvelle icône.</span></li>
    </ol>`;
  return doc('notice', `
    <header><span class="numero">Sur ton téléphone</span><h1>Installer Flopsy</h1></header>
    <p>Flopsy s’installe comme une appli, depuis ce site : pas besoin de magasin d’applications ni de compte.</p>
    <ul class="avantages">
      <li><span><b>Plein écran :</b> plus de barre du navigateur, la carte prend tout l’écran.</span></li>
      <li><span><b>Sans réseau :</b> après la première ouverture, le jeu marche même en mode avion.</span></li>
      <li><span><b>Ta partie est gardée :</b> tu la retrouves en rouvrant Flopsy.</span></li>
      <li><span><b>Toujours à jour :</b> quand une nouvelle version sort, Flopsy te propose de l’installer.</span></li>
    </ul>
    ${etapes}
    <footer>${o.directe ? '<button class="principal" data-action="installer-maintenant">Installer Flopsy</button><button class="secondaire" data-action="fermer">Plus tard</button>' : '<button class="principal" data-action="fermer">Compris</button>'}</footer>`);
}

export function commentJouer(pack: Pack, proposerInstallation = false): string {
  const carte = (n: number, titre: string, texte: string, dessin: string) =>
    `<li class="carte-aide"><span class="numero-aide">${n}</span><div class="dessin">${dessin}</div><b>${esc(titre)}</b><p>${texte}</p></li>`;
  const questions = `<div class="flux-questions">${ICONES.courrier}${ICONES.bulle}${ICONES.document}${ICONES.code}<span class="fleche">→</span>${ICONES.rack}</div>`;
  const choix = `<div class="mini-choix"><span class="petit actif">petite<small>${ICONES.goutte}1,7</small></span><span class="moyen">moyenne<small>${ICONES.goutte}18</small></span><span class="grand">grande<small>${ICONES.goutte}80</small></span></div>`;
  const ticket = `<div class="mini-ticket"><span>${ICONES.courrier} 14 901 × Mails <i>petite</i></span><span><em>1,3 L</em><em>285 Wh</em><em>0,72 €</em></span></div>`;
  const fiche = `<div class="mini-fiche"><span class="pastille">0,999 L/kWh<small>eau du refroidissement</small></span><span class="doigt" aria-hidden="true">☝</span><small class="source">Source : tableur public EcoLogits</small></div>`;
  return doc('notice aide', `
    <header><span class="numero">Mode d’emploi</span><h1>Comment jouer</h1></header>
    <ol class="cartes-aide">
      ${carte(1, 'Des questions arrivent', 'Des mails, des conversations, des rapports, du code. Elles arrivent par le câble internet.', questions)}
      ${carte(2, 'Tu choisis quelle IA répond', 'En bas. Une <b>grande IA</b> sait tout faire, mais elle use plus d’eau et d’argent. Une <b>petite IA</b> suffit souvent.', choix)}
      ${carte(3, 'La facture s’imprime', 'À droite, chaque jour : l’eau, l’électricité et l’argent que ton datacenter a dépensés.', ticket)}
      ${carte(4, 'Touche un chiffre', 'Tu vois son calcul, d’où vient chaque valeur, et l’endroit de la carte concerné.', fiche)}
    </ol>
    <p class="objectif">${ICONES.sourire}<span>Objectif : tenir <b>${pack.reglages.moisParPartie} mois</b>, avec au moins <b>${Math.round(pack.reglages.satisfactionMinimale * 100)} %</b> de clients contents, sans dépasser <b>${entier(pack.reglages.budgetEuro)} €</b> ni vider la réserve d’eau.</span></p>
    <p class="objectif visite-aide">${ICONES.rack}<span>Curieux ? Touche <b>« Entrer dans le datacenter »</b> sur la carte : tu verras les serveurs, les câbles et le refroidissement, et à quoi sert chaque machine.</span></p>
    <footer><button class="principal" data-action="compris">C’est parti</button><span class="sous">Le temps est en pause : lance-le avec le bouton « Lancer », en haut à droite.</span></footer>
    ${proposerInstallation ? invitationInstallation() : ''}`);
}

/** Les équivalences : ce que le mois (ou la partie) a coûté, en choses qu'on connaît. */
function equivalences(pack: Pack, i: Impacts): string {
  const eq = (cle: string) => equivalence(pack, i, cle).valeur;
  const ligne = (icone: NomIcone, couleur: string, cle: string, valeur: number, texte: string, reel: string) =>
    `<li style="--c: var(${couleur})"><span class="pictogramme">${ICONES[icone]}</span>${chiffre(`eq.${cle}`, `<b>${nombre(valeur)}</b>`)}<span>${esc(texte)}</span><small>${esc(reel)}</small></li>`;
  return `<ul class="equivalences">
    ${ligne('personne', '--eau', 'WATER_PERSON_DAY', eq('WATER_PERSON_DAY'), 'jours d’eau d’un habitant', `${nombre(i.eauL / 1000)} m³ d’eau`)}
    ${ligne('classe', '--eau', 'WATER_PERSON_DAY', eq('WATER_PERSON_DAY') / 30, 'jours d’eau pour toute ta classe (30)', 'à la maison, en France')}
    ${ligne('voitureElectrique', '--energie', 'EV_ENERGY_EQ', eq('EV_ENERGY_EQ'), 'km en voiture électrique', `${nombre(i.energieKwh / 1000)} MWh`)}
    ${ligne('voiture', '--co2', 'THERMIC_VEHICLE_GHG_EQ', eq('THERMIC_VEHICLE_GHG_EQ'), 'km en voiture essence', `${nombre(i.gwpKg / 1000)} t de CO₂`)}
    ${ligne('streaming', '--co2', 'STREAMING_GWP_EQ', eq('STREAMING_GWP_EQ'), 'heures de vidéo en streaming', 'le même CO₂')}
    ${ligne('telephone', '--metaux', 'IPHONE', eq('IPHONE'), 'iPhone fabriqués', `${nombre(i.adpeKgSb * 1000)} g Sb éq. de métaux`)}
  </ul>`;
}

/** Le coupon « sobre » : ce qu'aurait coûté la même période avec, pour chaque question, la plus petite IA qui suffit. */
function coupon(sobre: Impacts, reel: Impacts, coutSobre: Couts, coutReel: Couts, quand: string): string {
  if (reel.eauL <= 0) return '';
  const ecart = 1 - sobre.eauL / reel.eauL;
  if (Math.abs(ecart) < 0.01) return `<div class="coupon bravo"><b>Bravo, impossible de faire plus sobre ${quand}.</b> Chaque question a été servie par la plus petite IA qui suffit. Pour aller plus loin : un autre refroidissement, ou un autre pays.</div>`;
  if (ecart < 0) return `<div class="coupon attention"><b>Moins d’eau ${quand}…</b> mais des questions ont été confiées à une IA trop petite, et des clients ont été déçus.</div>`;
  return `<div class="coupon"><span class="ciseaux" aria-hidden="true">✂</span>
    <span class="remise">−${Math.max(1, Math.round(ecart * 100))} %</span>
    <span>d’eau ${quand} si chaque question avait été servie par <b>la plus petite IA qui suffit</b>.</span>
    <small>${nombre(sobre.eauL / 1000)} m³ au lieu de ${nombre(reel.eauL / 1000)} · ${nombre(sobre.energieKwh / 1000)} MWh au lieu de ${nombre(reel.energieKwh / 1000)} · ${entier(totalCout(coutSobre))} € au lieu de ${entier(totalCout(coutReel))}</small></div>`;
}

function argent(pack: Pack, c: Couts, recettesDollar: number): string {
  const taux = pack.references['prix.dollarsParEuro']!.valeur.bas!;
  const recettes = recettesDollar / taux, cout = totalCout(c);
  const comparaison = recettes < cout ? 'moins que' : recettes > cout ? 'plus que' : 'autant que';
  return `<table class="compte">
      <tr><td>${ICONES.eclair} Électricité</td><td>${chiffre('jauge.argent', `${entier(c.electriciteEuro)} €`)}</td></tr>
      <tr><td>${ICONES.rack} Usure des puces (GPU)</td><td>${chiffre('jauge.argent', `${entier(c.materielEuro)} €`)}</td></tr>
      <tr class="total"><td>${ICONES.argent} Coût du datacenter</td><td>${chiffre('jauge.argent', `${entier(cout)} €`)}</td></tr>
    </table>
    <p class="sous">Les clients ont payé ${entier(recettes)} € : ${comparaison} ce que coûte le datacenter.</p>`;
}

/**
 * « Le savais-tu ? » : une explication différente chaque mois, calculée avec les chiffres de la partie
 * (puces, eau, pays, taille des IA, refroidissement). Elle tourne quand la partie dure plus longtemps.
 */
function lecon(pack: Pack, p: Partie, mois: number): string {
  const m = p.mois, pays = pack.pays.find((x) => x.zone === p.zone)!;
  const froid = pack.refroidissements.find((r) => r.id === p.decisions.refroidissement)!;
  const vie = Math.round(pack.constantes.dureeDeVieS / (365 * 86400));
  const grand = modeleDe(pack, 'grand'), petit = modeleDe(pack, 'petit');
  const gwpExtremes = [...pack.pays].sort((a, b) => a.mix.parKwh.gwp - b.mix.parKwh.gwp);
  const propre = gwpExtremes[0]!, sale = gwpExtremes.at(-1)!;
  // L'eau d'un kWh de calcul : évaporée sur place (WUE) + celle des centrales électriques (PUE × eau du courant).
  const surPlace = froid.wueLParKwh, centrales = froid.pue * pays.mix.eauLParKwh;
  const lecons: [NomIcone, string, string][] = [
    ['rack', 'L’usure des puces, c’est quoi ?', `Chaque question occupe des puces (GPU) pendant quelques secondes, et une puce ne dure que ${vie} ans. Ce mois-ci, c’est comme si tu avais jeté <b>${nombre(m.couts.materielEuro / pack.prixGpuEuro, 2)} puce${m.couts.materielEuro / pack.prixGpuEuro >= 2 ? 's' : ''} neuve${m.couts.materielEuro / pack.prixGpuEuro >= 2 ? 's' : ''}</b>, à ${entier(pack.prixGpuEuro)} € l’une.`],
    ['goutte', 'Où part l’eau ?', `Pour chaque kWh de calcul, <b>${nombre(surPlace)} L</b> s’évaporent dans la tour de refroidissement, et <b>${nombre(centrales)} L</b> sont utilisés par les centrales qui produisent le courant (${esc(pays.nom)}). L’eau n’est pas « détruite », mais elle quitte la rivière et la réserve de la ville.`],
    ['nuage', 'Le pays change tout pour le CO₂', `Un kWh produit en ${esc(propre.nom)} émet <b>${nombre(propre.mix.parKwh.gwp * 1000)} g</b> de CO₂, contre <b>${nombre(sale.mix.parKwh.gwp * 1000)} g</b> en ${esc(sale.nom)} : ${nombre(sale.mix.parKwh.gwp / propre.mix.parKwh.gwp, 2)} fois plus. Les mêmes questions n’ont pas le même impact selon l’endroit où tourne le datacenter.`],
    ['rack', 'Pourquoi une grande IA coûte autant ?', `${esc(grand.libelle)} a <b>${nombre(grand.modele.paramsTotalMd.haut)} milliards</b> de paramètres : il lui faut <b>${gpuParCopie(pack, 'grand')} puces</b> rien que pour tenir en mémoire. ${esc(petit.libelle)} tient sur <b>${gpuParCopie(pack, 'petit')}</b>. Pour un simple mail, la petite IA répond aussi bien.`],
    ['eclair', 'Refroidir, ça consomme aussi', `Avec le refroidissement choisi, pour 100 kWh de calcul, le datacenter en consomme <b>${nombre(froid.pue * 100)}</b> en tout : ${nombre((froid.pue - 1) * 100)} kWh servent à refroidir les machines. Moins d’eau veut souvent dire plus d’électricité.`],
  ];
  const [icone, titre, texte] = lecons[(mois - 1) % lecons.length]!;
  return `<aside class="lecon">${ICONES[icone]}<div><span class="savais">Le savais-tu ?</span><b>${esc(titre)}</b><p>${texte}</p></div></aside>`;
}

export function facture(pack: Pack, p: Partie): string {
  const mois = p.jour / pack.reglages.joursParMois;
  const { impacts, impactsSobres, recettesDollar, couts, coutsSobres, servies } = p.mois;
  return doc('recu', `
    <header><span class="numero">Mois ${mois} sur ${pack.reglages.moisParPartie}</span><h1>Facture du mois</h1></header>
    <p>${ICONES.bulle} <b>${entier(servies)}</b> questions servies ce mois-ci.</p>
    ${argent(pack, couts, recettesDollar)}
    ${lecon(pack, p, mois)}
    <h2>Et pour la planète, ce mois a coûté autant que :</h2>
    ${equivalences(pack, impacts)}
    ${coupon(impactsSobres, impacts, coutsSobres, couts, 'ce mois-ci')}
    <footer><button class="principal" data-action="continuer">Continuer : mois ${mois + 1}</button></footer>`);
}

const FINS: Record<Fin, { tampon: string; titre: string; texte: string }> = {
  budget: { tampon: 'BUDGET DÉPASSÉ', titre: 'Le datacenter a coûté trop cher.', texte: 'L’électricité et surtout l’usure des puces ont dépassé le budget. Les grandes IA occupent beaucoup de puces, même pour des questions faciles.' },
  eau: { tampon: 'EAU COUPÉE', titre: 'La ville coupe l’eau du datacenter.', texte: 'La réserve partagée avec la ville est vide. Dans la réalité aussi, l’eau des datacenters fait débat là où elle manque.' },
  clients: { tampon: 'CLIENTS PARTIS', titre: 'Tes clients sont partis.', texte: 'Trop de questions refusées, trop lentes ou mal servies pendant une semaine.' },
  terminee: { tampon: 'PARTIE TENUE', titre: 'Ton datacenter a tenu.', texte: 'Tes clients sont restés et la réserve d’eau n’est pas vide. Regarde ce que ta partie a coûté, et ce qu’elle aurait pu coûter.' },
};

export function fin(pack: Pack, p: Partie): string {
  const f = FINS[p.fin!];
  return doc(`recu fin-${p.fin}`, `
    <span class="gros-tampon">${esc(f.tampon)}</span>
    <header><span class="numero">Après ${p.jour} jours</span><h1>${esc(f.titre)}</h1></header>
    <p>${esc(f.texte)}</p>
    ${argent(pack, p.couts, p.recettesDollar)}
    <h2>Et pour la planète, ta partie a coûté autant que :</h2>
    ${equivalences(pack, p.total)}
    ${coupon(p.totalSobre, p.total, p.coutsSobres, p.couts, 'sur la partie')}
    <footer><button class="principal" data-action="rejouer">Rejouer</button><button class="secondaire" data-action="sources">D’où viennent les chiffres ?</button></footer>`);
}

export function sources(pack: Pack): string {
  const vues = new Map<string, { nom: string; page: string; licence: string; recupereLe: string | null }>();
  for (const r of Object.values(pack.references)) for (const s of r.sources) vues.set(s.id, s);
  const liste = [...vues.values()].map((s) => `<li>${lien(s.page, s.nom)}<small>${esc(s.licence)}${s.recupereLe ? ` · récupéré le ${date(s.recupereLe)}` : ''}</small></li>`).join('');
  return doc('annexe', `
    <header><span class="numero">Annexe</span><h1>D’où viennent les chiffres ?</h1></header>
    <p>Le coût de chaque question est calculé par le moteur de Flopsy, qui reprend la méthode et les formules d’${lien('https://ecologits.ai/latest/methodology/llm_inference/', 'EcoLogits')} : mémoire du modèle, nombre de puces, durée, énergie, eau, fabrication du matériel. Les données viennent de sources publiques :</p>
    <ul class="sources-liste">${liste}</ul>
    <p class="sous"><b>Choix de jeu (pas des données) :</b> le rythme des questions, la part de chaque usage, l’IA minimum pour bien répondre, l’attente acceptable, le budget et la taille de la réserve d’eau.</p>
    <p class="sous">Modèles 3D : faits pour Flopsy avec Blender. Données récupérées le ${date(pack.genereLe)}.</p>
    <footer><button class="principal" data-action="fermer">Fermer</button></footer>`);
}

export function avance(pack: Pack, erreur = ''): string {
  return doc('notice', `
    <header><span class="numero">Avancé</span><h1>Partie du professeur</h1></header>
    <p>Ton professeur peut préparer une partie (pays, IA, durée, budget, réserve d’eau…) sur la page « Préparer une partie » (adresse <code>/prof</code>), puis te donner son fichier.</p>
    <p class="sous">Partie actuelle : <b>${esc(pack.nom ?? 'partie standard')}</b> · ${pack.pays.length} pays · ${pack.modeles.map((m) => esc(m.libelle)).join(', ')}</p>
    <label class="fichier">Fichier de partie (.json) <input type="file" id="fichier-partie" accept="application/json,.json"></label>
    ${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ''}
    <footer>${pack.nom ? '<button class="secondaire" data-action="partie-standard">Revenir à la partie standard</button>' : ''}<button class="principal" data-action="fermer-avance">Retour</button></footer>`);
}

/**
 * Le graphique en grand : quatre petits graphiques côte à côte (électricité, CO₂, métaux, eau), un point par jour,
 * avec leurs axes et la valeur du dernier jour. Chaque titre ouvre la fiche de calcul correspondante.
 */
export function graphique(pack: Pack, jours: Impacts[]): string {
  const L = 340, H = 150, g = 44, d = 12, h = 14, b = 26;
  const series: { cle: string; icone: NomIcone; titre: string; couleur: string; valeur: (i: Impacts) => number; unite: (v: number) => string }[] = [
    { cle: 'energie', icone: 'eclair', titre: 'Électricité par jour', couleur: '--energie', valeur: (i) => i.energieKwh, unite: (v) => `${nombre(v)} kWh` },
    { cle: 'co2', icone: 'nuage', titre: 'CO₂ par jour', couleur: '--co2', valeur: (i) => i.gwpKg, unite: (v) => `${nombre(v)} kg` },
    { cle: 'metaux', icone: 'metal', titre: 'Métaux par jour', couleur: '--metaux', valeur: (i) => i.adpeKgSb * 1000, unite: (v) => `${nombre(v)} g` },
    { cle: 'eau', icone: 'goutte', titre: 'Eau par jour', couleur: '--eau', valeur: (i) => i.eauL, unite: (v) => `${nombre(v)} L` },
  ];
  const n = Math.max(pack.reglages.joursParMois, jours.length);
  const x = (k: number) => g + ((k + 0.5) / n) * (L - g - d);
  const panneau = (s: (typeof series)[number]) => {
    const valeurs = jours.map(s.valeur), max = Math.max(1e-9, ...valeurs) * 1.12;
    const y = (v: number) => h + (1 - v / max) * (H - h - b);
    let axes = '';
    for (let k = 0; k <= 4; k++) { const v = (max / 4) * k; axes += `<line x1="${g}" x2="${L - d}" y1="${y(v)}" y2="${y(v)}" class="grille"/>${k % 2 === 0 ? `<text x="${g - 5}" y="${y(v) + 3}" class="axe" text-anchor="end">${nombre(v, 2)}</text>` : ''}`; }
    for (let j = 0; j < n; j += 10) axes += `<text x="${x(j)}" y="${H - 8}" class="axe" text-anchor="middle">j${j + 1}</text>`;
    for (let m = pack.reglages.joursParMois; m < n; m += pack.reglages.joursParMois) axes += `<line x1="${x(m - 0.5)}" x2="${x(m - 0.5)}" y1="${h}" y2="${H - b}" class="mois"/>`;
    const pts = valeurs.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const dernier = valeurs.length ? valeurs.at(-1)! : 0;
    return `<figure class="petit-graphique" style="--c: var(${s.couleur})">
      <figcaption><button class="chiffre" data-info="jauge.${s.cle}">${ICONES[s.icone]} ${esc(s.titre)}</button><b>${valeurs.length ? esc(s.unite(dernier)) : '—'}</b></figcaption>
      <svg viewBox="0 0 ${L} ${H}" role="img" aria-label="${esc(s.titre)}, jour après jour">${axes}
        <polyline points="${pts}" class="ligne"/>${valeurs.map((v, k) => `<circle cx="${x(k).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2" class="point"/>`).join('')}</svg></figure>`;
  };
  return doc('annexe graphiques', `
    <header><span class="numero">Jour après jour</span><h1>Ce que consomme ton datacenter</h1></header>
    ${jours.length ? '' : '<p class="sous">Les courbes commencent après le premier jour : lance le temps.</p>'}
    <div class="grille-graphiques">${series.map(panneau).join('')}</div>
    <p class="sous">Un point par jour. Chaque courbe a sa propre échelle. Touche un titre pour voir son calcul.</p>
    <footer><button class="principal" data-action="fermer">Fermer</button></footer>`);
}
