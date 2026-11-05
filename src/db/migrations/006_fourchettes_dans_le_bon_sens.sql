-- Une fourchette n'est jamais à l'envers : la valeur basse ne dépasse pas la valeur haute.
-- Le contrôle des données (src/donnees/transformer.ts) les refuse déjà ; la base le garantit aussi.
-- Un modèle n'a pas plus de paramètres actifs que de paramètres en tout.

ALTER TABLE fournisseurs
  ADD CONSTRAINT pue_dans_le_bon_sens CHECK (pue_bas <= pue_haut),
  ADD CONSTRAINT wue_dans_le_bon_sens CHECK (wue_bas <= wue_haut);

ALTER TABLE modeles
  ADD CONSTRAINT params_actifs_dans_le_bon_sens CHECK (params_actifs_bas <= params_actifs_haut),
  ADD CONSTRAINT params_total_dans_le_bon_sens CHECK (params_total_bas <= params_total_haut),
  ADD CONSTRAINT actifs_pas_plus_que_le_total CHECK (params_actifs_haut <= params_total_haut);
