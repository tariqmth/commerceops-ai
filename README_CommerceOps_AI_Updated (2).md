# CommerceOps AI

CommerceOps AI is an AI-assisted retail operations platform prototype that connects simulated e-commerce and ERP systems, reconciles inventory using deterministic Python logic, and uses a local language model to explain verified operational results.

The project demonstrates enterprise integration patterns, AI agents and retrieval-augmented generation (RAG), operational observability, human approval, controlled execution, verification, and safe recovery. It is being developed as a practical portfolio project for AI Engineering and Forward Deployed Engineer (FDE) roles.

> **Current progress:** Milestones 1–20 are complete. Milestone 21, the frontend human-controlled inventory operations workflow, is in progress. The last confirmed full backend test run passed **163 tests** before the latest Milestone 21 frontend work.

## Project objectives

- Integrate enterprise systems such as e-commerce platforms, ERP and POS services.
- Reconcile operational data with deterministic, testable business logic.
- Use AI and RAG to investigate issues using verified system data and operational documentation.
- Allow AI to recommend and explain actions without independently authorising business changes.
- Require human approval before controlled inventory adjustments.
- Verify remote system state before and after execution.
- Recover safely from partial failures without blindly repeating updates.
- Provide auditability, request tracing, health checks, metrics and an operator-facing dashboard.
- Demonstrate practical engineering skills relevant to enterprise AI and FDE work.

## Architecture overview

```text
                         Operator
                            |
                            v
                  Next.js Operations UI
                     React + TypeScript
                            |
                            v
                    Next.js API routes
                            |
                            v
                   CommerceOps AI API
                         FastAPI
                            |
       +--------------------+-----------------------+
       |                    |                       |
       v                    v                       v
 Inventory services     AI agent              Approval APIs
       |                    |                       |
   +---+---+          +-----+------+                v
   |       |          |            |          Execution service
   v       v          v            v                |
Online   ERP       Ollama       Runbook RAG         v
Store    API       qwen3:4b   semantic/hybrid   Recovery service
mock     mock                   retrieval            |
   |       |                                          |
   +---+---+                                          v
       |                                      Mock system updates
       v
Deterministic inventory comparison

Cross-cutting capabilities:
- Human approval and role/action permission checks
- Request ID generation and propagation
- Append-only JSONL audit events
- Structured JSON logging
- Integration retries and health checks
- In-memory operational metrics
- Automated tests and evaluation datasets
```

## Technology stack

### Backend and AI
- Python 3.14
- FastAPI, Uvicorn and Pydantic
- HTTPX for service-to-service communication
- Ollama `qwen3:4b` for local language-model inference
- Ollama `nomic-embed-text` for semantic embeddings
- Keyword, semantic and hybrid RAG retrieval
- pytest and FastAPI TestClient

### Frontend
- Next.js 16 App Router
- React and TypeScript
- Tailwind CSS
- Next.js API routes as backend proxies

### Development environment
- Windows 11
- VS Code
- PowerShell
- Python virtual environment (`.venv`)

## Completed milestones

### Milestone 1 — Core inventory domain and API
- Implemented deterministic comparison of online-store and ERP stock quantities.
- Calculate variance as online quantity minus ERP quantity.
- Identify matched and discrepant SKUs.
- Validate inventory records and reject invalid quantities.
- Added inventory endpoints and API tests.

### Milestone 2 — Local AI agent and read-only tool calling
- Connected the application to local Ollama inference.
- Implemented a read-only inventory discrepancy tool.
- Require tool evidence for questions about actual inventory discrepancies.
- Ground answers in retrieved inventory data rather than allowing invented stock figures.
- Handle missing evidence, unsupported tool requests and tool failures safely.
- Avoid a second model call after tool execution fails.

### Milestone 3 — Mock enterprise integrations
- Created separate FastAPI services simulating an online store and an ERP.
- Added health and inventory endpoints to both mock services.
- Implemented HTTP clients and a combined inventory integration service.
- Connected the main application to the mock services.

### Milestone 4 — Operational runbooks and RAG
- Created runbooks for inventory discrepancies and integration failures.
- Implemented runbook section retrieval.
- Added keyword and semantic retrieval using local embeddings.
- Added hybrid retrieval combining semantic relevance, keywords and headings.
- Integrated retrieved operational guidance into AI responses.
- Added retrieval evaluation cases, including unsupported questions.

### Milestone 5 — Integration resilience
- Added a shared HTTP request helper for online-store and ERP clients.
- Retry transient connection and timeout failures and server-side HTTP 5xx responses.
- Avoid retrying client-side HTTP 4xx and invalid JSON responses.
- Added bounded retry counts and increasing delays.
- Added tests for successful retries, exhausted retries and non-retryable failures.

### Milestone 6 — Integration health checks
- Added health checks for online-store and ERP dependencies.
- Added `GET /health/integrations`.
- Report individual dependency health and overall healthy/degraded status.
- Tested healthy and unavailable dependency scenarios.

### Milestone 7 — Request ID tracking and propagation
- Generate a request ID for incoming API requests.
- Return it in the `X-Request-ID` response header.
- Propagate the same ID across service calls.
- Generate IDs for direct mock-service requests when one is not supplied.
- Include request IDs in logs for cross-service correlation.

### Milestone 8 — Structured JSON logging
- Added a shared JSON logging formatter.
- Include timestamps, log levels, service names, request IDs, logger names and messages.
- Include request method, path, status and duration where relevant.
- Include exception details and configure service-specific logger identities.

### Milestone 9 — Operational metrics
- Added a thread-safe in-memory metrics collector.
- Added `GET /metrics`.
- Track request totals, successes, errors, error rate and latency.
- Calculate average, P50, P95 and P99 latency and slowest request.
- Bound latency sample history and test metrics behaviour.

### Milestone 10 — Audit logging and traceability
- Added an append-only JSON Lines audit log at `audit_logs/audit.jsonl`.
- Record UTC timestamps, request IDs, event types, service names and structured details.
- Added thread-safe audit writes and tolerant reading of malformed entries.
- Added `GET /audit/events` to retrieve recent audit events.
- Correlate AI request start, runbook retrieval, tool execution and response completion through request IDs.

### Milestone 11 — Human approval and action safety
- Added approval creation, retrieval and decision services.
- Added role/action permission checks for inventory adjustments, order cancellations and refunds.
- Support approval and rejection decisions with actor, role and comment.
- Record approval events in the audit log.
- Keep approval separate from execution: a decision does not itself change inventory.

### Milestone 12 — Controlled inventory execution and safe recovery
- Added a controlled inventory execution service.
- Require a proposal containing SKU, target quantity, physical count, count reference, reason and expected quantities from both systems.
- Re-check online-store and ERP quantities before execution.
- Stop when observed quantities do not match expected values.
- Execute the approved adjustment and fetch both systems again to verify the result.
- Handle partial failures and lost responses using observed remote state.
- Recovery updates only systems still at the original expected quantity.
- Avoid repeating an update when the target quantity is already observed.
- Audit execution, verification, failure and recovery events.

### Milestone 13 — Recovery API integration and operational visibility
- Added API routes to execute approved adjustments, retrieve execution records and recover partial executions.
- Added safe HTTP error handling for validation failures, missing records, execution conflicts and audit-storage failures.
- Added API integration tests for execution and recovery behaviour.

### Milestone 14 — Next.js frontend foundation and AI integration
- Created the Next.js App Router frontend using React and TypeScript.
- Added dashboard structure and backend API proxy routes.
- Connected the AI chat interface to the FastAPI `/ai/ask` endpoint.

### Milestone 15 — Live integration health dashboard
- Connected the dashboard to live integration health information.
- Display online-store and ERP dependency health.

### Milestone 16 — Live audit activity
- Added a Recent Activity dashboard component.
- Retrieve audit events through the frontend API proxy.
- Display event summaries and operational activity.

### Milestone 17 — Request ID tracing verification
- Verified that request IDs remain consistent across AI request, retrieval, tool execution and response audit events.
- Confirmed end-to-end audit correlation.

### Milestone 18 — Interactive audit dashboard
- Added audit activity filtering, request ID search and event inspection.
- Added expandable event details for investigation.

### Milestone 19 — Inventory Operations Dashboard
- Added `GET /inventory/all` to return matched and discrepant inventory records.
- Preserved the existing inventory summary API contract.
- Added inventory KPI cards for total SKUs, matched products, discrepancies and total quantity variance.
- Added a searchable, filterable and sortable inventory table.

### Milestone 20 — Inventory Detail and Investigation
- Added a selected-product detail panel.
- Display online quantity, ERP quantity, difference and status.
- Added recommended investigation steps and explicit inventory safety guidance.
- Connected selected inventory items to AI questions.
- Added investigation notes stored as append-only audit events.
- Added SKU-specific note retrieval and frontend display of note history.
- Added a Next.js API proxy for investigation notes.
- Added tests for note creation, retrieval, SKU separation and newest-first ordering.

## Current milestone

### Milestone 21 — Human-Controlled Inventory Operations (in progress)

**Goal:** expose the existing backend approval, execution and recovery workflow through the operator dashboard.

Planned work within this milestone:

1. Physical stock count form for an operator to enter a verified count, count reference and reason.
2. Create an inventory adjustment proposal containing the physical count and expected online/ERP quantities.
3. Approval queue for managers to review pending proposals.
4. Approve/reject controls with actor, role and decision comment.
5. Execute only approved inventory adjustments.
6. Display execution status and verified final quantities.
7. Display partial execution failures and provide a safe recovery action.
8. Show the associated approval and execution audit history.

**Current implementation status:** the backend approval, permission, execution and recovery services and routes already exist. The frontend physical-count/proposal form and approval proxy are being added. The manager approval queue, decision interface, execution interface and recovery interface are still to be completed and tested end to end.

**Safety invariant:** submitting a physical count creates a proposal only. It must not update either inventory system. Inventory changes are allowed only after an authorised human decision and the backend's execution checks.

## Remaining roadmap

### Milestone 22 — Production hardening and security
- Replace in-memory approval and execution state with durable persistence.
- Implement real authentication and server-enforced identity/role-based authorisation.
- Do not trust a role or actor name supplied directly by an unauthenticated browser request.
- Add secure configuration and secrets management.
- Review audit retention, access controls and sensitive data handling.
- Add robust idempotency and concurrency protection across process restarts.
- Add database migrations, backup and restore procedures.

### Milestone 23 — Real enterprise integrations
- Replace or supplement mock services with sandbox integrations for a real e-commerce platform and ERP.
- Add secure credential handling, pagination, rate-limit handling and webhook ingestion.
- Map external product, SKU, order and inventory identifiers.
- Add reconciliation for delayed, duplicated and out-of-order events.
- Preserve the pre-check, approval, execution and post-verification safety model.
- Keep mock services available for deterministic development and automated tests.

### Milestone 24 — Docker, CI/CD and cloud deployment
- Containerise the backend, frontend and supporting services.
- Add repeatable local development using Docker Compose.
- Add automated linting, tests and build checks in CI.
- Prepare AWS deployment architecture and infrastructure configuration.
- Add production-grade logs, metrics, alerting, health monitoring and operational runbooks.
- Document deployment, rollback and recovery procedures.

### Milestone 25 — Portfolio demonstration and FDE preparation
- Create end-to-end demonstration scenarios for discrepancy investigation and approved correction.
- Demonstrate approval rejection, successful execution, pre-check conflict and partial-failure recovery.
- Document architecture decisions, API contracts, safety boundaries and trade-offs.
- Prepare screenshots, demo walkthrough and a concise technical case study.
- Prepare FDE interview examples covering customer discovery, integrations, debugging, AI evaluation, reliability and safe deployment.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Main application health |
| GET | `/health/integrations` | Online-store and ERP health |
| GET | `/metrics` | In-memory request and latency metrics |
| GET | `/inventory/discrepancies` | Retrieve discrepant inventory |
| GET | `/inventory/summary` | Retrieve inventory summary |
| GET | `/inventory/all` | Retrieve matched and discrepant inventory |
| POST | `/inventory/compare` | Compare submitted inventory data |
| POST | `/ai/ask` | Ask the AI agent an operational question |
| GET | `/audit/events` | Retrieve recent audit events |
| POST | `/inventory/{sku}/investigation-notes` | Add an investigation note |
| GET | `/inventory/{sku}/investigation-notes` | Retrieve notes for a SKU |
| POST | `/approvals` | Create a pending approval proposal |
| GET | `/approvals/{approval_id}` | Retrieve an approval |
| POST | `/approvals/{approval_id}/decision` | Approve or reject a proposal |
| POST | `/approvals/{approval_id}/execute` | Execute an approved inventory adjustment |
| GET | `/approvals/{approval_id}/execution` | Retrieve execution status |
| POST | `/approvals/{approval_id}/recover` | Recover a partially completed execution |

Interactive API documentation is available at `http://127.0.0.1:8000/docs` when the backend is running.

## Sample inventory data

The mock services currently use this sample dataset:

| SKU | Product | Online quantity | ERP quantity | Difference |
|---|---|---:|---:|---:|
| SKU-101 | Wireless Mouse | 20 | 15 | +5 |
| SKU-102 | Mechanical Keyboard | 8 | 8 | 0 |
| SKU-103 | USB-C Hub | 12 | 10 | +2 |

Difference is calculated as online quantity minus ERP quantity. Neither system is automatically treated as the source of truth. A correction target must be supported by a verified physical count.

## Local setup

### Prerequisites

- Windows 11
- Python 3.14
- Node.js and npm
- Git (recommended)
- Ollama installed locally
- Ollama models `qwen3:4b` and `nomic-embed-text`

Pull the models if they are not already installed:

```powershell
ollama pull qwen3:4b
ollama pull nomic-embed-text
```

### Backend environment

From the project root in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### Run the backend services

Open separate PowerShell terminals, activate the virtual environment in each, and run:

**Terminal 1 — Main CommerceOps AI API**

```powershell
uvicorn main:app --reload
```

**Terminal 2 — Mock online-store API**

```powershell
uvicorn mock_services.online_store_api:app --port 8001
```

**Terminal 3 — Mock ERP API**

```powershell
uvicorn mock_services.erp_api:app --port 8002
```

The main API runs at `http://127.0.0.1:8000`; the mock services run on ports `8001` and `8002`.

### Run the frontend

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

The Next.js dashboard runs at `http://localhost:3000`. The frontend environment file `frontend/.env.local` should contain:

```text
API_BASE_URL=http://127.0.0.1:8000
```

### Useful URLs

- Backend API documentation: `http://127.0.0.1:8000/docs`
- Backend health: `http://127.0.0.1:8000/health`
- Integration health: `http://127.0.0.1:8000/health/integrations`
- Metrics: `http://127.0.0.1:8000/metrics`
- Inventory discrepancies: `http://127.0.0.1:8000/inventory/discrepancies`
- Frontend dashboard: `http://localhost:3000`

## Testing and evaluation

Run the full backend test suite from the project root:

```powershell
python -m pytest -q
```

The last confirmed full-suite result was **163 passed**. Run the suite again after subsequent changes; do not assume this count remains current.

Run a focused test file when working on a particular component:

```powershell
python -m pytest tests/test_investigation_notes_api.py -q
```

The project also includes retrieval and answer evaluation scripts. For example:

```powershell
python structured_retrieval_eval.py
```

Use the exact evaluation script names present in the current project if they change.

Build the frontend:

```powershell
cd frontend
npm run build
```

## Safety and operational boundaries

- Inventory comparison is performed by deterministic Python code, not by the language model.
- The AI inventory tool is read-only and must ground claims about actual inventory in tool results.
- Operational guidance must be grounded in retrieved runbook content.
- Investigation notes are audit records and must not modify inventory.
- Creating a proposal must not modify inventory.
- A human decision is required before execution.
- The execution service must re-check both systems against expected quantities before making changes.
- After an update, both systems must be fetched again and the result verified.
- If a partial failure occurs, recovery must inspect actual remote state and update only systems still at the expected original quantity.
- Never blindly repeat an update when a prior response may have been lost.
- All meaningful approval, execution and recovery activity must be auditable.
- Current online-store and ERP services are simulated; this project is not yet connected to live production systems.

## Current limitations and known gaps

- Online-store and ERP integrations are mock services, not live production integrations.
- Approval and execution records are currently held in process memory and can be lost on restart.
- The current role/actor values are not backed by a complete production authentication and identity system.
- Metrics are in memory and are not shared across multiple worker processes.
- The project is a local prototype and has not yet been deployed to production.
- The frontend human approval, execution and recovery workflow is still being completed.
- Retrieval and agent evaluation datasets can be expanded with more realistic enterprise scenarios.

## Development approach

The project is developed incrementally, with small implementation steps and automated tests. Existing working functionality should be preserved as new capabilities are added.

The learning path is designed for an experienced PHP/Laravel and e-commerce integration engineer transitioning into Python, AI agents, RAG and enterprise FDE engineering. The priority is to demonstrate practical enterprise engineering: reliable integrations, evidence-based AI, human control of consequential actions, safe failure handling, observability and clear operational documentation.
