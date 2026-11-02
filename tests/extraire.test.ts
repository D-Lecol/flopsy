import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { constantesBoavizta } from '../src/donnees/extraire/constantes.js';
import { decouperLigne, lireCsv, lireLignesCsv } from '../src/donnees/extraire/csv.js';
import { equivalencesImpactCo2, lireQuantite } from '../src/donnees/extraire/equivalences.js';
import { completerFournisseurs, extraireFournisseurs, lireFourchette } from '../src/donnees/extraire/fournisseurs.js';
import { galParMwhEnLParKwh, lireHypotheses } from '../src/donnees/extraire/hypotheses.js';
import { extraireMix } from '../src/donnees/extraire/mix.js';
import { extraireModeles, lireTailleTableur, parametresActifsMd, variantes, vitesse } from '../src/donnees/extraire/modeles.js';

const hypotheses = lireHypotheses(readFileSync(new URL('../data/hypotheses.json', import.meta.url), 'utf-8'));

describe('CSV', () => {
  it('guillemets et retours à la ligne dans un champ', () => {
    expect(decouperLigne('a,"b, c","d ""e"""')).toEqual(['a', 'b, c', 'd "e"']);
    expect(lireCsv('x,y\n1,2\n')).toEqual([{ x: '1', y: '2' }]);
    expect(lireLignesCsv('a,"ligne 1\nligne 2"\r\nb,c\n')).toEqual([['a', 'ligne 1\nligne 2'], ['b', 'c']]);
  });
});

describe('tableur EcoLogits', () => {
  it('fourchettes de PUE/WUE, y compris tirées de la source quand la valeur est vide', () => {
    expect(lireFourchette('1.09 - 1.14', '', 'x')).toEqual([1.09, 1.14]);
    expect(lireFourchette('1.20', '', 'x')).toEqual([1.2, 1.2]);
    expect(lireFourchette('', '- 0.13 for AWS in 2024\n- 0.999 for Google in 2024', 'x')).toEqual([0.13, 0.999]);
    expect(() => lireFourchette('', 'rien', 'x')).toThrow(/illisible/);
  });

  it('fournisseurs (deux lignes d’en-tête) et auteurs sans configuration propre', () => {
    const csv = `AI Provider,Cloud Provider,,Location,,PUE,,WUE (L/kWh),
,Value,Source,Value,Source,Value,Source,Value,Source
Mistral AI,Microsoft,s,SWE,s,1.16,s,0.09,s
Hugging Face,"AWS, Google",s,USA,s,,"- 1.09 for Google
- 1.14 for AWS",0.5,s
Azure OpenAI,Microsoft,s,USA,s,1.20,s,0.569,s
`;
    const fournisseurs = extraireFournisseurs(csv, 't');
    expect(fournisseurs).toMatchObject([
      { id: 'mistralai', pays: 'SWE', pue_bas: 1.16, pue_haut: 1.16, wue_bas: 0.09, wue_haut: 0.09, pue_source: 's', configuration_de: null, source_id: 't' },
      { id: 'huggingface', pays: 'USA', pue_bas: 1.09, pue_haut: 1.14, wue_bas: 0.5, wue_haut: 0.5, pue_source: '- 1.09 for Google\n- 1.14 for AWS' },
    ]);
    expect(completerFournisseurs(fournisseurs, ['qwen', 'mistralai']).at(-1)).toMatchObject({ id: 'qwen', pays: 'USA', pue_haut: 1.14, configuration_de: 'huggingface' });
  });

  it('tailles estimées et noms comparables', () => {
    expect(lireTailleTableur('20B-70B')).toEqual([20, 70]);
    expect(lireTailleTableur('540-1800B')).toEqual([540, 1800]);
    expect(lireTailleTableur('1760B')).toEqual([1760, 1760]);
    expect(variantes('Gemini-3.1-Pro-Preview')).toEqual(['gemini-3-1-pro-preview', 'gemini-3-1-pro']);
  });
});

describe('paramètres actifs des modèles à experts (config.json)', () => {
  it('Qwen3-235B-A22B : on retrouve 22 milliards', () => {
    const config = { num_hidden_layers: 94, hidden_size: 4096, moe_intermediate_size: 1536, num_experts: 128, num_experts_per_tok: 8 };
    expect(parametresActifsMd(235.09, config, 'x')).toBeCloseTo(22.2, 1);
  });

  it('DeepSeek-V3 : couches denses au début et couche MTP retirées', () => {
    const config = {
      num_hidden_layers: 61, hidden_size: 7168, moe_intermediate_size: 2048, n_routed_experts: 256,
      num_experts_per_tok: 8, first_k_dense_replace: 3, num_nextn_predict_layers: 1,
    };
    expect(parametresActifsMd(685.4, config, 'x')).toBeCloseTo(41, 0);
  });

  it('dense, nom « A3B » en secours, et calcul impossible', () => {
    expect(parametresActifsMd(70, { num_hidden_layers: 80 }, 'llama')).toBeNull();
    expect(parametresActifsMd(30, { num_experts: 128 }, 'Qwen3-30B-A3B')).toBe(3);
    expect(parametresActifsMd(10, { num_experts: 128, num_experts_per_tok: 2, num_hidden_layers: 90, hidden_size: 8192, intermediate_size: 8192 }, 'x')).toBeUndefined();
  });
});

describe('modèles', () => {
  const openRouter = JSON.stringify({
    data: [
      { id: 'meta-llama/llama-x', name: 'L', hugging_face_id: 'meta-llama/Llama-X', architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'openai/gpt-4o-2024-11-20', name: 'G', hugging_face_id: null, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
      { id: 'openai/gpt-4o:extended', name: 'variante', hugging_face_id: null, architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'x/inconnu', name: 'I', hugging_face_id: null, architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'x/image', name: 'Img', hugging_face_id: null, architecture: { input_modalities: ['text'], output_modalities: ['image'] } },
    ],
  });
  const hf = JSON.stringify({ 'meta-llama/Llama-X': { parametres: 8.03e9, config: { num_hidden_layers: 32 }, text_config: null } });
  const tableur = 'Provider,Model,Architecture,Total parameters,Active parameters\nOpenAI,gpt-4o,MoE,440B,44B-132B\n';
  const vitesses = JSON.stringify({
    'openai/gpt-4o-2024-11-20': [
      { provider_name: 'Azure', latency_last_30m: { p50: 0.9 }, throughput_last_30m: { p50: 30 } },
      { provider_name: 'OpenAI', latency_last_30m: { p50: 0.4 }, throughput_last_30m: { p50: 80 } },
    ],
  });

  it('taille publiée (Hugging Face) ou estimée (tableur), modèles sans taille écartés', () => {
    const { modeles, ecartes } = extraireModeles(openRouter, hf, tableur, vitesses);
    expect(modeles).toHaveLength(2);
    expect(modeles[0]).toMatchObject({ fournisseur: 'meta-llama', nom: 'llama-x', architecture: 'dense', params_actifs_haut: 8.03, architecture_publiee: true, tokens_par_seconde: null, sources: ['openrouter_modeles', 'huggingface'] });
    expect(modeles[1]).toMatchObject({ fournisseur: 'openai', nom: 'gpt-4o-2024-11-20', architecture: 'moe', params_actifs_bas: 44, params_total_haut: 440, architecture_publiee: false, multimodal: true, tokens_par_seconde: 80, delai_premier_token_s: 0.4 });
    expect(ecartes).toEqual(['x/inconnu']);
  });

  it('vitesse : médiane de tous les hébergeurs si l’éditeur ne sert pas le modèle', () => {
    const points = [
      { provider_name: 'A', latency_last_30m: { p50: 1 }, throughput_last_30m: { p50: 10 } },
      { provider_name: 'B', latency_last_30m: { p50: 3 }, throughput_last_30m: { p50: 30 } },
      { provider_name: 'C', latency_last_30m: null, throughput_last_30m: null },
    ];
    expect(vitesse('qwen', points)).toEqual({ tps: 20, ttft: 2, hebergeurs: ['A', 'B'] });
    expect(vitesse('qwen', [])).toEqual({ tps: null, ttft: null, hebergeurs: [] });
  });
});

describe('mix électriques', () => {
  const colonnes = 'country,year,iso_code,carbon_intensity_elec,coal_share_elec,gas_share_elec,oil_share_elec,nuclear_share_elec,hydro_share_elec,solar_share_elec,wind_share_elec,biofuel_share_elec,other_renewables_share_elec_exc_biofuel';
  const owid = `${colonnes}
World,2024,,450,30,20,5,10,15,10,8,2,0
World,2025,,440,,,,,,,,,
France,2024,FRA,40,0,5,0,70,10,5,10,0,
Nulle part,2024,XXX,,,,,,,,,,
`;
  const boavizta = JSON.stringify({
    version: '2.5.0',
    facteurs: {
      WOR: { adpe: { valeur: 7e-8, statut: 'COMPLETED' }, adpf: { valeur: 6.5, statut: 'COMPLETED' } },
      FRA: { adpe: { valeur: 4.9e-8, statut: 'COMPLETED' }, adpf: { valeur: 11.3, statut: 'COMPLETED' } },
      XXX: { adpe: { valeur: 6.4e-8, statut: 'DEFAULT' }, adpf: { valeur: 8.5, statut: 'DEFAULT' } },
    },
  });

  it('CO₂ de la dernière année, ADEME via Boavizta, eau = parts × eau par technologie, valeur mondiale à défaut', () => {
    const mix = Object.fromEntries(extraireMix(owid, boavizta, hypotheses).map((m) => [m.zone, m]));
    expect(mix.WOR).toMatchObject({ gwp_kg_par_kwh: 0.44, annee_owid: 2025, valeurs_mondiales: [] });
    expect(mix.FRA).toMatchObject({ gwp_kg_par_kwh: 0.04, adpe_kgsb_par_kwh: 4.9e-8, pe_mj_par_kwh: 11.3, annee_owid: 2024 });
    const eau = hypotheses.eauParTechnologie.valeurs;
    const eauFrance = 0.05 * eau.gas.valeur + 0.7 * eau.nuclear.valeur + 0.1 * eau.hydro.valeur + 0.05 * eau.solar.valeur;
    expect(mix.FRA!.eau_l_par_kwh).toBeCloseTo(galParMwhEnLParKwh(eauFrance));
    expect(mix.XXX).toMatchObject({ gwp_kg_par_kwh: 0.44, adpe_kgsb_par_kwh: 7e-8, pe_mj_par_kwh: 6.5, valeurs_mondiales: ['gwp', 'adpe', 'pe', 'eau'] });
  });
});

describe('constantes et équivalences', () => {
  it('serveur sans GPU = instance moins ses GPU (BoaviztAPI)', () => {
    const json = JSON.stringify({
      version: '2.5.0',
      instance: {
        instance_type: 'p5.48xlarge',
        impacts: { gwp: { embedded: { value: 10300 } }, adp: { embedded: { value: 0.41 } }, pe: { embedded: { value: 130000 } } },
        gpu: { impacts: { gwp: { embedded: { value: 4601 } }, adp: { embedded: { value: 0.04 } }, pe: { embedded: { value: 63300 } } } },
      },
    });
    expect(constantesBoavizta(json).map((c) => [c.cle, c.valeur])).toEqual([
      ['fabricationServeur.gwp', 5699],
      ['fabricationServeur.adpe', 0.41 - 0.04],
      ['fabricationServeur.pe', 66700],
    ]);
  });

  it('quantités et équivalences Impact CO2', () => {
    expect(lireQuantite('0.17 kWh / km')).toEqual({ valeur: 0.17, numerateur: 'kWh', denominateur: 'km' });
    const json = JSON.stringify({
      transportParKm: { data: [{ id: 4, name: 'Voiture thermique', value: 0.11 }] },
      transportParisNewYork: { km: 5837, data: [{ id: 1, name: 'Avion trajet long', value: 1000 }] },
      numerique: { data: [{ slug: 'streamingvideo', name: 'Streaming vidéo', ecv: 0.0625 }] },
    });
    const [voiture, avion, streaming] = equivalencesImpactCo2(json, hypotheses);
    expect(voiture).toMatchObject({ valeur: 0.11, grandeur: 'gwp', operation: 'diviser', unite_resultat: 'km', source_id: 'impactco2' });
    expect(avion).toMatchObject({ valeur: 1000 * 2 * hypotheses.parametres.passagersAvion.valeur, unite_resultat: 'vols' });
    expect(streaming).toMatchObject({ valeur: 16, operation: 'multiplier', unite_resultat: 'h' });
  });
});
