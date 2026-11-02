"""Génère tests/fixtures/reference-ecologits.json avec la librairie officielle (pip install ecologits).

Le fichier contient, pour chaque modèle et plusieurs longueurs de réponse, les entrées du calcul
(constantes, modèle, datacenter, mix) et les résultats de la librairie officielle. Les tests
TypeScript recalculent tout et comparent.
"""
import json
import math
from importlib.metadata import version
from pathlib import Path

import ecologits.impacts.llm as llm
from ecologits.electricity_mix_repository import electricity_mixes
from ecologits.model_repository import ParametersMoE, models
from ecologits.tracers.utils import PROVIDER_CONFIG_MAP, llm_impacts
from ecologits.utils.range_value import RangeValue

TOKENS = [1, 250, 400, 5000]


def bornes(v):
    return [v.min, v.max] if isinstance(v, RangeValue) else [v, v]


def valeur(impact):
    return bornes(impact.value)


constantes = {
    "bitsParParametre": llm.MODEL_QUANTIZATION_BITS,
    "surcoutMemoire": 1.2,
    "memoireGpuGo": llm.GPU_MEMORY,
    "gpuParServeur": llm.SERVER_GPUS,
    "puissanceServeurKw": llm.SERVER_POWER,
    "tailleBatch": llm.BATCH_SIZE,
    "dureeDeVieS": llm.HARDWARE_LIFESPAN,
    "regressionEnergie": {"alpha": llm.GPU_ENERGY_ALPHA, "beta": llm.GPU_ENERGY_BETA, "gamma": llm.GPU_ENERGY_GAMMA},
    "regressionLatence": {"alpha": llm.LATENCY_ALPHA, "beta": llm.LATENCY_BETA, "gamma": llm.LATENCY_GAMMA},
    "fabricationServeur": {"gwp": llm.SERVER_EMBODIED_IMPACT_GWP, "adpe": llm.SERVER_EMBODIED_IMPACT_ADPE,
                           "pe": llm.SERVER_EMBODIED_IMPACT_PE},
    "fabricationGpu": {"gwp": llm.GPU_EMBODIED_IMPACT_GWP, "adpe": llm.GPU_EMBODIED_IMPACT_ADPE,
                       "pe": llm.GPU_EMBODIED_IMPACT_PE},
}

datacenters, mixes, cas = {}, {}, []
for m in models.list_models():
    prov = m.provider.value
    cfg = PROVIDER_CONFIG_MAP[prov]
    datacenters[prov] = {"pays": cfg.datacenter_location, "pue": bornes(cfg.datacenter_pue),
                         "wue": bornes(cfg.datacenter_wue)}
    mix = electricity_mixes.find_electricity_mix(cfg.datacenter_location)
    mixes[mix.zone] = {"gwp": mix.gwp, "adpe": mix.adpe, "pe": mix.pe, "wue": mix.wue}
    p = m.architecture.parameters
    actifs, total = (p.active, p.total) if isinstance(p, ParametersMoE) else (p, p)
    modele = {"fournisseur": prov, "nom": m.name, "actifs": bornes(actifs), "total": bornes(total),
              "tps": m.deployment.tps if m.deployment else None, "ttft": m.deployment.ttft if m.deployment else None}
    for t in TOKENS:
        r = llm_impacts(prov, m.name, t, math.inf)
        cas.append({"modele": modele, "tokens": t, "attendu": {
            "energieKwh": valeur(r.energy), "eauL": valeur(r.wcf),
            "total": {k: valeur(getattr(r, k)) for k in ("gwp", "adpe", "pe")},
            "usage": {k: valeur(getattr(r.usage, k)) for k in ("gwp", "adpe", "pe")},
            "fabrication": {k: valeur(getattr(r.embodied, k)) for k in ("gwp", "adpe", "pe")},
        }})

sortie = Path(__file__).with_name("reference-ecologits.json")
sortie.write_text(json.dumps({"ecologits": version("ecologits"), "constantes": constantes,
                              "datacenters": datacenters, "mix": mixes, "cas": cas}))
print(f"{len(cas)} cas écrits dans {sortie}")
