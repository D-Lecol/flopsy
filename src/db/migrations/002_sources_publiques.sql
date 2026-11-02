-- Les données viennent maintenant de plusieurs sources publiques par ligne :
-- on garde la liste des sources utilisées (en plus de source_id, la source principale).

ALTER TABLE mix_electriques
  ADD COLUMN annee_owid integer,                    -- année de l'intensité carbone d'Our World in Data
  ADD COLUMN sources    text[] NOT NULL DEFAULT '{}';

ALTER TABLE modeles
  ADD COLUMN sources text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN constantes.nom_origine IS 'nom de la valeur dans la méthodologie EcoLogits ou dans la source';
COMMENT ON COLUMN modeles.architecture_publiee IS 'vrai = taille lue sur Hugging Face ; faux = taille estimée (tableur EcoLogits)';
COMMENT ON COLUMN mix_electriques.valeurs_mondiales IS 'facteurs remplacés par la valeur mondiale faute de donnée pour le pays';
