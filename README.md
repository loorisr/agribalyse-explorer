# Agribalyse Explorer

Site statique pour explorer les aliments d'Agribalyse 4.0 :
calories, protéines, lipides, glucides, empreinte carbone (kg CO₂e/kg et g CO₂e/100 kcal) et EROI,
avec recherche instantanée, tri par colonne, filtres et export CSV.

![Capture d'écran : recherche « lentille »](docs/capture.png)

Pour le consulter en local, il suffit d'ouvrir `index.html` dans un navigateur.

## Contenu

2 982 aliments au total :

| Source | Nombre | Empreinte carbone | Valeurs nutritionnelles |
|---|---:|---|---|
| Produits alimentaires | 2 452 | du champ à l'assiette (chez le consommateur) | oui (Ciqual) |
| Produits agricoles conventionnels | 342 | sortie de ferme | non |
| Produits agricoles biologiques | 188 | sortie de ferme | non |

> **Attention :** les empreintes carbone des produits alimentaires et des produits agricoles ne sont
> pas comparables entre elles. Les premières incluent transformation, emballage, transport, distribution
> et préparation ; les secondes s'arrêtent à la sortie de la ferme.

## Limites des données

Les tableurs Agribalyse ne contiennent pas les valeurs nutritionnelles : elles viennent de la table
Ciqual (ANSES), reliée par le code CIQUAL.

- **Produits agricoles (530)** : pas de code CIQUAL, donc pas de kcal, protéines, lipides, glucides,
  g CO₂e/100 kcal ni EROI. Ils sont masqués par défaut sur le site.
- **Ciqual 2020 (148 aliments)** : quand un code CIQUAL n'existe plus dans Ciqual 2025, les valeurs viennent
  de Ciqual 2020 (badge « 2020 » sur le site). La copie utilisée provient d'un dépôt GitHub tiers, le site
  de l'ANSES étant en maintenance au moment de la génération.
- **Énergie estimée (68 aliments)** : quand Ciqual ne donne pas l'énergie, elle est calculée à partir des
  macronutriments (4 kcal/g de protéines et de glucides, 9 kcal/g de lipides, 2 kcal/g de fibres,
  7 kcal/g d'alcool, facteurs du règlement UE 1169/2011). Affichée « ≈ » en italique sur le site.
- **Sans énergie (12 aliments)** : ni valeur Ciqual ni macronutriments suffisants.
- **« traces » et « < x »** dans Ciqual sont comptés comme 0.

## Calculs

- **g CO₂e pour 100 kcal** = kg CO₂e/kg × 10 000 ÷ kcal pour 100 g
- **EROI** = énergie alimentaire ÷ énergie non renouvelable consommée pour produire l'aliment, avec
  - énergie alimentaire (MJ/kg) = kcal pour 100 g × 10 × 4,184 ÷ 1 000
  - énergie consommée (MJ/kg) = indicateur Agribalyse « Épuisement des ressources énergétiques »

  Au-dessus de 1, l'aliment fournit plus d'énergie qu'il n'en a coûté.

## Fichiers

- `index.html`, `style.css`, `app.js` : le site.
- `data/aliments.js` : les données, générées par `scripts/build_data.py`.
- `scripts/build_data.py` : script de génération des données.
- `docs/capture.png` : capture d'écran du README.

## Régénérer les données

Les fichiers sources ne sont pas versionnés (voir `.gitignore`). Il faut les télécharger :

1. **Agribalyse 4.0** (ADEME / INRAE), sur <https://www.agribalyse.fr>, les trois tableurs à placer
   **à la racine du projet** sous ces noms :
   - `AGB 4.0 Tableur Produits Alimentaires.xlsx`
   - `AGB 4.0 Tableur Produits Agricoles Conventionnels.xlsx`
   - `AGB 4.0 Tableur Produits Agricoles Biologiques.xlsx`
2. **Ciqual 2025** (ANSES), sur Zenodo : <https://doi.org/10.5281/zenodo.17550132>
   - `Table Ciqual 2025_ENG_2025_11_03.xlsx`
   - `alim_2025_11_03.xml`
3. **Ciqual 2020** (optionnel, pour les codes disparus en 2025) :
   - source officielle : <https://ciqual.anses.fr/cms/sites/default/files/inline-files/Table%20Ciqual%202020_FR_2020%2007%2007.xls>
   - copie de secours : <https://github.com/OlivierFitter/ciqual_2025_complete> (`Table Ciqual 2020_xls.xls`)

Puis :

```sh
pip install openpyxl xlrd
python scripts/build_data.py "Table Ciqual 2025_ENG_2025_11_03.xlsx" alim_2025_11_03.xml ["Table Ciqual 2020_xls.xls"]
```

## Licence des données

Agribalyse 4.0 (ADEME / INRAE) et Ciqual (ANSES), publiées sous Licence Ouverte Etalab.
Ce projet n'est affilié ni à l'ADEME ni à l'ANSES.
