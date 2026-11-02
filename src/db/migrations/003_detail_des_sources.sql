-- Le détail de chaque valeur sourcée, pour afficher le calcul et la source de chaque nombre.

ALTER TABLE mix_electriques
  ADD COLUMN detail jsonb NOT NULL DEFAULT '{}';   -- année et colonne OWID, statut Boavizta, parts pour l'eau

ALTER TABLE modeles
  ADD COLUMN detail jsonb NOT NULL DEFAULT '{}';   -- taille (Hugging Face ou tableur) et vitesse mesurée

ALTER TABLE fournisseurs
  ADD COLUMN pays_source      text,                -- justification citée dans le tableur EcoLogits
  ADD COLUMN pue_source       text,
  ADD COLUMN wue_source       text,
  ADD COLUMN configuration_de text;                -- fournisseur dont la configuration est reprise (sinon null)
