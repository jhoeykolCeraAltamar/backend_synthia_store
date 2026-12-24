import { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { buildInitSql } from '../data/sqlTemplates';
import { highlightLine } from '../utils/syntaxHighlight';
import type { Framework } from '../types/blueprint';

interface SchemaViewProps {
  multiTenant: boolean;
  framework: Framework;
  onOpenFile: (path: string) => void;
}

interface ColumnSpec {
  name: string;
  type: string;
  constraint: string;
  note: string;
}

export function SchemaView({ multiTenant, framework, onOpenFile }: SchemaViewProps) {
  const [copiedSql, setCopiedSql] = useState(false);
  const sql = buildInitSql(multiTenant);

  const categoryColumns: ColumnSpec[] = [
    { name: 'id', type: 'VARCHAR(120)', constraint: 'PK', note: 'ej: "cat-bebidas" o UUID' },
    ...(multiTenant
      ? [{ name: 'store_id', type: 'UUID', constraint: 'NOT NULL', note: 'Aislamiento por negocio' }]
      : []),
    { name: 'name', type: 'VARCHAR(120)', constraint: 'NOT NULL', note: 'ej: "Bebidas"' },
    {
      name: 'name_key',
      type: 'VARCHAR(120)',
      constraint: multiTenant ? 'UNIQUE (store_id, name_key)' : 'UNIQUE NOT NULL',
      note: 'Normalizado sin tildes ni espacios dobles',
    },
    { name: 'created_at', type: 'TIMESTAMPTZ', constraint: 'NOT NULL DEFAULT NOW()', note: 'Creación' },
    { name: 'updated_at', type: 'TIMESTAMPTZ', constraint: 'NOT NULL DEFAULT NOW()', note: 'Delta sync' },
    { name: 'deleted_at', type: 'TIMESTAMPTZ', constraint: 'NULL', note: 'Soft delete offline-first' },
  ];

  const productColumns: ColumnSpec[] = [
    { name: 'id', type: 'VARCHAR(120)', constraint: 'PK', note: 'Slug o UUID' },
    ...(multiTenant
      ? [{ name: 'store_id', type: 'UUID', constraint: 'NOT NULL', note: 'Aislamiento por negocio' }]
      : []),
    { name: 'name', type: 'VARCHAR(200)', constraint: 'NOT NULL', note: 'Nombre visible' },
    {
      name: 'name_key',
      type: 'VARCHAR(200)',
      constraint: multiTenant ? 'UNIQUE (store_id, name_key)' : 'UNIQUE NOT NULL',
      note: 'Búsqueda y anti-duplicados',
    },
    { name: 'aliases', type: 'TEXT[]', constraint: "NOT NULL DEFAULT '{}'", note: 'Nombres alternos' },
    { name: 'default_unit', type: 'VARCHAR(40)', constraint: "DEFAULT 'unidad'", note: 'Unidad base' },
    { name: 'last_price', type: 'NUMERIC(14,2)', constraint: 'NOT NULL DEFAULT 0', note: 'BigDecimal exacto' },
    { name: 'cost_price', type: 'NUMERIC(14,2)', constraint: 'NULL', note: 'Costo de compra' },
    { name: 'sale_price', type: 'NUMERIC(14,2)', constraint: 'NULL', note: 'Precio de venta' },
    { name: 'min_price / max_price', type: 'NUMERIC(14,2)', constraint: 'NULL', note: 'Histórico' },
    { name: 'stock', type: 'INTEGER', constraint: 'NULL', note: 'NULL si no controla stock' },
    { name: 'barcode', type: 'VARCHAR(80)', constraint: 'INDEX (WHERE NOT NULL)', note: 'EAN / SKU' },
    { name: 'times_scanned', type: 'INTEGER', constraint: 'NOT NULL DEFAULT 1', note: 'Conteo de escaneos' },
    { name: 'total_units_tracked', type: 'INTEGER', constraint: 'NOT NULL DEFAULT 1', note: 'Acumulado' },
    { name: 'last_supplier', type: 'VARCHAR(160)', constraint: 'NULL', note: 'Último proveedor' },
    {
      name: 'category_id',
      type: 'VARCHAR(120)',
      constraint: 'FK SET NULL / CASCADE',
      note: 'product_categories(id)',
    },
    { name: 'last_seen_at', type: 'TIMESTAMPTZ', constraint: 'NOT NULL DEFAULT NOW()', note: 'Último registro' },
    { name: 'updated_at', type: 'TIMESTAMPTZ', constraint: 'INDEX · NOT NULL', note: 'Delta sync' },
    { name: 'deleted_at', type: 'TIMESTAMPTZ', constraint: 'NULL', note: 'Soft delete' },
  ];

  const rules = [
    {
      num: '01',
      title: 'Evitar duplicados con name_key',
      detail: 'Normaliza minúsculas, elimina tildes (NFD) y colapsa espacios dobles en el servidor. PostgreSQL refuerza la restricción con UNIQUE y responde 409 Conflict.',
      file: 'src/main/kotlin/com/catalogo/util/TextNormalizer.kt',
    },
    {
      num: '02',
      title: 'Renombrar categoría sin tocar productos',
      detail: 'Actualizar product_categories.name propaga el cambio automáticamente; GET /api/products realiza LEFT JOIN para devolver "category": c.name.',
      file:
        framework === 'ktor'
          ? 'src/main/kotlin/com/catalogo/repository/ProductRepository.kt'
          : 'src/main/kotlin/com/catalogo/repository/Repositories.kt',
    },
    {
      num: '03',
      title: 'Eliminar categoría dejando category_id = NULL',
      detail: 'En la misma transacción, desvincula los productos (category_id = NULL, actualiza updated_at) y marca deleted_at en la categoría para que el móvil no la recree.',
      file:
        framework === 'ktor'
          ? 'src/main/kotlin/com/catalogo/repository/CategoryRepository.kt'
          : 'src/main/kotlin/com/catalogo/service/CatalogService.kt',
    },
    {
      num: '04',
      title: 'Sincronización offline-first delta',
      detail: 'GET /api/sync?since=<timestamp> consulta registros con updated_at > since, incluyendo los que tienen deleted_at no nulo.',
      file:
        framework === 'ktor'
          ? 'src/main/kotlin/com/catalogo/routes/CatalogRoutes.kt'
          : 'src/main/kotlin/com/catalogo/controller/CatalogController.kt',
    },
    {
      num: '05',
      title: 'Precisión monetaria NUMERIC(14,2)',
      detail: 'Precios almacenados en PostgreSQL como NUMERIC(14,2) y manipulados en Kotlin exclusivamente con java.math.BigDecimal.',
      file:
        framework === 'ktor'
          ? 'src/main/kotlin/com/catalogo/util/BigDecimalSerializer.kt'
          : 'src/main/kotlin/com/catalogo/entity/ProductEntity.kt',
    },
  ];

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Diagrama relacional y tablas */}
      <section className="grid grid-cols-1 xl:grid-cols-[1fr_auto_1.25fr] gap-4 items-stretch">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 font-mono">product_categories</h2>
            <span className="text-xs text-slate-500 tabular-nums">{categoryColumns.length} columnas</span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 px-4 font-medium">Columna</th>
                  <th className="py-2 px-3 font-medium">Tipo</th>
                  <th className="py-2 px-4 font-medium">Regla</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categoryColumns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {col.name}
                    </td>
                    <td className="py-2 px-3 font-mono text-indigo-700 whitespace-nowrap">{col.type}</td>
                    <td className="py-2 px-4 text-slate-600">{col.constraint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="hidden xl:flex flex-col items-center justify-center px-2 text-center gap-1.5 text-slate-500">
          <span className="text-xs font-mono text-slate-700">1 : N</span>
          <ArrowRight className="w-5 h-5 text-indigo-600" />
          <span className="text-[11px] leading-snug max-w-[112px]">
            ON DELETE SET NULL · ON UPDATE CASCADE
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 font-mono">products</h2>
            <span className="text-xs text-slate-500 tabular-nums">{productColumns.length} columnas</span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 px-4 font-medium">Columna</th>
                  <th className="py-2 px-3 font-medium">Tipo</th>
                  <th className="py-2 px-4 font-medium">Regla</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productColumns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {col.name}
                    </td>
                    <td className="py-2 px-3 font-mono text-indigo-700 whitespace-nowrap">{col.type}</td>
                    <td className="py-2 px-4 text-slate-600">{col.constraint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Reglas clave implementadas en el backend */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h2 className="text-base font-semibold text-slate-900">
            Reglas de negocio implementadas en Kotlin
          </h2>
          <span className="text-xs text-slate-500">
            {framework === 'ktor' ? 'Ktor 3 + Exposed' : 'Spring Boot 3.4 + JPA'} ·{' '}
            {multiTenant ? 'Modo multi-negocio (store_id)' : 'Modo tienda única'}
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {rules.map((rule) => (
            <div
              key={rule.num}
              className="px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
            >
              <div className="min-w-0 max-w-3xl">
                <h3 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-indigo-600 mr-2 tabular-nums">{rule.num}.</span>
                  {rule.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{rule.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenFile(rule.file)}
                className="text-xs font-mono text-indigo-600 hover:text-indigo-800 hover:underline whitespace-nowrap shrink-0 text-left cursor-pointer"
              >
                Ver {rule.file.split('/').pop()} →
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Migración SQL completa */}
      <section className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="text-xs font-mono text-slate-200">
            src/main/resources/db/migration/V1__init.sql
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedSql ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-300" />
                <span>Copiar SQL</span>
              </>
            )}
          </button>
        </div>
        <div className="p-4 overflow-x-auto code-scroll-dark">
          <pre className="font-mono text-[12.5px] leading-relaxed m-0">
            <code>
              {sql.split('\n').map((line, i) => (
                <div key={i} className="flex">
                  <span
                    className="w-9 shrink-0 pr-3 text-right select-none text-slate-600 tabular-nums"
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <span className="whitespace-pre text-slate-100">{highlightLine(line, 'sql')}</span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </section>
    </div>
  );
}
