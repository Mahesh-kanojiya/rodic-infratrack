#!/bin/sh
set -e

echo "[InfraTrack] Applying Prisma database migrations..."
npx prisma migrate deploy

echo "[InfraTrack] Seeding database (idempotent on fresh database)..."
npx tsx prisma/seed.ts

echo "[InfraTrack] Starting Rodic InfraTrack Next.js production server..."
exec node server.js
