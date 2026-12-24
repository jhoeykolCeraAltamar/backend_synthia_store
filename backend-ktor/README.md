# Catálogo Backend — Kotlin + Ktor + PostgreSQL

Backend REST offline-first con Ktor 3, Exposed SQL DSL, HikariCP y migraciones automáticas Flyway.

## Requisitos
- JDK 21+
- Docker y Docker Compose (para PostgreSQL 16)

## Inicio rápido
1. Copia `.env.example` a `.env` y ajusta tus credenciales.
2. Levanta PostgreSQL:
   ```bash
   docker compose up -d
   ```
3. Ejecuta el servidor Ktor:
   ```bash
   ./gradlew run
   ```
   Flyway ejecutará automáticamente `db/migration/V1__init.sql`.

## Endpoints principales
- `GET /api/categories` · `POST /api/categories` · `PUT /api/categories/{id}` · `DELETE /api/categories/{id}`
- `GET /api/products` · `GET /api/products/{id}` · `POST /api/products` · `PUT /api/products/{id}` · `DELETE /api/products/{id}`
- `GET /api/sync?since=2026-12-20T00:00:00Z`
