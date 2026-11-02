/**
 * L'eau consommée par la requête, en litres.
 *
 * Source : ecologits/impacts/llm.py, fonction request_usage_wcf (méthode de Li et al., 2025).
 * Deux parts :
 * - sur place : l'eau évaporée pour refroidir les serveurs (WUE du datacenter) ;
 * - hors site : l'eau consommée par les centrales pour produire l'électricité (WUE du mix),
 *   multipliée par le PUE car le refroidissement consomme aussi de l'électricité.
 */
export const eauSurPlaceL = (energieInformatiqueKwh: number, wueSiteLParKwh: number): number =>
  energieInformatiqueKwh * wueSiteLParKwh;

export const eauProductionElectriciteL = (energieInformatiqueKwh: number, pue: number, wueMixLParKwh: number): number =>
  energieInformatiqueKwh * pue * wueMixLParKwh;

export const eauConsommeeL = (
  energieInformatiqueKwh: number,
  wueSiteLParKwh: number,
  pue: number,
  wueMixLParKwh: number,
): number =>
  eauSurPlaceL(energieInformatiqueKwh, wueSiteLParKwh) +
  eauProductionElectriciteL(energieInformatiqueKwh, pue, wueMixLParKwh);
