# Agribalyse Explorer

Site statique (compatible GitHub Pages) pour explorer les aliments d'Agribalyse 4.0 :
calories, protéines, lipides, glucides, empreinte carbone (kg CO₂e/kg et g CO₂e/100 kcal) et EROI,
avec recherche instantanée, tri par colonne, filtres et export CSV.

## Publier sur GitHub Pages

1. Pousser ce dossier sur un dépôt GitHub.
2. *Settings → Pages → Build and deployment* : source « Deploy from a branch », branche `main`, dossier `/ (root)`.

Le site fonctionne aussi en local en ouvrant simplement `index.html` dans un navigateur.

## Fichiers

- `index.html`, `style.css`, `app.js` : le site.
- `data/aliments.js` : les données, générées par `scripts/build_data.py`.
- `AGB 4.0 Tableur *.xlsx` : tableurs Agribalyse 4.0 sources (non nécessaires au site).

## Régénérer les données

Les tableurs Agribalyse ne contiennent pas les valeurs nutritionnelles : elles viennent de la table
Ciqual (ANSES), reliée par le code CIQUAL. Télécharger depuis <https://doi.org/10.5281/zenodo.17550132> :
`Table Ciqual 2025_ENG_2025_11_03.xlsx` et `alim_2025_11_03.xml` (et, en option, une table Ciqual 2020 `.xls`
pour les codes disparus en 2025), puis :

```sh
pip install openpyxl xlrd
python scripts/build_data.py "Table Ciqual 2025_ENG_2025_11_03.xlsx" alim_2025_11_03.xml [Table_Ciqual_2020.xls]
```

## Calculs

- **g CO₂e pour 100 kcal** = kg CO₂e/kg × 10 000 ÷ kcal pour 100 g
- **EROI** = énergie alimentaire (kcal/kg × 4,184 kJ) ÷ énergie non renouvelable consommée
  (indicateur Agribalyse « Épuisement des ressources énergétiques », MJ/kg)

Données : Agribalyse 4.0 (ADEME/INRAE) et Ciqual (ANSES), Licence Ouverte Etalab.
