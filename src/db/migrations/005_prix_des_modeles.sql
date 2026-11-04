-- Le prix de vente d'un token généré (catalogue OpenRouter), pour construire le pack du jeu depuis la base.

ALTER TABLE modeles ADD COLUMN prix_sortie_dollar_par_token double precision;
