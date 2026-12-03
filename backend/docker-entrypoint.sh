#!/bin/sh
set -e

BACKEND_PW=$(cat /run/secrets/postgres_backend_user_pw)
DATABASE_URL="postgresql://${POSTGRES_BACKEND_USER}:${BACKEND_PW}@db:5432/${POSTGRES_DB}?schema=public"

export DATABASE_URL
export JWT_SECRET=$(cat /run/secrets/jwt_secret)
# --- 42 OAuth (enable with auth module) ---
export FORTYTWO_CLIENT_ID=$(cat /run/secrets/fortytwo_client_id)
export FORTYTWO_CLIENT_SECRET=$(cat /run/secrets/fortytwo_client_secret)
export TMDB_ACCESS_KEY=$(cat /run/secrets/tmdb_access_key)

# 1. Generate the Prisma client (dev only: the prod image generated it at build time)
if [ "$NODE_ENV" != "production" ]; then
    npx prisma generate
fi

# 2. Apply schema.prisma changes to the database
npx prisma db push

# 3. Seed demo data: dev only. Production starts with an empty database
if [ "$NODE_ENV" != "production" ]; then
    echo "Seeding demo data..."
    npx prisma db seed
fi

# 4. Dev only: start with an empty uploads folder. Never in production (real avatars and posters)
if [ "$NODE_ENV" != "production" ] && [ -d "./uploads" ]; then
    echo "Clearing uploads directory..."
    rm -rf ./uploads/*
fi

exec "$@"