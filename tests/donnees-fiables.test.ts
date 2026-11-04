/**
 * Données fiables : un chiffre qu'on ne connaît pas ne doit pas devenir un chiffre faux.
 * (Modèles à experts mal comptés, prix absents, cellules vides des sources, contrôles du pipeline.)
 */
import { describe, expect, it } from 'vitest';
import { compterActifs, extraireModeles, parametresActifsMd } from '../src/donnees/extraire/modeles.js';
import { extrairePrixEia, extraireTauxDollarEuro } from '../src/donnees/extraire/prix.js';
import type { DonneesPropres, LigneModele } from '../src/donnees/lignes.js';
import { controler } from '../src/donnees/transformer.js';

describe('modèles à experts : on ne devine pas « dense » par défaut', () => {
  it('Step-3.5-Flash : champs moe_num_experts / moe_top_k et liste explicite des couches à experts', () => {
    const config = {
      num_hidden_layers: 45, hidden_size: 4096, intermediate_size: 11264, moe_intermediate_size: 1280,
      moe_num_experts: 288, moe_top_k: 8, num_nextn_predict_layers: 3,
      moe_layers_enum: Array.from({ length: 42 }, (_, i) => i + 3).join(','),
    };
    // 199,38 − 42 couches × 280 experts inutilisés × 3 × 4096 × 1280 ≈ 14,4 milliards.
    expect(parametresActifsMd(199.384, config, 'stepfun-ai/Step-3.5-Flash')).toBeCloseTo(14.4, 1);
  });

  it('une config qui parle d’experts sans dire combien : pas « dense »', () => {
    expect(parametresActifsMd(199, { num_hidden_layers: 45, moe_intermediate_size: 1280 }, 'x/y')).toBeUndefined();
  });

  it('config.json inaccessible (dépôt protégé) : le nom « 17B-128E » ou « A42B » donne les paramètres actifs', () => {
    expect(compterActifs(401.6, null, 'meta-llama/Llama-4-Maverick-17B-128E-Instruct')).toEqual({ actifs: 17, calcul: { methode: 'nom' } });
    expect(compterActifs(822, null, 'meta-models/Muse-Spark-Open-816B-A42B')?.actifs).toBe(42);
  });

  it('config.json inaccessible et nom sans experts : dense, mais signalé comme supposé', () => {
    expect(compterActifs(27, null, 'google/gemma-3-27b-it')).toBeNull();
    const openRouter = JSON.stringify({
      data: [{ id: 'google/gemma-3-27b-it', name: 'G', hugging_face_id: 'google/gemma-3-27b-it', architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: { completion: '0.0000002' } }],
    });
    const hf = JSON.stringify({ 'google/gemma-3-27b-it': { parametres: 27e9, config: null, text_config: null } });
    const [m] = extraireModeles(openRouter, hf, 'Provider,Model\n', '{}').modeles;
    expect(m).toMatchObject({ architecture: 'dense', detail: { taille: { source: 'huggingface', configLue: false } } });
  });
});

describe('prix : absent ou impossible = inconnu, jamais 0', () => {
  const catalogue = (completion: string | undefined) => JSON.stringify({
    data: [{ id: 'a/m', name: 'M', hugging_face_id: 'a/M', architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: completion === undefined ? undefined : { completion } }],
  });
  const hf = JSON.stringify({ 'a/M': { parametres: 8e9, config: { num_hidden_layers: 32 }, text_config: null } });
  const prix = (completion: string | undefined) => extraireModeles(catalogue(completion), hf, 'Provider,Model\n', '{}').modeles[0]!.prix_sortie_dollar_par_token;

  it('prix publié → nombre ; prix « -1 » (tarif variable), « 0 », vide ou absent → null', () => {
    expect(prix('0.0000003')).toBeCloseTo(3e-7);
    for (const p of ['-1', '0', '', undefined]) expect(prix(p)).toBeNull();
  });

  it('BCE : taux vide ou nul refusé', () => {
    expect(() => extraireTauxDollarEuro('TIME_PERIOD,OBS_VALUE\n2026-11-02,\n', 'bce')).toThrow(/taux/);
    expect(() => extraireTauxDollarEuro('TIME_PERIOD,OBS_VALUE\n2026-11-02,0\n', 'bce')).toThrow(/taux/);
    expect(extraireTauxDollarEuro('TIME_PERIOD,OBS_VALUE\n2026-11-02,1.16\n', 'bce').valeur).toBe(1.16);
  });

  it('EIA : cellule du prix industriel vide refusée', () => {
    const page = (cellule: string) => `<table><thead><tr><th>State</th><th>Residential</th><th>Commercial</th><th>Industrial</th><th>Transportation</th><th>All Sectors</th>
      <th>August 2026</th></tr></thead><tbody><tr><td>U.S. Total</td><td>17.6</td><td>17.0</td><td>13.4</td><td>12.9</td><td>${cellule}</td></tr></tbody></table>`;
    expect(extrairePrixEia(page('8.9'), 1.16, 'eia').prix_eur_par_kwh).toBeCloseTo(0.089 / 1.16);
    expect(() => extrairePrixEia(page(''), 1.16, 'eia')).toThrow(/EIA/);
  });
});

describe('contrôles du pipeline', () => {
  const modele = (m: Partial<LigneModele> = {}): LigneModele => ({
    fournisseur: 'f', nom: 'm', alias_de: null, architecture: 'dense', params_actifs_bas: 8, params_actifs_haut: 8, params_total_bas: 8, params_total_haut: 8,
    tokens_par_seconde: null, delai_premier_token_s: null, architecture_publiee: true, multimodal: false, liens: [], prix_sortie_dollar_par_token: 1e-7,
    source_id: 'openrouter_modeles', sources: [], detail: { taille: { source: 'huggingface', depot: 'f/M-8B', parametres: 8e9, experts: null, configLue: true }, vitesse: null }, ...m,
  });
  const donnees = (d: Partial<DonneesPropres> = {}): DonneesPropres => ({
    sources: [], constantes: [], electricite_owid: [],
    fournisseurs: [{ id: 'f', pays: 'WOR', pue_bas: 1.1, pue_haut: 1.2, wue_bas: 0.1, wue_haut: 0.2, pays_source: null, pue_source: null, wue_source: null, configuration_de: null, source_id: 't' }],
    modeles: [modele()],
    mix_electriques: [{ zone: 'WOR', gwp_kg_par_kwh: 0.4, adpe_kgsb_par_kwh: 7e-8, pe_mj_par_kwh: 9, eau_l_par_kwh: 2 } as DonneesPropres['mix_electriques'][number]],
    prix_electricite: [{ zone: 'WOR', prix_eur_par_kwh: 0.1, periode: '2026', source_id: 'e' }],
    scenarios: [{ id: 's', libelle: 'S', tokens: 300, source_id: 't' }],
    equivalences: [{ cle: 'e', valeur: 2 } as DonneesPropres['equivalences'][number]],
    ...d,
  });

  it('des données cohérentes passent', () => {
    expect(() => controler(donnees())).not.toThrow();
  });

  it.each([
    ['modèle « dense » dont le dépôt annonce des experts', { modeles: [modele({ detail: { taille: { source: 'huggingface', depot: 'm/Llama-4-Maverick-17B-128E', parametres: 4e11, experts: null, configLue: false }, vitesse: null } })] }, /experts/],
    ['prix de vente nul', { modeles: [modele({ prix_sortie_dollar_par_token: 0 })] }, /prix de vente/],
    ['vitesse nulle', { modeles: [modele({ tokens_par_seconde: 0 })] }, /vitesse/],
    ['prix de l’électricité nul', { prix_electricite: [{ zone: 'WOR', prix_eur_par_kwh: 0, periode: '2026', source_id: 'e' }] }, /prix de l’électricité/],
    ['PUE sous 1', { fournisseurs: [{ ...donnees().fournisseurs[0]!, pue_bas: 0.9 }] }, /PUE/],
    ['WUE bas > haut', { fournisseurs: [{ ...donnees().fournisseurs[0]!, wue_bas: 0.5 }] }, /WUE/],
    ['usage sans tokens', { scenarios: [{ id: 's', libelle: 'S', tokens: 0, source_id: 't' }] }, /tokens/],
    ['équivalence à 0 (division par zéro)', { equivalences: [{ cle: 'e', valeur: 0 } as DonneesPropres['equivalences'][number]] }, /équivalence/],
  ])('refuse : %s', (_, casse, message) => {
    expect(() => controler(donnees(casse as Partial<DonneesPropres>))).toThrow(message);
  });
});
