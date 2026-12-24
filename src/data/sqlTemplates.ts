export function buildInitSql(multiTenant: boolean): string {
  if (!multiTenant) {
    return `-- Migración inicial PostgreSQL (V1__init.sql)
-- Compatible con Flyway para Ktor y Spring Boot

-- 1. Categorías de productos
CREATE TABLE IF NOT EXISTS product_categories (
    id            VARCHAR(120) PRIMARY KEY,      -- ej: "cat-bebidas" o UUID
    name          VARCHAR(120) NOT NULL,         -- ej: "Bebidas"
    name_key      VARCHAR(120) NOT NULL UNIQUE,  -- normalizado: sin tildes, minúsculas ("bebidas")
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at    TIMESTAMPTZ  NULL              -- soft delete para sincronizar offline
);

-- 2. Productos
CREATE TABLE IF NOT EXISTS products (
    id                  VARCHAR(120)  PRIMARY KEY,           -- ej: "limpido-clorox-x-1000ml" o UUID
    name                VARCHAR(200)  NOT NULL,
    name_key            VARCHAR(200)  NOT NULL UNIQUE,       -- normalizado para búsquedas/duplicados
    aliases             TEXT[]        NOT NULL DEFAULT '{}', -- nombres alternos
    default_unit        VARCHAR(40)   NOT NULL DEFAULT 'unidad',

    -- Precios (NUMERIC para evitar errores de redondeo con FLOAT)
    last_price          NUMERIC(14,2) NOT NULL DEFAULT 0,
    cost_price          NUMERIC(14,2) NULL,
    sale_price          NUMERIC(14,2) NULL,
    min_price           NUMERIC(14,2) NULL,
    max_price           NUMERIC(14,2) NULL,

    -- Inventario y seguimiento
    stock               INTEGER       NULL,                  -- NULL si no maneja stock
    barcode             VARCHAR(80)   NULL,
    times_scanned       INTEGER       NOT NULL DEFAULT 1,
    total_units_tracked INTEGER       NOT NULL DEFAULT 1,
    last_supplier       VARCHAR(160)  NULL,
    notes               TEXT          NULL,

    -- Relación con categoría (si borras la categoría, el producto queda sin categoría)
    category_id         VARCHAR(120)  NULL REFERENCES product_categories(id)
                                      ON DELETE SET NULL
                                      ON UPDATE CASCADE,

    last_seen_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ   NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode     ON products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_name_key    ON products(name_key);
CREATE INDEX IF NOT EXISTS idx_products_updated_at  ON products(updated_at);
CREATE INDEX IF NOT EXISTS idx_categories_updated_at ON product_categories(updated_at);
`;
  }

  return `-- Migración inicial PostgreSQL Multi-negocio / SaaS (V1__init.sql)
-- Incluye store_id UUID NOT NULL y UNIQUE (store_id, name_key)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Categorías de productos
CREATE TABLE IF NOT EXISTS product_categories (
    id            VARCHAR(120) PRIMARY KEY,
    store_id      UUID         NOT NULL,
    name          VARCHAR(120) NOT NULL,
    name_key      VARCHAR(120) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at    TIMESTAMPTZ  NULL,
    CONSTRAINT uq_product_categories_store_name_key UNIQUE (store_id, name_key)
);

-- 2. Productos
CREATE TABLE IF NOT EXISTS products (
    id                  VARCHAR(120)  PRIMARY KEY,
    store_id            UUID          NOT NULL,
    name                VARCHAR(200)  NOT NULL,
    name_key            VARCHAR(200)  NOT NULL,
    aliases             TEXT[]        NOT NULL DEFAULT '{}',
    default_unit        VARCHAR(40)   NOT NULL DEFAULT 'unidad',

    -- Precios (NUMERIC para evitar errores de redondeo con FLOAT)
    last_price          NUMERIC(14,2) NOT NULL DEFAULT 0,
    cost_price          NUMERIC(14,2) NULL,
    sale_price          NUMERIC(14,2) NULL,
    min_price           NUMERIC(14,2) NULL,
    max_price           NUMERIC(14,2) NULL,

    -- Inventario y seguimiento
    stock               INTEGER       NULL,
    barcode             VARCHAR(80)   NULL,
    times_scanned       INTEGER       NOT NULL DEFAULT 1,
    total_units_tracked INTEGER       NOT NULL DEFAULT 1,
    last_supplier       VARCHAR(160)  NULL,
    notes               TEXT          NULL,

    -- Relación con categoría
    category_id         VARCHAR(120)  NULL REFERENCES product_categories(id)
                                      ON DELETE SET NULL
                                      ON UPDATE CASCADE,

    last_seen_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMPTZ   NULL,
    CONSTRAINT uq_products_store_name_key UNIQUE (store_id, name_key)
);

CREATE INDEX IF NOT EXISTS idx_categories_store_updated ON product_categories(store_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_products_store_updated   ON products(store_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_products_category_id     ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode         ON products(store_id, barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_name_key        ON products(store_id, name_key);
`;
}

export const DOCKER_COMPOSE_YML = `services:
  postgres:
    image: postgres:16-alpine
    container_name: catalogo-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: \${POSTGRES_DB:-catalogo}
      POSTGRES_USER: \${POSTGRES_USER:-catalogo_user}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-catalogo_secret}
    ports:
      - "5432:5432"
    volumes:
      - catalogo_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-catalogo_user} -d \${POSTGRES_DB:-catalogo}"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  catalogo_pgdata:
`;

export const ENV_EXAMPLE = `# PostgreSQL
POSTGRES_DB=catalogo
POSTGRES_USER=catalogo_user
POSTGRES_PASSWORD=catalogo_secret
DB_URL=jdbc:postgresql://localhost:5432/catalogo
DB_USER=catalogo_user
DB_PASSWORD=catalogo_secret
DB_POOL_SIZE=10

# Servidor HTTP
PORT=8080
`;

export const SEED_SQL = (multiTenant: boolean): string =>
  multiTenant
    ? `-- Datos de prueba opcionales (Multi-negocio)
INSERT INTO product_categories (id, store_id, name, name_key)
VALUES
  ('cat-bebidas', '11111111-1111-1111-1111-111111111111', 'Bebidas', 'bebidas'),
  ('cat-aseo', '11111111-1111-1111-1111-111111111111', 'Aseo del Hogar', 'aseo del hogar')
ON CONFLICT (id) DO NOTHING;

INSERT INTO products (
  id, store_id, name, name_key, aliases, default_unit,
  last_price, cost_price, sale_price, min_price, max_price,
  stock, barcode, times_scanned, total_units_tracked, last_supplier, notes, category_id
) VALUES (
  'coca-cola-1-5l', '11111111-1111-1111-1111-111111111111',
  'Coca-Cola 1.5L', 'coca-cola 1.5l',
  ARRAY['Coca Cola 1.5', 'Coca-Cola 1.5L'], 'unidad',
  4500.00, 4500.00, 6000.00, 4300.00, 4600.00,
  24, '7702535011234', 3, 18, 'Merco Ya', 'Retornable', 'cat-bebidas'
) ON CONFLICT (id) DO NOTHING;`
    : `-- Datos de prueba opcionales
INSERT INTO product_categories (id, name, name_key)
VALUES
  ('cat-bebidas', 'Bebidas', 'bebidas'),
  ('cat-aseo', 'Aseo del Hogar', 'aseo del hogar')
ON CONFLICT (id) DO NOTHING;

INSERT INTO products (
  id, name, name_key, aliases, default_unit,
  last_price, cost_price, sale_price, min_price, max_price,
  stock, barcode, times_scanned, total_units_tracked, last_supplier, notes, category_id
) VALUES (
  'coca-cola-1-5l',
  'Coca-Cola 1.5L', 'coca-cola 1.5l',
  ARRAY['Coca Cola 1.5', 'Coca-Cola 1.5L'], 'unidad',
  4500.00, 4500.00, 6000.00, 4300.00, 4600.00,
  24, '7702535011234', 3, 18, 'Merco Ya', 'Retornable', 'cat-bebidas'
) ON CONFLICT (id) DO NOTHING;`;
