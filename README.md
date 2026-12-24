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
- `GET /api/sync?since=2026-12-20T00:00:00Z` (solo bajada)
- `POST /api/sync` (subida + bajada en una transacción)

### Ejemplo `POST /api/sync`
```json
{
  "since": "2026-12-20T00:00:00Z",
  "categories": [
    {
      "id": "cat-bebidas",
      "name": "Bebidas",
      "updatedAt": "2026-12-24T10:00:00Z",
      "deletedAt": null
    }
  ],
  "products": [
    {
      "id": "coca-cola-1-5l",
      "name": "Coca-Cola 1.5L",
      "aliases": ["Coca Cola 1.5"],
      "defaultUnit": "unidad",
      "lastPrice": 4500.00,
      "costPrice": 4500.00,
      "salePrice": 6000.00,
      "categoryId": "cat-bebidas",
      "stock": 24,
      "barcode": "7702535011234",
      "updatedAt": "2026-12-24T10:05:00Z",
      "deletedAt": null
    }
  ]
}
```

Responde con `serverTime` (para guardar como próximo `since`), `applied` (contadores creados/actualizados/eliminados), `conflicts` (si el servidor tenía una versión más reciente o `name_key` duplicado), `categoryIdMap`/`productIdMap` (si un ID local se fusionó con uno existente) y las listas actualizadas `categories` y `products` (incluyendo borrados lógicos).
