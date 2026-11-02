-- Schéma de la base EcoLogits.
-- Chaque table de données garde la source d'où viennent ses lignes (source_id).

CREATE TABLE sources (
  id            text PRIMARY KEY,
  nom           text NOT NULL,
  url           text NOT NULL,          -- fichier téléchargé
  page          text NOT NULL,          -- page à citer
  licence       text NOT NULL,
  version       text NOT NULL,          -- commit du dépôt
  sha256        text,                   -- empreinte du fichier téléchargé
  telecharge_le timestamptz
);

-- Hypothèses du moteur (une ligne par nombre), clé = champ de l'interface Constantes.
CREATE TABLE constantes (
  cle           text PRIMARY KEY,
  valeur        double precision NOT NULL,
  unite         text NOT NULL,
  description   text NOT NULL,
  nom_origine   text NOT NULL,          -- nom dans le code d'EcoLogits
  source_id     text NOT NULL REFERENCES sources(id),
  reference     text NOT NULL,          -- source primaire du chiffre
  reference_url text NOT NULL
);

CREATE TABLE fournisseurs (
  id        text PRIMARY KEY,           -- openai, mistralai…
  pays      text NOT NULL,              -- pays du datacenter par défaut
  pue_bas   double precision NOT NULL,
  pue_haut  double precision NOT NULL,
  wue_bas   double precision NOT NULL,  -- L/kWh sur site
  wue_haut  double precision NOT NULL,
  source_id text NOT NULL REFERENCES sources(id)
);

CREATE TABLE modeles (
  fournisseur           text NOT NULL REFERENCES fournisseurs(id),
  nom                   text NOT NULL,
  alias_de              text,
  architecture          text NOT NULL CHECK (architecture IN ('dense', 'moe')),
  params_actifs_bas     double precision NOT NULL,  -- milliards
  params_actifs_haut    double precision NOT NULL,
  params_total_bas      double precision NOT NULL,
  params_total_haut     double precision NOT NULL,
  tokens_par_seconde    double precision,
  delai_premier_token_s double precision,
  architecture_publiee  boolean NOT NULL,           -- faux = taille estimée par EcoLogits
  multimodal            boolean NOT NULL,
  liens                 text[] NOT NULL,
  source_id             text NOT NULL REFERENCES sources(id),
  PRIMARY KEY (fournisseur, nom)
);

CREATE TABLE mix_electriques (
  zone              text PRIMARY KEY,               -- ISO 3166-1 alpha-3, WOR = monde
  gwp_kg_par_kwh    double precision NOT NULL,
  adpe_kgsb_par_kwh double precision NOT NULL,
  pe_mj_par_kwh     double precision NOT NULL,
  eau_l_par_kwh     double precision NOT NULL,
  valeurs_mondiales text[] NOT NULL,                -- facteurs remplacés par la moyenne mondiale
  source_id         text NOT NULL REFERENCES sources(id)
);

CREATE TABLE electricite_owid (
  zone                        text NOT NULL,
  pays                        text NOT NULL,
  annee                       integer NOT NULL,
  intensite_carbone_g_par_kwh double precision,
  demande_twh                 double precision,
  demande_kwh_par_habitant    double precision,
  part_nucleaire_pct          double precision,
  part_bas_carbone_pct        double precision,
  population                  double precision,
  source_id                   text NOT NULL REFERENCES sources(id),
  PRIMARY KEY (zone, annee)
);

CREATE TABLE scenarios (
  id        text PRIMARY KEY,
  libelle   text NOT NULL,
  tokens    integer NOT NULL,
  source_id text NOT NULL REFERENCES sources(id)
);

CREATE TABLE equivalences (
  cle              text PRIMARY KEY,
  libelle          text NOT NULL,
  valeur_origine   double precision NOT NULL,
  unite_origine    text NOT NULL,
  valeur           double precision NOT NULL,       -- dans l'unité de base de la grandeur
  grandeur         text NOT NULL CHECK (grandeur IN ('energie', 'gwp', 'adpe', 'eau')),
  operation        text NOT NULL CHECK (operation IN ('diviser', 'multiplier')),
  unite_resultat   text NOT NULL,
  commentaire      text NOT NULL,
  reference_url    text,
  a_grande_echelle boolean NOT NULL,
  source_id        text NOT NULL REFERENCES sources(id)
);

-- Vérification : le CO₂ d'EcoLogits est-il celui d'Our World in Data (dernière année connue) ?
CREATE VIEW verification_mix AS
WITH derniere AS (
  SELECT DISTINCT ON (zone) zone, annee, intensite_carbone_g_par_kwh
  FROM electricite_owid
  WHERE intensite_carbone_g_par_kwh IS NOT NULL
  ORDER BY zone, annee DESC
)
SELECT m.zone,
       round((m.gwp_kg_par_kwh * 1000)::numeric, 3)::double precision    AS ecologits_g_par_kwh,
       d.intensite_carbone_g_par_kwh                                     AS owid_g_par_kwh,
       d.annee                                                           AS annee_owid,
       abs(m.gwp_kg_par_kwh * 1000 - d.intensite_carbone_g_par_kwh) < 0.01 AS identique
FROM mix_electriques m
LEFT JOIN derniere d USING (zone);
