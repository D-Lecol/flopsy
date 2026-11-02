/**
 * Les constantes du moteur. La clé (`cle`) est le chemin du champ dans l'interface Constantes
 * (src/calcul/types.ts), par exemple « regressionEnergie.alpha ».
 *
 * - Fabrication du serveur sans GPU : BoaviztAPI, instance AWS p5.48xlarge moins ses 8 GPU
 *   (c'est le calcul décrit dans la méthodologie EcoLogits).
 * - Population (« si 1 % de la population mondiale le faisait ») : Our World in Data.
 * - Eau consommée par technologie de production : Macknick et al. (2012), convertie en L/kWh.
 * - Le reste : data/hypotheses.json, chaque valeur avec sa référence.
 */
import type { LigneConstante } from '../lignes.js';
import { galParMwhEnLParKwh, TECHNOLOGIES, type Hypotheses } from './hypotheses.js';
import { derniere, lignesParZone } from './owid.js';

interface Embarque {
  embedded: { value: number } | string;
}

interface InstanceBoavizta {
  version: string;
  instance: {
    instance_type: string;
    impacts: Record<'gwp' | 'adp' | 'pe', Embarque>;
    gpu: { impacts: Record<'gwp' | 'adp' | 'pe', Embarque> };
  };
}

const embarque = (e: Embarque, quoi: string) => {
  if (typeof e.embedded === 'string') throw new Error(`BoaviztAPI : pas d'impact de fabrication pour ${quoi}`);
  return e.embedded.value;
};

const BOAVIZTA_DOC = 'https://doc.api.boavizta.org/';

export function constantesBoavizta(json: string): LigneConstante[] {
  const { version, instance } = JSON.parse(json) as InstanceBoavizta;
  const criteres = [['gwp', 'gwp', 'kgCO2eq'], ['adpe', 'adp', 'kgSbeq'], ['pe', 'pe', 'MJ']] as const;
  return criteres.map(([critere, boavizta, unite]) => ({
    cle: `fabricationServeur.${critere}`,
    valeur: embarque(instance.impacts[boavizta], instance.instance_type) - embarque(instance.gpu.impacts[boavizta], 'GPU'),
    unite,
    description: `Fabrication du serveur sans ses GPU (${critere}) : instance ${instance.instance_type} moins ses GPU`,
    nom_origine: `impacts.${boavizta}.embedded − GPU-1.impacts.${boavizta}.embedded`,
    source_id: 'boavizta',
    reference: `BoaviztAPI ${version}`,
    reference_url: BOAVIZTA_DOC,
  }));
}

export function constantesOwid(csv: string, h: Hypotheses): LigneConstante[] {
  const monde = derniere(lignesParZone(csv).get('WOR'), ['population']);
  if (!monde) throw new Error('Our World in Data : pas de population mondiale');
  return [{
    cle: 'echelle.personnes',
    valeur: Math.round(Number(monde.population) * h.parametres.partPopulation.valeur),
    unite: 'personnes',
    description: `${h.parametres.partPopulation.valeur * 100} % de la population mondiale (${monde.year})`,
    nom_origine: 'population (World)',
    source_id: 'owid_energie',
    reference: 'Our World in Data',
    reference_url: 'https://ourworldindata.org/population-growth',
  }];
}

export function constantesHypotheses(h: Hypotheses): LigneConstante[] {
  const eau = h.eauParTechnologie;
  return [
    ...h.constantes.map((c) => ({ ...c, source_id: 'hypotheses' })),
    ...TECHNOLOGIES.map((t) => ({
      cle: `eauParTechnologie.${t}`,
      valeur: galParMwhEnLParKwh(eau.valeurs[t].valeur),
      unite: 'L/kWh',
      description: `Eau consommée par la production d’électricité (${t}) : ${eau.valeurs[t].valeur} ${eau.unite}`,
      nom_origine: eau.valeurs[t].ligne,
      source_id: 'hypotheses',
      reference: eau.reference,
      reference_url: eau.reference_url,
    })),
  ];
}
