-- PostgreSQL starter schema. Store original source identifiers and provenance.
CREATE TABLE taxa (
  taxon_id BIGSERIAL PRIMARY KEY,
  scientific_name TEXT NOT NULL,
  canonical_name TEXT,
  common_name TEXT,
  taxon_rank TEXT,
  parent_taxon_id BIGINT REFERENCES taxa(taxon_id),
  family_name TEXT,
  taxonomic_authority TEXT,
  taxonomic_status TEXT,
  accepted_taxon_id BIGINT REFERENCES taxa(taxon_id),
  california_status TEXT,
  status_evidence TEXT,
  last_taxonomy_reviewed DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE source_records (
  source_record_id BIGSERIAL PRIMARY KEY,
  taxon_id BIGINT REFERENCES taxa(taxon_id),
  source_name TEXT NOT NULL, -- iNaturalist, CalBug, GBIF, literature, etc.
  source_record_key TEXT NOT NULL,
  record_type TEXT NOT NULL, -- observation, preserved_specimen, checklist, publication
  source_url TEXT,
  observed_or_collected_at DATE,
  state_province TEXT,
  county TEXT,
  locality_generalized TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  coordinate_precision_m INTEGER,
  basis_of_record TEXT,
  license TEXT,
  attribution TEXT,
  source_modified_at TIMESTAMPTZ,
  imported_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(source_name, source_record_key)
);

CREATE TABLE media_assets (
  media_id BIGSERIAL PRIMARY KEY,
  source_record_id BIGINT REFERENCES source_records(source_record_id),
  media_url TEXT NOT NULL,
  creator TEXT,
  license TEXT NOT NULL,
  attribution TEXT,
  reuse_allowed BOOLEAN DEFAULT FALSE,
  cached_for_offline BOOLEAN DEFAULT FALSE
);

CREATE TABLE identifications (
  identification_id BIGSERIAL PRIMARY KEY,
  source_record_id BIGINT REFERENCES source_records(source_record_id),
  proposed_taxon_id BIGINT REFERENCES taxa(taxon_id),
  method TEXT NOT NULL, -- expert, community, model, key
  confidence NUMERIC(4,3),
  status TEXT NOT NULL, -- candidate, needs_review, confirmed, rejected
  rationale TEXT,
  identified_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE user_observations (
  observation_id UUID PRIMARY KEY,
  user_id TEXT,
  candidate_taxon_id BIGINT REFERENCES taxa(taxon_id),
  observed_at TIMESTAMPTZ,
  locality_private TEXT,
  locality_public_generalized TEXT,
  notes TEXT,
  identification_status TEXT DEFAULT 'unidentified',
  sync_status TEXT DEFAULT 'local'
);

CREATE TABLE observation_media (
  observation_id UUID REFERENCES user_observations(observation_id),
  local_or_remote_uri TEXT NOT NULL,
  media_license TEXT,
  PRIMARY KEY(observation_id, local_or_remote_uri)
);

CREATE INDEX source_records_taxon_idx ON source_records(taxon_id);
CREATE INDEX source_records_location_idx ON source_records(state_province, county);
CREATE INDEX identifications_taxon_idx ON identifications(proposed_taxon_id);
