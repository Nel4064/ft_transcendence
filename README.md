*This project has been created as part of the 42 curriculum by mgrossi, neandrie, weiyang, rozhang, lhao*

# 🎬 CinéClub

A web platform for a local cinema club. Organizers curate an official screening schedule from live [datacinesindes.fr](https://datacinesindes.fr) data. Members browse, RSVP, chat in real time, and export their selection as an iCalendar (.ics) file that can be imported into any standard calendar app (Google Calendar, Apple Calendar, Outlook...).

> 🚧 Work in progress.

This project aim to use a fully typed TypeScript stack, from the frontend to the database. The application is containerized for easy deployment and reproducible environments.

Frontend:
TypeScript
React
Tailwind CSS

Backend:
TypeScript
NestJS

Database:
PostgreSQL

ORM:
Prisma 7

Real-time:
Socket.io

Deployment:
Podman

## Architecture

Containerized monorepo following a 3-tier architecture behind an nginx reverse proxy.

- **Backend**: modular NestJS application organized by functional domain (auth, users, friends, screenings, chat, notifications, admin, mail), with layered separation between controllers, services, and data access (Prisma ORM).
- **Frontend**: React single-page application with a dedicated API access layer that mirrors the backend modules.

```
nginx (reverse proxy) ──► frontend (React SPA)
                      └─► backend (NestJS REST API + WebSockets) ──► PostgreSQL (Prisma)
```

## Prerequisites

- [Podman](https://podman.io/) and `podman-compose`
- `make`


## 2. Start the stack

```bash
# build images
make build

# create containers and volumes
make up
# might take several minutes
```
To follow the logs:

```bash
podman compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev logs -f

# inspect containers
make containers
# development_proxy
# development_frontend
# development_backend
# development_db

# inspect volumes
make volumes
# development_frontend_node_modules
# development_backend_node_modules
# development_postgres_data
```

## 3. Open the app

| Service       | URL                                              |
|---------------|--------------------------------------------------|
| Website       | https://localhost:8443                           |
| API           | http://localhost:3000                            |
| Prisma Studio | http://localhost:5555 (when started, see below)  |

## Inspect the database (Prisma Studio)

In dev, Postgres is published on `localhost:5433` (this machine only), so tools on your host can reach it.
From the repo root, with the stack running:

```bash
make studio
```
Then open http://localhost:5555. Stop it with `Ctrl+C`.

Quick look without Studio:

```bash
podman exec -it development-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -x -c "SELECT * FROM screenings;"'
```

## Troubleshooting

```bash
podman ps                          # which containers are running?
podman logs development-proxy      # or -frontend, -backend, -db

# if any container is missing or error occurs, try this:
podman-compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev up -d [_name_]
# podman-compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev up -d proxy
# podman-compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev up -d frontend
# podman-compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev up -d backend
# podman-compose -p development -f compose.yaml -f compose.dev.yaml --env-file .env.dev up -d db
```

"No such container" errors on `make down` are harmless: nothing was running.

## 4. Stop the stack

```bash
make down
```

👉 Run `make down` when you're done working, **before switching branches**, and before pulling changes to Dockerfiles, compose files or dependencies. Then `make up` again to rebuild.

## 5. clean all
```bash
# delete containers and volumes
make clean
```

