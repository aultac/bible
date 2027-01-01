# Asset Sources & Licenses

All external data and textures committed under `tools/tabernacle/public/assets/` are open-licensed and attributed below:

## 1. Real-World Elevation Data (Mount Sinai / Ras es-Safsafeh / Plain of er-Raha)

- **Files:** `public/assets/terrain/sinai-dem-512.png`, `public/assets/terrain/sinai-dem-meta.json`
- **Source:** Copernicus DEM GLO-30 (30 m resolution), tile `Copernicus_DSM_COG_10_N28_00_E033_00_DEM`, via AWS Open Data (`s3://copernicus-dem-30m`).
- **Attribution:** © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- **License:** [Copernicus DEM Public License](https://spacedata.copernicus.eu/documents/20123/121286/CSCDA_ESA_Mission-specific+Annex.pdf) (free, open access for all uses with attribution).

## 2. PBR Surface Textures (Triplanar Granite & Desert Alluvium)

- **Files:**
  - `public/assets/textures/cliff_{diff,nor,rough,ao}.jpg` — Poly Haven **Cliff Side** (`cliff_side`, 1K)
  - `public/assets/textures/sand_{diff,nor,rough,ao}.jpg` — Poly Haven **Gravelly Sand** (`gravelly_sand`, 1K)
- **Source:** [Poly Haven](https://polyhaven.com/textures)
- **License:** **CC0 1.0 Universal (Public Domain)** — free for commercial and non-commercial use without restriction.
