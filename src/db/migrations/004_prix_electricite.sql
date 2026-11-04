-- Le prix de l'électricité pour un datacenter, par pays (Eurostat, EIA), pour le coût du datacenter dans le jeu.

CREATE TABLE prix_electricite (
  zone             text PRIMARY KEY,               -- ISO 3166-1 alpha-3
  prix_eur_par_kwh double precision NOT NULL,      -- gros consommateur, hors TVA
  periode          text NOT NULL,                  -- période des données (2026-S1, August 2026…)
  source_id        text NOT NULL REFERENCES sources(id)
);
