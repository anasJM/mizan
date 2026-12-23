# Architecture overview

Mizan AI is a Next.js frontend and a NestJS API, with one MongoDB Atlas database for both the data and the vector search. This page is the short version; [03-architecture.md](03-architecture.md) has every schema, rule and decision.

```mermaid
flowchart TB
    U["Browser"] -->|"pages and /api/*"| N["Next.js<br/>Vercel"]
    N -->|"/api/* forwarded"| API

    subgraph API["NestJS API on Render"]
        direction TB
        G["Sign-in and role guards"] --> F["Features<br/>clients, cases, documents,<br/>calendar, dashboard, notifications"]
        G --> AI["AI features<br/>search, assistant, case analysis"]
        F --> A["CaseAccessService<br/>which cases can this user see?"]
        AI --> A
        W["Background worker<br/>document analysis and indexing"]
    end

    A --> DB[("MongoDB Atlas<br/>data + vector index")]
    W --> DB
    F -->|"private files"| C["Cloudinary"]
    AI --> LLM["NVIDIA API<br/>Nemotron models"]
    W --> LLM
    AI --> E["Jina API<br/>embeddings"]
    W --> E
```

## A request, from click to data

1. The browser only talks to the frontend's address. Next.js forwards `/api/*` to the API, so the sign-in cookie stays first-party and browsers don't block it.
2. The cookie holds a signed token and is `httpOnly`: page scripts can't read it. The API reloads the user from the database on every request, so a role change or a deactivated account takes effect at once.
3. Every route is closed unless it declares who may use it.
4. Anything linked to a case goes through **`CaseAccessService`**. A case the user can't see answers 404, exactly like a case that doesn't exist, so nobody can guess which cases exist.

## When a document is uploaded

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant API as NestJS API
    participant C as Cloudinary
    participant W as Worker
    participant AI as NVIDIA and Jina
    participant DB as MongoDB

    U->>API: PDF or DOCX, for a case
    API->>API: check access and file, extract the text
    API->>C: store the file, private
    API->>DB: save the document, status UPLOADED
    API-->>U: added, analysis in progress
    W->>DB: take the oldest waiting document
    W->>AI: language, category, summary, dates
    W->>W: check and clean the AI's answer
    W->>DB: status READY
    W->>AI: embeddings of each passage
    W->>DB: passages in the vector index
```

- **The document's status is the queue.** Nothing is kept in memory, so a restart loses nothing: waiting documents are picked up again, and stuck ones are retried up to 3 times.
- **The model's answer is not trusted.** Impossible dates, unknown categories and duplicates are removed before anything is saved.
- **The user decides.** A date found by the AI opens a filled-in form; nothing reaches the calendar without a click. A category chosen by the user is never replaced.

## When the assistant answers a question (RAG)

1. The question becomes a vector, and Atlas looks for the closest passages. **The filter on the user's cases runs inside the search**, so passages from other cases are never read.
2. The 12 best passages are kept, with the ones just before and after them, so a list cut in two is read whole.
3. The model gets these passages, numbered, with strict rules: use only these sources, cite them, calculate nothing, and say so when the answer isn't there. Passages are marked as data, so instructions hidden in a document are ignored.
4. Citations that match no source are removed. The page links each remaining one to its passage.

If a user later loses access to a case, old answers built on it are hidden.

## Main choices

| Choice | Why | Trade-off |
|---|---|---|
| Atlas for data and vectors | One database, and the access filter runs inside the vector search | Needs Atlas, not a local MongoDB |
| Worker inside the API | No extra service to host or pay for | One document at a time; a real queue (Redis) comes with more volume |
| Access checked in one service | One rule to read and test, shared by the pages and the AI | Each query starts by looking up the user's cases |
| LangChain.js inside NestJS | One language, no separate Python service | The Python version has more examples and integrations |
| Main and backup AI models | Free models go down without notice | The backup's answers can be less complete |
| Private files with 5-minute links | A shared or leaked link soon stops working | Each opening asks the API for a new link |

## Known limits

- **Confidentiality:** document text goes to NVIDIA's and Jina's free APIs. This is acceptable for demo data only; real client files need a self-hosted or contracted model.
- **Arabic PDFs and scans** need OCR, which is on the roadmap. Arabic DOCX files work.
- **Tests:** unit tests cover the logic where a silent bug would be costly. The rest was checked with scripts and by hand.
- **One firm per installation.** Access rules live in the services, so a firm filter can be added there.
