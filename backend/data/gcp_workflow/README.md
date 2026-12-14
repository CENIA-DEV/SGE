# Evaluation pipeline on Google Cloud Workflows

The local packages in the parent folder (`parsing/`, `knowledge_graph/`,
`scoring/`, `utils/`) are the single source of the logic and are **pure**: they
take loaded data and return processed data, never touching the bucket. This
folder owns every get/store against Cloud Storage (`gcs.py`) and packages the
pipeline as **one Cloud Run Job per block** plus the Workflows definition that
chains them:

```
preprocessing -> enrichment -> [ [ lexical | semantic | coverage ] -> fusion | guideline ] -> notify
```

After `enrichment`, two branches run in parallel: the scoring branch (the three
scorers, then `fusion` -> `results.json`) and `guideline`. The guideline score
is independent: `fusion` ranks on lexical, semantic and coverage only, so it
does not wait for `guideline`. Every job is still required: the run only
completes when both branches have.

Every processing block is a Cloud Run Job (not a Cloud Function): Workflows caps
a synchronous HTTP call at 30 minutes, while the Jobs connector waits as long as
needed, and two blocks need torch plus a 1.2 GB embedding model baked into their
image. The processing blocks communicate only through the process folder in the
bucket. The last block, `notify`, is a small Cloud Function: it takes seconds and
its only job is an HTTP request to the app backend.

## Structure

```
gcp_workflow/
├── gcs.py                 # the only bucket access: generic get/store + the process-folder layout
├── <block>/
│   ├── main.py            # adapter: get inputs from the bucket -> local module -> store outputs (returns None)
│   ├── requirements.txt   # only what that block's local module imports
│   └── Dockerfile         # copies the local packages it needs + gcs.py; build context is backend/data
├── notify/                # Cloud Function: tells the backend the process is complete
│   ├── main.py            #   POST {process_path, reviewer_email, status, error} -> backend, with a shared-secret header
│   └── requirements.txt
├── workflow.yaml          # the Workflows definition
├── deploy.sh              # builds/pushes the images and creates/updates the jobs
└── README.md
```

Folder name = image name = Cloud Run job name (Cloud Run names allow no
underscores, Python packages no hyphens, so blocks are single words).

| Block | Local module | Reads | Writes | Image |
| --- | --- | --- | --- | --- |
| `preprocessing` | `parsing.cv_parser.parse_cv`, `parsing.job_profile_parser.main` | `applicants.xls`, `job_description.txt` | `enriched_data/cvs/<id>.json`, `enriched_data/job_profile.json` (parsed) | light, Gemini via Vertex AI |
| `enrichment` | `knowledge_graph.enrichment.enrich_cv` / `enrich_job_profile` | `enriched_data/**` (parsed) | same paths, enriched in place, one CV at a time | torch + model, Neo4j |
| `lexical` | `scoring.lexical.main(job_profile, cvs)` | `enriched_data/**` | `scores/lexical.json` | light |
| `semantic` | `scoring.semantic.main(job_profile, cvs)` | `enriched_data/**` | `scores/semantic.json` | torch + model |
| `coverage` | `scoring.coverage.main(job_profile, cvs)` | `enriched_data/**` | `scores/coverage.json` | light |
| `guideline` | prompt, schemas and `parsed_cv` from `scoring.guideline`; one Vertex AI batch job for all CVs | the guideline JSON (`--guideline-path`), `enriched_data/cvs/**` | `scores/guideline.json` (temporary `guideline_batch/` while it runs) | light, Gemini batch via Vertex AI |
| `fusion` | `scoring.fusion.main(lexical, semantic, coverage, full_names)` | `scores/{lexical,semantic,coverage}.json`, applicant names | `results.json` | light |
| `notify` | — (Cloud Function) | workflow inputs | HTTP POST to the backend | function, no image |

Every block follows the same shape: `gcs` gets the inputs, the local function
processes them, `gcs` stores the result. Blocks return nothing — a Cloud Run Job
cannot return data; the bucket is the output.

## Completion callback (contract for the backend)

The workflow always ends by calling the `notify` function with an OIDC token of
the workflow's service account (the function does not allow unauthenticated
calls): with `status: "completed"` once both evaluation branches have finished,
or with `status: "failed"` and an error naming the failed job(s) (the execution
is then marked as failed too). A failure is reported only once every job of the
run has stopped: the parallel steps use `exception_policy: continueAll`, so a
failing branch lets the others run to their end before the single "failed"
notice is sent. A failure in a parallel branch can therefore be reported hours
later (e.g. while the guideline batch finishes), but once the backend allows a
retry, no job of the old run is still writing to the process folder. The
function forwards the notice to the backend:

```
POST {BACKEND_URL}{BACKEND_COMPLETION_PATH}
X-Internal-Token: <shared secret>
Content-Type: application/json

{
  "reviewer_email": "<workflow input reviewer_email>",
  "process_path":   "gs://<bucket>/applications/<process>",
  "status":         "completed" | "failed",
  "error":          null | "<message of the failed stage>"
}
```

Expected answers: any 2xx acknowledges it; 401 for a bad token; 404 for an
unknown process. Because the workflow retries transient failures, the endpoint
must tolerate receiving the same notification twice (it only acts while the
process is still in evaluation). The function mirrors the
backend's status code, so a rejected notification fails the `notify_completed`
/ `notify_failed` step (on success the results are already in the bucket; fix
the backend and re-run).

## Bucket contract

The workflow's only input is the process folder. It must already hold the two
inputs; everything else is produced:

```
gs://<bucket>/applications/<process>/
├── applicants.xls            # input
├── job_description.txt       # input
├── enriched_data/            # preprocessing writes parsed, enrichment rewrites enriched
│   ├── cvs/<cv_id>.json
│   └── job_profile.json
├── scores/{lexical,semantic,coverage}.json   # ordered [{"cv_id": ..., "score": ...}, ...]
├── scores/guideline.json     # [{"cv_id", "score", "evaluation", "error"}, ...]
├── guideline_batch/          # temporary, only while the guideline job runs
│   ├── input.jsonl           #   one Gemini request per CV, labelled with its cv_id
│   └── output/               #   what the Vertex AI batch job writes back
└── results.json
```

The `guideline` job evaluates every applicant in one Vertex AI batch job instead
of one Gemini call per CV: Vertex AI runs the requests in parallel, at batch
pricing and on the batch quota, so concurrent workflow runs do not compete for
the online rate limit. The job writes one request per CV to
`guideline_batch/input.jsonl` (the parsed CV only, without `enriched_data`, and
the CV id in the request labels), creates the batch job, polls it every 60s
until it ends (cancelling it and failing after 23h), reads the output and
matches each line to its CV by that label, writes `scores/guideline.json`, and
always deletes `guideline_batch/`, whether it succeeded or failed. Results only
exist once the whole batch job ends, and its start can be delayed by the batch
queue.

`scores/guideline.json` lists the applicants Gemini evaluated first, by
descending score, with its per-criterion breakdown and verbatim CV evidence in
`evaluation`. An applicant it could not evaluate (its request failed, its answer
was unreadable, or it got no output line) follows with `score` and `evaluation`
null and the reason in `error`, so a failure is never read as a score of 0. The
job fails instead of writing the file when the batch job fails, is cancelled,
expires or exceeds the 23h limit, or when no applicant could be evaluated, and
the workflow then reports the run as `failed`. The guideline JSON is read from
the `guideline_path` the backend passes to the workflow.

`preprocessing` starts a run by deleting `enriched_data/`, `scores/`,
`results.json` and any `guideline_batch/` left by a killed guideline job, so a relaunch with a different spreadsheet never mixes in
applicants of a previous run. Every later block only rewrites its own outputs,
so any of them can be re-run alone (for example the scorers and fusion, without
repeating the enrichment).

## Running a block locally

From `backend/data`, with the same `.env` the notebook uses:

```bash
uv run --project .. python -m gcp_workflow.preprocessing.main --process-path gs://<BUCKET-NAME>/applications/<process> --limit 3
uv run --project .. python -m gcp_workflow.enrichment.main    --process-path gs://<BUCKET-NAME>/applications/<process>
uv run --project .. python -m gcp_workflow.lexical.main       --process-path gs://<BUCKET-NAME>/applications/<process>
# ... semantic, coverage, fusion
```

`--limit N` (preprocessing only) parses just the first N applicants — a
development shortcut, since preprocessing makes one Gemini call per applicant.

## Deploying

### 1. One-time project setup

```bash
PROJECT=<PROJECT-ID> REGION=<REGION> REPO=<ARTIFACT-REPO> BUCKET=<BUCKET-NAME>
JOBS_SA_NAME=<JOBS-SA-NAME> WORKFLOW_SA_NAME=<WORKFLOW-SA-NAME> NOTIFY_SA_NAME=<NOTIFY-SA-NAME>

gcloud services enable run.googleapis.com workflows.googleapis.com artifactregistry.googleapis.com \
  aiplatform.googleapis.com --project $PROJECT

# Image repository
gcloud artifacts repositories create $REPO --repository-format docker \
  --location $REGION --project $PROJECT
gcloud auth configure-docker ${REGION}-docker.pkg.dev

# Runtime identity of the jobs
gcloud iam service-accounts create $JOBS_SA_NAME --project $PROJECT
JOBS_SA=${JOBS_SA_NAME}@${PROJECT}.iam.gserviceaccount.com
gcloud storage buckets add-iam-policy-binding gs://${BUCKET} \
  --member serviceAccount:$JOBS_SA --role roles/storage.objectAdmin
gcloud projects add-iam-policy-binding $PROJECT --member serviceAccount:$JOBS_SA --role roles/aiplatform.user

# Neo4j password for the enrichment job, mounted from Secret Manager (never an env var)
printf '%s' '<NEO4J-PASSWORD>' | gcloud secrets create <NEO4J-PASSWORD-SECRET> --data-file=- --project $PROJECT
gcloud secrets add-iam-policy-binding <NEO4J-PASSWORD-SECRET> --project $PROJECT \
  --member serviceAccount:$JOBS_SA --role roles/secretmanager.secretAccessor

# Identity of the workflow: it only needs to run the jobs (with arg overrides)
gcloud iam service-accounts create $WORKFLOW_SA_NAME --project $PROJECT
WORKFLOW_SA=${WORKFLOW_SA_NAME}@${PROJECT}.iam.gserviceaccount.com
gcloud projects add-iam-policy-binding $PROJECT --member serviceAccount:$WORKFLOW_SA --role roles/run.developer

# Identity of the notify function + the shared secret it sends to the backend
gcloud iam service-accounts create $NOTIFY_SA_NAME --project $PROJECT
NOTIFY_SA=${NOTIFY_SA_NAME}@${PROJECT}.iam.gserviceaccount.com
printf '%s' '<RANDOM-TOKEN>' | gcloud secrets create <TOKEN-SECRET> --data-file=- --project $PROJECT
gcloud secrets add-iam-policy-binding <TOKEN-SECRET> --project $PROJECT \
  --member serviceAccount:$NOTIFY_SA --role roles/secretmanager.secretAccessor
```

The same `<RANDOM-TOKEN>` value goes into the backend's configuration so it can
verify the header.

### 2. Neo4j on the Compute Engine VM

Neo4j runs on a VM. Bolt (7687) is only open
to the IAP range, not to the internet — locally you reach it through an IAP
tunnel (`bolt://localhost:7687`). The enrichment job reaches it over the
**internal IP via Direct VPC egress**, staying inside the VPC:

```bash
gcloud compute firewall-rules create <RULE-NAME> --project $PROJECT \
  --network <VPC-NETWORK> --direction INGRESS --source-ranges <SUBNET-CIDR> \
  --target-tags <VM-NETWORK-TAG> --allow tcp:7687
```

`<SUBNET-CIDR>` is the range of the subnet the enrichment job egresses through
and `<VM-NETWORK-TAG>` a network tag on the Neo4j VM.

The enrichment job verifies connectivity before doing any work and fails
immediately with a clear message if this path is not in place.

### 3. Build, push and deploy the jobs

```bash
export PROJECT REGION REPO JOBS_SA VPC_NETWORK=<VPC-NETWORK> SUBNET=<SUBNET>
export NEO4J_DATABASE_URL=bolt://<VM-INTERNAL-IP>:7687 NEO4J_DATABASE_USER=... NEO4J_PASSWORD_SECRET=<NEO4J-PASSWORD-SECRET>

./deploy.sh            # all blocks
./deploy.sh semantic   # one block
```

For each block the script builds the image, pushes it (tagged with the short
git SHA and `:latest`) and runs `gcloud run jobs deploy <block>`, which creates
the Cloud Run Job on the first run and updates it to the new image afterwards.
Jobs are pinned to the SHA tag, so a rollback is a redeploy with `TAG=<older sha>`.
`PROJECT`, `REGION`, `REPO`, `TAG`, `JOBS_SA`, `VPC_NETWORK`, `SUBNET` and
`GEMINI_MODEL` are read from the environment; `NEO4J_DATABASE_URL`, `NEO4J_DATABASE_USER` and
`NEO4J_PASSWORD_SECRET` (the Secret Manager secret name, mounted in the job as
`NEO4J_DATABASE_PASSWORD`) are required only when deploying `enrichment`.

Per-block settings applied by the script (`--max-retries 0` everywhere, so a
failed stage is surfaced by the workflow instead of re-running a long, paid job):

| Job | Memory / CPU | Task timeout | Extras |
| --- | --- | --- | --- |
| `preprocessing`, `guideline` | 2Gi / 1 | 24h | `GEMINI_MODEL` |
| `enrichment` | 8Gi / 2 | 24h | Direct VPC egress (`--network $VPC_NETWORK --subnet $SUBNET --vpc-egress private-ranges-only`), `NEO4J_DATABASE_URL`, `NEO4J_DATABASE_USER`, secret `NEO4J_DATABASE_PASSWORD` |
| `semantic` | 8Gi / 2 | 24h | |
| `lexical`, `coverage`, `fusion` | 2Gi / 1 | 24h | |

The workflow waits as long as the job may run, 24h for every stage (`timeout`
in `workflow.yaml`), so it never gives up on a job that is still running.

`--vpc-egress private-ranges-only` sends only RFC 1918 traffic (the VM) through
the VPC; Cloud Storage and Vertex AI calls still leave directly. The torch
images (`enrichment`, `semantic`) download the embedding model at build time, so
their first build takes a while and the images are large; that is what keeps
cold starts fast.

### 4. Deploy the notify function

`notify` is a Cloud Run function, deployed from source with `gcloud run deploy`
(it creates the `notify-backend` service the first time and updates it on every
later run):

```bash
gcloud run deploy notify-backend \
  --source gcp_workflow/notify --function notify \
  --base-image python312 --region $REGION --project $PROJECT --no-allow-unauthenticated \
  --service-account $NOTIFY_SA \
  --set-env-vars BACKEND_URL=<BACKEND-BASE-URL> \
  --set-secrets INTERNAL_API_TOKEN=<TOKEN-SECRET>:latest

# Only the workflow may call it
gcloud run services add-iam-policy-binding notify-backend --region $REGION --project $PROJECT \
  --member serviceAccount:$WORKFLOW_SA --role roles/run.invoker

# Its URL is the workflow's NOTIFY_FUNCTION_URL
gcloud run services describe notify-backend --region $REGION --project $PROJECT \
  --format 'value(status.url)'
```

`./deploy.sh notify` runs these three steps.

`BACKEND_COMPLETION_PATH` defaults to `/api/v1/internal/evaluation-processes/completed`;
add it to `--set-env-vars` only if the backend exposes the callback elsewhere.

### 5. Deploy and run the workflow

```bash
gcloud workflows deploy <WORKFLOW-NAME> --source gcp_workflow/workflow.yaml \
  --location $REGION --project $PROJECT --service-account $WORKFLOW_SA \
  --set-env-vars NOTIFY_FUNCTION_URL=<NOTIFY_CLOUD_FUNCTION_URL>

gcloud workflows run <WORKFLOW-NAME> --location $REGION --project $PROJECT \
  --data '{"process_path": "gs://<BUCKET-NAME>/applications/<process>", "reviewer_email": "<email>", "guideline_path": "<gs path>"}'
```

The workflow must be deployed in the jobs' region (it reads
`GOOGLE_CLOUD_LOCATION`). It returns `{process_path, reviewer_email, status: "completed"}`
on success. If any job fails, the workflow waits for the other running jobs to
end, notifies the backend once with `status: "failed"` and an error naming the
failed job(s), then fails the execution with that error.

## Notes

- The `.dockerignore` in `backend/data` keeps the ESCO CSVs, the spreadsheet,
  notebooks and `.env` out of the build context.
- Images are built for `linux/amd64` (Cloud Run); on Apple Silicon Docker
  emulates this, which is slower but works since everything installs as wheels.
- Env vars the images read: `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`,
  `GOOGLE_GENAI_USE_VERTEXAI` (all), `GEMINI_MODEL` (preprocessing, guideline),
  `NEO4J_DATABASE_*` (enrichment),
  `EMBEDDING_MODEL` (baked into the torch images; must match the model that was
  downloaded at build time).
