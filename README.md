# California Arthropod Atlas — starter application

This is the first runnable application scaffold for the California Arthropod Atlas. It is a mobile-friendly Progressive Web App (PWA), with an offline-capable shell, starter field-guide records, a local observation notebook, and live reference lookups to iNaturalist and GBIF.

## What's included

- Mobile-responsive field-guide interface
- Photo upload/camera capture and local preview
- Observation notes and a local "My Finds" notebook
- Export observations as JSON
- Starter species records with scientific fields
- iNaturalist taxon autocomplete and links to California observations
- GBIF occurrence search filtered to California
- PWA manifest and service worker for offline app-shell access
- PostgreSQL schema for future full database ingestion

## Important current limitations

1. **Automated photo recognition is not connected.** The app accepts and stores photographs locally, but does not infer a species from image pixels. A validated computer-vision model or licensed identification API and a backend endpoint still need to be integrated.
2. **CalBug is not yet directly queried.** CalBug is included as a required source in the data architecture. Its digitized holdings may be accessible through collection portals and aggregated datasets, including GBIF where published. Do not assume every CalBug record is available through a single live API. A source-specific ingestion adapter still needs to be implemented after confirming the current data endpoint, dataset identifiers, and reuse terms.
3. The included species list is a small starter sample, **not a complete checklist** and not an authoritative taxonomic treatment. Verify names, synonymy, county distributions, and status against current sources before public release.
4. The iNaturalist and GBIF endpoints require internet access. The app shell, starter data, and saved observations are available locally after the first successful load. Remote search results are not guaranteed to be cached offline.
5. Saved observations are stored in browser localStorage in this prototype. This is suitable only for a small prototype; production should use IndexedDB for images, a sync queue, account authentication, and secure backups.
6. Location privacy is important. Never publish precise coordinates for sensitive, threatened, or commercially targeted species without appropriate safeguards.

## Run locally

The service worker requires localhost or HTTPS. From this folder, run a local static server:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

On an iPhone, deploy the folder to an HTTPS host, open the site in Safari, tap Share, then Add to Home Screen.

## Data-source integration plan

### iNaturalist
- API base: `https://api.inaturalist.org/v1`
- This scaffold uses `/taxa/autocomplete` for name lookups.
- California observation links use iNaturalist's California place filter. Confirm the place identifier and API behavior during production integration.
- Respect API limits, attribution, observation licenses, and photo licenses.

### GBIF
- API base: `https://api.gbif.org/v1`
- This scaffold uses `/occurrence/search` with country and state filters plus a scientific-name query.
- Preserve occurrence keys, institution codes, basis of record, event dates, coordinates, and dataset provenance.
- Do not treat every occurrence as taxonomically verified or every georeference as precise.

### CalBug
- Begin with CalBug's project and participating collection portals.
- Identify the current public data export/API for each participating collection.
- Preserve institution/catalog number, collector, collection date, determiner, specimen type, license, and source URL.
- Where CalBug records are available through GBIF or another aggregator, deduplicate using original institution and catalog identifiers.

## Production architecture still needed

- Backend API and database deployment
- Taxonomic backbone and synonym resolution
- CalBug ingestion adapter and scheduled data refresh
- AI photo-identification service with calibrated confidence and abstention
- Human/expert review workflow for rare taxa and possible new state records
- IndexedDB-based offline media storage and sync queue
- Sensitive-species coordinate generalization
- Media license enforcement and attribution display
- Automated tests, accessibility review, monitoring, and security review

## Suggested next milestones

1. Validate the taxonomic backbone and California checklist.
2. Implement CalBug/collection ingestion and record-level provenance.
3. Add a backend image-identification provider interface and test it against expert-labelled California images.
4. Add IndexedDB offline storage and conflict-safe synchronization.
5. Build county-level distribution maps with sensitive-location controls.
6. Conduct expert review before presenting species-level claims as confirmed.


## California checklist (v4)

The app now includes a live California Arthropoda occurrence-name checklist. Open the **California checklist** tab and choose **Load California checklist**. It queries the GBIF occurrence API for US / California / Arthropoda records and displays scientific-name facets with record counts and links. The interface pages through up to 500 name facets at a time.

This is an evidence-based occurrence index, not a complete inventory of all arthropods that could occur in California and not a verified count of species. Occurrence names can include synonyms, historical records, duplicates across datasets, and identification errors. Verify taxonomy and specimen/observation details before treating a record as a confirmed state occurrence. Internet access is required to load the checklist; the curated field-guide sample remains available offline.


## Taxonomy browser (v5)
The Field Guide now presents records hierarchically: major group (Insecta, Arachnida, or Chilopoda) → order → family → record. “Insects” and “Arachnids” are broad taxonomic groups, not families. The current eight curated records populate only the families represented by those records; empty families are not fabricated. Two entries are genus-level aggregates (`Aphonopelma spp.` and `Stenopelmatidae`-level Jerusalem cricket grouping), not confirmed single species. The live GBIF checklist remains a separate occurrence-name search and should be taxonomically verified before treating a name as a California species.


## Version 6: live family-to-species browser

The Field Guide includes a live GBIF occurrence-backed browser for Insecta and Arachnida. It loads California order facets, then family facets, then species keys for the selected family. Species keys are resolved through the GBIF Species API and link to GBIF taxon profiles. This is a much broader, expandable list than the eight curated starter profiles.

Limitations: results represent GBIF occurrence records associated with California (country US, stateProvince California), not a definitive checklist of every species capable of occurring in the state. Historical records, synonyms, duplicate records, misidentifications, incomplete taxonomy, and records identified only to higher ranks can affect coverage. The browser requires internet access; the returned live taxonomy is not fully available offline. GBIF occurrence and taxonomy services are documented at https://techdocs.gbif.org/en/openapi/v1/occurrence and https://techdocs.gbif.org/en/openapi/v1/species.


## Version 7 taxonomy-browser fix

The live taxonomy browser now reads GBIF's current `facets` response format (with a legacy fallback), fixing the issue where the browser reported no orders even when occurrence data exists. It still depends on GBIF availability and California locality metadata; the occurrence-backed list is not guaranteed to include every species that occurs in California. Facet results are limited by the API's configured facet limit.
