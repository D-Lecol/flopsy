/**
 * Le calcul complet d'une requête, en enchaînant les étapes 1 à 4.
 *
 * Source : ecologits/impacts/llm.py, fonctions compute_llm_impacts_dag et compute_llm_impacts.
 */
import { additionner } from './criteres.js';
import { eauConsommeeL } from './eau.js';
import {
  energieAvecDatacenterKwh,
  energieGpusKwh,
  energieInformatiqueKwh,
  energieParTokenWh,
  energieServeurKwh,
} from './energie.js';
import { appliquer, borne } from './fourchette.js';
import { impactsFabrication, impactsUsage, partDeVieUtilisee } from './impacts.js';
import { latenceGenerationS, secondesParToken } from './latence.js';
import { memoireModeleGo, nombreDeGpu } from './materiel.js';
import type {
  Constantes,
  Datacenter,
  DatacenterPrecis,
  DetailCalcul,
  Fourchette,
  MixElectrique,
  Modele,
  Requete,
} from './types.js';

/** Calcule une requête avec des valeurs précises et renvoie toutes les étapes intermédiaires. */
export function calculerRequete(
  c: Constantes,
  r: Requete,
  dc: DatacenterPrecis,
  mix: MixElectrique,
): DetailCalcul {
  // 1. Matériel
  const memoire = memoireModeleGo(r.paramsTotalMd, c.bitsParParametre, c.surcoutMemoire);
  const nbGpu = nombreDeGpu(memoire, c.memoireGpuGo);

  // 2. Durée
  const sParToken = secondesParToken(r.tokensParSeconde, r.paramsActifsMd, c.tailleBatch, c.regressionLatence);
  const latence = latenceGenerationS(r.tokens, sParToken, r.delaiPremierTokenS, r.latenceMesureeS);

  // 3. Énergie
  const whParToken = energieParTokenWh(r.paramsActifsMd, c.tailleBatch, c.regressionEnergie);
  const gpus = energieGpusKwh(r.tokens, whParToken, nbGpu);
  const serveur = energieServeurKwh(latence, c.puissanceServeurKw, nbGpu, c.gpuParServeur, c.tailleBatch);
  const informatique = energieInformatiqueKwh(serveur, gpus);
  const energie = energieAvecDatacenterKwh(informatique, dc.pue);

  // 4. Impacts
  const usage = impactsUsage(energie, mix);
  const partDeVie = partDeVieUtilisee(latence, c.dureeDeVieS, c.tailleBatch);
  const fabrication = impactsFabrication(partDeVie, nbGpu, c.gpuParServeur, c.fabricationServeur, c.fabricationGpu);

  return {
    memoireModeleGo: memoire,
    nbGpu,
    secondesParToken: sParToken,
    latenceS: latence,
    energieParTokenUnGpuWh: whParToken,
    energieGpusKwh: gpus,
    energieServeurKwh: serveur,
    energieInformatiqueKwh: informatique,
    energieKwh: energie,
    usage,
    partDeVieUtilisee: partDeVie,
    fabrication,
    total: additionner(usage, fabrication),
    eauL: eauConsommeeL(informatique, dc.wueLParKwh, dc.pue, mix.eauLParKwh),
  };
}

/**
 * Calcule une requête pour un modèle, en fourchette, comme EcoLogits :
 * - estimation basse : moins de paramètres, PUE et WUE bas ;
 * - estimation haute : plus de paramètres, PUE et WUE hauts.
 */
export function calculerModele(
  c: Constantes,
  modele: Modele,
  dc: Datacenter,
  mix: MixElectrique,
  tokens: number,
): Fourchette<DetailCalcul> {
  return appliquer(modele.paramsActifsMd, (paramsActifsMd, b) =>
    calculerRequete(
      c,
      {
        paramsActifsMd,
        paramsTotalMd: borne(modele.paramsTotalMd, b),
        tokens,
        tokensParSeconde: modele.tokensParSeconde,
        delaiPremierTokenS: modele.delaiPremierTokenS,
      },
      { pue: borne(dc.pue, b), wueLParKwh: borne(dc.wueLParKwh, b) },
      mix,
    ),
  );
}
