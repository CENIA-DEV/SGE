# Data — Evaluation System

This folder holds the CV evaluation pipeline: it takes a batch of applicant CVs
and a job profile, enriches both against the ESCO occupation/skill graph, and
ranks the candidates.

## Pipeline

The workflow runs in five stages:

1. **Parsing** — the CV spreadsheet and the job profile text are converted into
   structured dictionaries. An LLM (Gemini, via Vertex AI) extracts the skills
   demonstrated by each work experience and structures the job profile.
2. **Enrichment** — every experience and the job profile are matched against the
   ESCO graph in Neo4j using hybrid search (full-text + vector, combined with
   Reciprocal Rank Fusion). This yields *inferred* skills (from the detected
   occupation) and *explicit* skills (from the stated ones).
3. **Scoring** — each CV is scored against the job profile three ways: lexical
   (BM25), semantic (embedding similarity) and coverage (how many of the job's
   ESCO skills the CV covers, weighted by essential/optional and
   explicit/inferred).
4. **Fusion** — the three rankings are re-ranked into a single list with
   Reciprocal Rank Fusion and written to the bucket as `results.json`.
5. **Notification** (GCP only) — the workflow calls a small Cloud Function that
   tells the app backend the process is complete, with the process name and
   the reviewer's email (see `gcp_workflow/README.md`).

The stage packages (`parsing/`, `knowledge_graph/`, `scoring/`) are pure: they
take data that is already loaded and return the processed data, and never touch
the bucket. Reading the inputs from, and writing the outputs to, the process
folder in the bucket (see [Bucket layout](#bucket-layout)) is the job of the
callers — the Cloud Run blocks in `gcp_workflow/` and the notebook — through the
single bucket module `gcp_workflow/gcs.py`. On GCP each block streams the CVs
one at a time, so the expensive stages never hold the whole batch in memory, and
scoring can be re-run later without enriching again.

`evaluation_workflow.ipynb` runs all four stages end to end.

## Structure

```
data/
├── parsing/                  # Stage 1 — raw input to structured dicts (pure)
│   ├── cv_parser.py          #   CV spreadsheet bytes -> CV dicts
│   └── job_profile_parser.py #   job profile text -> job_title/description/required_skills
│
├── knowledge_graph/          # Stage 2 — ESCO graph in Neo4j (pure)
│   ├── client.py             #   thin Neo4j driver wrapper (+ client_from_env)
│   ├── importer.py           #   one-time load of the ESCO taxonomy into Neo4j
│   ├── enrichment.py         #   hybrid search + RRF: enrich_cv / enrich_job_profile -> enriched dicts
│   ├── queries.py            #   Cypher queries for the import (nodes, relations, indexes)
│   └── search_queries.py     #   Cypher queries for full-text and vector search
│
├── scoring/                  # Stages 3 and 4 — ranking (pure: job profile + CVs in, ranking out)
│   ├── lexical.py            #   BM25 over experience text        -> {cv_id: score}
│   ├── semantic.py           #   embedding cosine similarity       -> {cv_id: score}
│   ├── coverage.py           #   weighted ESCO skill coverage      -> {cv_id: score}
│   └── fusion.py             #   Reciprocal Rank Fusion            -> ordered results list
│
├── utils/
│   └── embeddings.py         # shared, lazily loaded embedding model
│
├── gcp_workflow/             # Google Cloud Workflows version: one Cloud Run Job per block
│   ├── gcs.py                #   the only bucket access: get inputs, store outputs, process-folder layout
│   ├── <block>/              #   main.py: bucket -> local package -> bucket; + Dockerfile + requirements
│   ├── notify/               #   Cloud Function: completion callback to the backend
│   ├── workflow.yaml         #   the workflow definition
│   ├── deploy.sh             #   build and push the block images
│   └── README.md             #   build, deploy and run instructions
│
├── ESCO/                     # ESCO taxonomy dataset (Spanish export)
│   └── README.md             #   how to download the dataset
│
└── evaluation_workflow.ipynb # end-to-end local runnable workflow
```

No applicant data is stored in this repository: every input and output lives in
a Google Cloud Storage bucket.

## Bucket layout

Each selection process has its own folder in the bucket. The spreadsheet and the
job description are the only inputs; everything else is produced by the
pipeline, and every stage — local or on GCP — uses this same layout:

```
gs://<bucket>/applications/<process>/
├── applicants.xls           # applicants spreadsheet (input)
├── job_description.txt      # job profile description text (input)
├── enriched_data/
│   ├── cvs/
│   │   ├── <cv_id>.json     # parsed CV, then enriched in place (named by Num Postulación)
│   └── job_profile.json     # parsed job profile, then enriched in place
├── scores/
│   ├── lexical.json         # each scorer's ranking: ordered [{"cv_id": ..., "score": ...}, ...]
│   ├── semantic.json
│   └── coverage.json
└── results.json             # ordered candidate list with every score
```

The files under `enriched_data/` evolve in place: parsing writes the parsed CV /
profile, and enrichment rewrites each file with an added `enriched_data` key
(the ESCO skills inferred from each work experience and the explicit skills
translated to ESCO). `scores/` holds each scoring system's ranking, so fusion
can run separately from the scorers. `results.json` is ordered by final rank;
each entry carries the candidate's `cv_id` and `full_name`, the `fusion_score`,
and the rank and score from each scoring system:

```json
{
  "rank": 1,
  "cv_id": 10782238,
  "full_name": "…",
  "fusion_score": 0.0489,
  "lexical":  {"rank": 1, "score": 4.88},
  "semantic": {"rank": 1, "score": 0.46},
  "coverage": {"rank": 2, "score": 0.21}
}
```

The scorers consume the CVs as an iterable in a single pass, so on GCP — where
`gcp_workflow/gcs.py` streams the files one at a time — scoring a full process
keeps only one enriched CV in memory at once.

## Setting up Neo4j

The code always connects to `bolt://localhost:7687`. Two ways to have Neo4j
there:

**Shared instance (team).** The ESCO graph runs on the Compute Engine VM; its bolt port is only open to IAP, so open a tunnel to
the same local port and leave it running:

```bash
gcloud compute start-iap-tunnel <VM-NAME> 7687 --local-host-port=localhost:7687 \
  --zone <VM-ZONE> --project <PROJECT-ID>
```

**Local container (standalone).** Run your own instance and load the graph into
it as described below:

```bash
docker run -p7474:7474 -p7687:7687 -d -e NEO4J_AUTH=neo4j/secretgraph neo4j:latest
```

- Browser interface: <http://localhost:7474>
- Bolt endpoint (used by the code): `bolt://localhost:7687`

Set the credentials you used in the container to match the `NEO4J_DATABASE_*`
variables in your `.env` (see below).

Once the container is running, download the ESCO dataset (.cvs) into `ESCO/` following
[`ESCO/README.md`](ESCO/README.md), then load them into the graph. This is a
one-time step and takes a while, since it also computes embeddings for every
occupation and skill description:

```bash
# from the backend/data/ folder
uv run --project .. python -m knowledge_graph.importer
```

The importer creates the nodes, the occupation–skill relations, and the
full-text and vector indexes the enrichment stage searches against.

## Environment variables

Copy `backend/.env.example` to `backend/.env` and fill in:

| Variable | Purpose |
| --- | --- |
| `NEO4J_DATABASE_URL` | Bolt URI of the Neo4j instance, e.g. `bolt://localhost:7687` |
| `NEO4J_DATABASE_USER` | Neo4j user |
| `NEO4J_DATABASE_PASSWORD` | Neo4j password |
| `GOOGLE_CLOUD_PROJECT` | GCP project used for Vertex AI and Cloud Storage |
| `GOOGLE_CLOUD_LOCATION` | GCP region used for Vertex AI |
| `GOOGLE_GENAI_USE_VERTEXAI` | `True` to authenticate to Gemini through Vertex AI (no API key needed) |
| `EMBEDDING_MODEL` | Hugging Face embedding model used for vector search and semantic scoring |
| `GEMINI_MODEL` | Gemini model used by both parsers: skill extraction from experiences and job profile structuring |

Google credentials come from application default credentials, so authenticate
once with:

```bash
gcloud auth application-default login
```
