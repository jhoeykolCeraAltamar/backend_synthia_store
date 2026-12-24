-- Datos de prueba opcionales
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
) ON CONFLICT (id) DO NOTHING;