-- Migración inicial PostgreSQL (V1__init.sql)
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
