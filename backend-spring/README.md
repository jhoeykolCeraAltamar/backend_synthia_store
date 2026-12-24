# Catálogo Backend — Kotlin + Spring Boot 3.4 + PostgreSQL

Backend REST offline-first con Spring Boot 3.4, Spring Data JPA (Hibernate 6), PostgreSQL y migraciones Flyway.

## Inicio rápido
1. Levanta PostgreSQL 16:
   ```bash
   docker compose up -d
   ```
2. Ejecuta Spring Boot:
   ```bash
   ./gradlew bootRun
   ```
   Flyway aplicará `db/migration/V1__init.sql` y Hibernate validará el esquema (`ddl-auto: validate`).
