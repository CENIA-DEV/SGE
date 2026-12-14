# ESCO Data

This folder stores the Spanish CSV export of the ESCO classification used by the
project.

## How to Download

1. Go to the official ESCO download page:
   <https://esco.ec.europa.eu/en/use-esco/download>
2. In "Your ESCO dataset", select:
   - Version: latest available ESCO dataset version (We used 1.2.1)
   - Content: classification
   - File type: csv
   - Language: es
3. Add the package and export it.
4. Accept the privacy statement and enter an email address.
5. Download the package from the link sent by ESCO.
6. Unzip the package and copy the Spanish CSV files into this folder.

The official ESCO documentation says that a language-specific CSV/ODS dataset
contains 19 files. This project currently keeps the Spanish `*_es.csv` files
listed below. The downloaded package includes `dictionary_es.csv`, keep
it when you need files scheme info.

## Expected Files

The current project expects these files in this folder:

- `broaderRelationsOccPillar_es.csv`
- `broaderRelationsSkillPillar_es.csv`
- `dictionary_es.csv`
- `digCompSkillsCollection_es.csv`
- `digitalSkillsCollection_es.csv`
- `greenShareOcc_es.csv`
- `greenSkillsCollection_es.csv`
- `ISCOGroups_es.csv`
- `languageSkillsCollection_es.csv`
- `occupations_es.csv`
- `occupationSkillRelations_es.csv`
- `researchOccupationsCollection_es.csv`
- `researchSkillsCollection_es.csv`
- `skillGroups_es.csv`
- `skills_es.csv`
- `skillsHierarchy_es.csv`
- `skillSkillRelations_es.csv`
- `transversalSkillsCollection_es.csv`

See also:
<https://esco.ec.europa.eu/en/use-esco/download>
<https://esco.ec.europa.eu/uk/node/476>
