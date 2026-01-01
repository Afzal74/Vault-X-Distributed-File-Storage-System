# VaultX — Distributed File Storage System

> Cloud-based distributed file storage platform built on AWS.

![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.21-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5.20-2D3748?logo=prisma&logoColor=white)
![AWS S3](https://img.shields.io/badge/AWS%20S3-object%20storage-569A31?logo=amazons3&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

- Built a cloud-based distributed file storage system using **Node.js, Express.js, AWS S3, and Prisma** for secure file storage and retrieval.
- Integrated **AWS S3** for object storage and implemented **authentication, authorization, file validation, and REST APIs** for reliable cloud-based file management.
- Containerized the application using **Docker** and applied cloud security, access management, and scalable deployment practices.

---

## How it works

File bytes never live on the API server. Uploads are buffered in memory just
long enough to checksum them, then streamed to S3; downloads are handed out as
short-lived presigned URLs so the client pulls straight from the bucket. Postgres
holds only the metadata index that makes objects listable, ownable and revocable.

```
   client
     │  1. POST /api/files          (multipart, Bearer token)
     ▼
┌──────────────────┐   2. PutObject (SSE-AES256)   ┌──────────────┐
│  Express API     │ ─────────────────────────────>│   AWS S3     │
│  ─ JWT auth      │                               │   bucket     │
│  ─ MIME + size   │   4. presigned GET url        └──────────────┘
│  ─ ownership     │ <─────────────────────────────        ▲
└──────────────────┘                                       │
     │  3. metadata row via Prisma            5. client downloads
     ▼                                           directly from S3
┌──────────────────┐
│   PostgreSQL     │   User ──1:N──> File
└──────────────────┘
```

Because the API is stateless — no local disk, no sessions — it scales
horizontally behind a load balancer; S3 and Postgres hold all the state.

## Tech stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20 |
| API | Express.js 4 |
| ORM / migrations | Prisma 5 + PostgreSQL 16 |
| Object storage | AWS S3 (`@aws-sdk/client-s3` v3) |
| Auth | JWT (`jsonwebtoken`) + bcrypt |
| Validation | Zod (env, body, query) + Multer (uploads) |
| Hardening | Helmet, `express-rate-limit` |
| Packaging | Docker multi-stage + Docker Compose |

## Quick start

The compose stack includes **MinIO**, an S3-compatible server, so the whole
system runs end-to-end without an AWS account:

```bash
docker compose up --build
```

That starts the API on `http://localhost:3000`, Postgres, MinIO (console on
`http://localhost:9001`, `minioadmin`/`minioadmin`), creates the bucket and
applies migrations.

### Running locally against real AWS

```bash
cp .env.example .env      # fill in JWT_SECRET, S3_BUCKET, AWS credentials
npm install
npx prisma migrate deploy
npm run dev
```

Leave `S3_ENDPOINT` blank to target real S3. Set it to `http://localhost:9000`
to target MinIO.

## API

All `/api/files` routes require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Create an account, returns a JWT |
| `POST` | `/api/auth/login` | Exchange credentials for a JWT |
| `GET` | `/api/auth/me` | Current user profile |
| `POST` | `/api/files` | Upload a file (`multipart/form-data`, field `file`) |
| `GET` | `/api/files` | List your files (cursor paginated) |
| `GET` | `/api/files/:id` | File metadata |
| `GET` | `/api/files/:id/download` | Presigned download URL |
| `DELETE` | `/api/files/:id` | Delete object + metadata |
| `GET` | `/health` | Liveness probe |

### Example flow

```bash
# 1. register
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"supersecret123"}' | jq -r .token)

# 2. upload
FILE_ID=$(curl -s -X POST http://localhost:3000/api/files \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./report.pdf' | jq -r .file.id)

# 3. get a presigned download link
curl -s http://localhost:3000/api/files/$FILE_ID/download \
  -H "Authorization: Bearer $TOKEN" | jq .
```

## Security & access management

| Concern | Approach |
|---|---|
| Passwords | bcrypt, cost factor 12; login compares against a dummy hash when the email is unknown so timing doesn't leak account existence |
| Tokens | Short-lived JWTs (`1h` default), verified per request |
| Authorization | Ownership checked on every read/delete; non-owners get `404`, not `403`, so ids aren't enumerable |
| Roles | `USER` / `ADMIN`; admins may reach any object |
| Upload validation | MIME allowlist, single-file limit, 25 MB cap enforced by Multer before the handler runs |
| Integrity | SHA-256 computed server-side, stored in Postgres and as S3 object metadata |
| Object keys | UUID keys namespaced per user (`users/<id>/<uuid>.<ext>`); the original filename never becomes a path |
| At rest | `ServerSideEncryption: AES256` on every `PutObject` |
| Transport | Bytes move client↔S3 over presigned HTTPS URLs, expiring in 5 minutes |
| Config | Zod-validated at boot — a missing `JWT_SECRET` fails the process, not the first request |
| Container | Multi-stage build, dev dependencies dropped, runs as the unprivileged `node` user |

## Project structure

```
src/
├── app.js                  # express wiring, helmet, rate limits
├── server.js               # listen + graceful shutdown
├── config/env.js           # zod-validated configuration
├── lib/
│   ├── prisma.js           # database client
│   ├── s3.js               # put / presign / delete
│   └── async-handler.js    # promise → next(err) bridge
├── middleware/
│   ├── auth.js             # JWT verify, role gate, token signing
│   ├── upload.js           # multer, MIME allowlist, size cap
│   └── error.js            # ApiError + central handler
├── controllers/            # request parsing, HTTP shaping
├── routes/                 # route tables
└── services/
    └── file.service.js     # storage orchestration, ownership rules
prisma/
├── schema.prisma
└── migrations/
test/
└── file.service.test.js
```

## Tests

```bash
npm test
```

Covers the storage-key builder (owner namespacing, extension normalisation,
path-traversal rejection, collision resistance) and the response shaper that
keeps `storageKey` and `ownerId` out of API output.

## Notes

Upload requests buffer the file in memory, which bounds the practical file size
to the 25 MB cap. Multipart uploads streamed straight to S3 would be the next
step for large objects.

## License

MIT — see [LICENSE](LICENSE).
