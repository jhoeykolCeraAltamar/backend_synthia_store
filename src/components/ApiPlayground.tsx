import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Play, RotateCcw } from 'lucide-react';
import type { CategoryDto, CategoryRecord, ProductDto, ProductRecord, SimulatorDb } from '../types/blueprint';
import { highlightLine } from '../utils/syntaxHighlight';

interface ApiPlaygroundProps {
  multiTenant: boolean;
}

type EndpointId =
  | 'list-categories'
  | 'create-category'
  | 'update-category'
  | 'delete-category'
  | 'list-products'
  | 'create-product'
  | 'update-product'
  | 'delete-product'
  | 'sync';

interface EndpointDef {
  id: EndpointId;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  label: string;
  defaultPathParam?: string;
  defaultBody?: string;
  defaultSince?: string;
}

const STORAGE_KEY = 'catalogo-kotlin-api-sim-v1';
const DEMO_STORE_ID = '11111111-1111-1111-1111-111111111111';

function normalizeNameKey(input: string): string {
  return input
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function toSlugId(input: string): string {
  const slug = normalizeNameKey(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `id-${Date.now()}`;
}

function toDecimalString(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return num.toFixed(2);
}

function createInitialDb(): SimulatorDb {
  return {
    categories: [
      {
        id: 'cat-bebidas',
        storeId: DEMO_STORE_ID,
        name: 'Bebidas',
        nameKey: 'bebidas',
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:00:00.000Z',
        deletedAt: null,
      },
      {
        id: 'cat-aseo',
        storeId: DEMO_STORE_ID,
        name: 'Aseo del Hogar',
        nameKey: 'aseo del hogar',
        createdAt: '2026-12-20T10:05:00.000Z',
        updatedAt: '2026-12-20T10:05:00.000Z',
        deletedAt: null,
      },
    ],
    products: [
      {
        id: 'coca-cola-1-5l',
        storeId: DEMO_STORE_ID,
        name: 'Coca-Cola 1.5L',
        nameKey: 'coca-cola 1.5l',
        aliases: ['Coca Cola 1.5', 'Coca-Cola 1.5L'],
        defaultUnit: 'unidad',
        lastPrice: '4500.00',
        costPrice: '4500.00',
        salePrice: '6000.00',
        minPrice: '4300.00',
        maxPrice: '4600.00',
        stock: 24,
        barcode: '7702535011234',
        timesScanned: 3,
        totalUnitsTracked: 18,
        lastSupplier: 'Merco Ya',
        notes: 'Retornable',
        categoryId: 'cat-bebidas',
        lastSeenAt: '2026-12-24T08:35:00.000Z',
        createdAt: '2026-12-20T10:15:00.000Z',
        updatedAt: '2026-12-24T08:35:00.000Z',
        deletedAt: null,
      },
      {
        id: 'limpido-clorox-x-1000ml',
        storeId: DEMO_STORE_ID,
        name: 'Límpido Clorox x 1000ml',
        nameKey: 'limpido clorox x 1000ml',
        aliases: ['Clorox 1L', 'Límpido 1000ml'],
        defaultUnit: 'botella',
        lastPrice: '7200.00',
        costPrice: '6800.00',
        salePrice: '9200.00',
        minPrice: '6500.00',
        maxPrice: '7400.00',
        stock: 15,
        barcode: '7702133004567',
        timesScanned: 2,
        totalUnitsTracked: 12,
        lastSupplier: 'Distribuidora Central',
        notes: 'Presentación tradicional',
        categoryId: 'cat-aseo',
        lastSeenAt: '2026-12-23T16:10:00.000Z',
        createdAt: '2026-12-21T09:00:00.000Z',
        updatedAt: '2026-12-23T16:10:00.000Z',
        deletedAt: null,
      },
    ],
  };
}

const ENDPOINTS: EndpointDef[] = [
  { id: 'list-categories', method: 'GET', path: '/api/categories', label: 'Listar categorías' },
  {
    id: 'create-category',
    method: 'POST',
    path: '/api/categories',
    label: 'Crear categoría',
    defaultBody: JSON.stringify({ id: 'cat-lacteos', name: 'Lácteos y Huevos' }, null, 2),
  },
  {
    id: 'update-category',
    method: 'PUT',
    path: '/api/categories/{id}',
    label: 'Renombrar categoría',
    defaultPathParam: 'cat-bebidas',
    defaultBody: JSON.stringify({ name: 'Bebidas y Refrescos' }, null, 2),
  },
  {
    id: 'delete-category',
    method: 'DELETE',
    path: '/api/categories/{id}',
    label: 'Eliminar categoría',
    defaultPathParam: 'cat-aseo',
  },
  { id: 'list-products', method: 'GET', path: '/api/products', label: 'Listar productos (JOIN)' },
  {
    id: 'create-product',
    method: 'POST',
    path: '/api/products',
    label: 'Crear producto',
    defaultBody: JSON.stringify(
      {
        id: 'agua-cristal-600ml',
        name: 'Agua Cristal 600ml',
        aliases: ['Agua 600', 'Cristal sin gas'],
        defaultUnit: 'unidad',
        lastPrice: 1800.0,
        costPrice: 1800.0,
        salePrice: 2500.0,
        minPrice: 1700.0,
        maxPrice: 1900.0,
        timesScanned: 1,
        totalUnitsTracked: 24,
        lastSupplier: 'Merco Ya',
        categoryId: 'cat-bebidas',
        notes: 'Sin gas',
        stock: 36,
        barcode: '7702535099887',
      },
      null,
      2
    ),
  },
  {
    id: 'update-product',
    method: 'PUT',
    path: '/api/products/{id}',
    label: 'Actualizar producto',
    defaultPathParam: 'coca-cola-1-5l',
    defaultBody: JSON.stringify(
      {
        name: 'Coca-Cola 1.5L',
        aliases: ['Coca Cola 1.5', 'Coca-Cola 1.5L'],
        defaultUnit: 'unidad',
        lastPrice: 4650.0,
        costPrice: 4650.0,
        salePrice: 6200.0,
        minPrice: 4300.0,
        maxPrice: 4650.0,
        timesScanned: 4,
        totalUnitsTracked: 24,
        lastSupplier: 'Merco Ya',
        categoryId: 'cat-bebidas',
        notes: 'Retornable — precio actualizado',
        stock: 30,
        barcode: '7702535011234',
      },
      null,
      2
    ),
  },
  {
    id: 'delete-product',
    method: 'DELETE',
    path: '/api/products/{id}',
    label: 'Eliminar producto',
    defaultPathParam: 'limpido-clorox-x-1000ml',
  },
  {
    id: 'sync',
    method: 'GET',
    path: '/api/sync?since={ts}',
    label: 'Sync delta offline',
    defaultSince: '2026-12-22T00:00:00.000Z',
  },
];

function methodColor(method: EndpointDef['method']): string {
  switch (method) {
    case 'GET':
      return 'text-emerald-700';
    case 'POST':
      return 'text-indigo-700';
    case 'PUT':
      return 'text-amber-700';
    case 'DELETE':
      return 'text-rose-700';
  }
}

export function ApiPlayground({ multiTenant }: ApiPlaygroundProps) {
  const [db, setDb] = useState<SimulatorDb>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved) as SimulatorDb;
    } catch {
      // Ignore corrupt storage
    }
    return createInitialDb();
  });

  const [selectedId, setSelectedId] = useState<EndpointId>('list-products');
  const [pathParam, setPathParam] = useState('cat-bebidas');
  const [sinceParam, setSinceParam] = useState('2026-12-22T00:00:00.000Z');
  const [requestBody, setRequestBody] = useState('');
  const [responseStatus, setResponseStatus] = useState<number>(200);
  const [responseJson, setResponseJson] = useState<string>('');
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [dbTab, setDbTab] = useState<'products' | 'categories'>('products');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota issues
    }
  }, [db]);

  const activeEndpoint = useMemo(
    () => ENDPOINTS.find((e) => e.id === selectedId) ?? ENDPOINTS[0],
    [selectedId]
  );

  const mapCategoryDto = (c: CategoryRecord): CategoryDto => ({
    id: c.id,
    ...(multiTenant ? { storeId: c.storeId ?? DEMO_STORE_ID } : {}),
    name: c.name,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    ...(c.deletedAt ? { deletedAt: c.deletedAt } : {}),
  });

  const mapProductDto = (p: ProductRecord, categories: CategoryRecord[]): ProductDto => {
    const cat = p.categoryId ? categories.find((c) => c.id === p.categoryId && !c.deletedAt) : undefined;
    return {
      id: p.id,
      ...(multiTenant ? { storeId: p.storeId ?? DEMO_STORE_ID } : {}),
      name: p.name,
      aliases: p.aliases,
      defaultUnit: p.defaultUnit,
      lastPrice: Number(p.lastPrice),
      costPrice: p.costPrice === null ? null : Number(p.costPrice),
      salePrice: p.salePrice === null ? null : Number(p.salePrice),
      minPrice: p.minPrice === null ? null : Number(p.minPrice),
      maxPrice: p.maxPrice === null ? null : Number(p.maxPrice),
      timesScanned: p.timesScanned,
      totalUnitsTracked: p.totalUnitsTracked,
      lastSupplier: p.lastSupplier,
      categoryId: p.categoryId,
      category: cat ? cat.name : null,
      notes: p.notes,
      stock: p.stock,
      barcode: p.barcode,
      lastSeenAt: p.lastSeenAt,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      ...(p.deletedAt ? { deletedAt: p.deletedAt } : {}),
    };
  };

  useEffect(() => {
    if (!responseJson) {
      const initialList = db.products
        .filter((p) => !p.deletedAt)
        .map((p) => mapProductDto(p, db.categories));
      setResponseStatus(200);
      setResponseJson(JSON.stringify(initialList, null, 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectEndpoint = (endpoint: EndpointDef) => {
    setSelectedId(endpoint.id);
    if (endpoint.defaultPathParam) setPathParam(endpoint.defaultPathParam);
    if (endpoint.defaultSince) setSinceParam(endpoint.defaultSince);
    setRequestBody(endpoint.defaultBody ?? '');
  };

  const executeRequest = (override?: {
    id?: EndpointId;
    param?: string;
    body?: string;
    since?: string;
  }) => {
    const targetId = override?.id ?? selectedId;
    const param = (override?.param ?? pathParam).trim();
    const rawBody = override?.body ?? requestBody;
    const since = (override?.since ?? sinceParam).trim();
    const now = new Date().toISOString();

    if (targetId === 'list-categories') {
      const list = db.categories.filter((c) => !c.deletedAt).map(mapCategoryDto);
      setResponseStatus(200);
      setResponseJson(JSON.stringify(list, null, 2));
      return;
    }

    if (targetId === 'list-products') {
      const list = db.products
        .filter((p) => !p.deletedAt)
        .map((p) => mapProductDto(p, db.categories));
      setResponseStatus(200);
      setResponseJson(JSON.stringify(list, null, 2));
      return;
    }

    if (targetId === 'sync') {
      let sinceMs = 0;
      if (since) {
        const parsed = Date.parse(since);
        if (Number.isNaN(parsed)) {
          setResponseStatus(400);
          setResponseJson(
            JSON.stringify(
              { code: 'BAD_REQUEST', message: "Parámetro 'since' inválido; usa formato ISO-8601" },
              null,
              2
            )
          );
          return;
        }
        sinceMs = parsed;
      }
      const changedCategories = db.categories
        .filter((c) => !since || Date.parse(c.updatedAt) > sinceMs)
        .map(mapCategoryDto);
      const changedProducts = db.products
        .filter((p) => !since || Date.parse(p.updatedAt) > sinceMs)
        .map((p) => mapProductDto(p, db.categories));
      setResponseStatus(200);
      setResponseJson(
        JSON.stringify(
          {
            serverTime: now,
            since: since || null,
            categories: changedCategories,
            products: changedProducts,
          },
          null,
          2
        )
      );
      return;
    }

    if (targetId === 'delete-category') {
      const target = db.categories.find((c) => c.id === param);
      if (!target) {
        setResponseStatus(404);
        setResponseJson(
          JSON.stringify({ code: 'NOT_FOUND', message: `Categoría '${param}' no encontrada` }, null, 2)
        );
        return;
      }
      const updatedCat: CategoryRecord = { ...target, deletedAt: now, updatedAt: now };
      const nextDb: SimulatorDb = {
        categories: db.categories.map((c) => (c.id === param ? updatedCat : c)),
        products: db.products.map((p) =>
          p.categoryId === param ? { ...p, categoryId: null, updatedAt: now } : p
        ),
      };
      setDb(nextDb);
      setResponseStatus(200);
      setResponseJson(JSON.stringify(mapCategoryDto(updatedCat), null, 2));
      return;
    }

    if (targetId === 'delete-product') {
      const target = db.products.find((p) => p.id === param);
      if (!target) {
        setResponseStatus(404);
        setResponseJson(
          JSON.stringify({ code: 'NOT_FOUND', message: `Producto '${param}' no encontrado` }, null, 2)
        );
        return;
      }
      const updatedProd: ProductRecord = { ...target, deletedAt: now, updatedAt: now };
      const nextDb: SimulatorDb = {
        ...db,
        products: db.products.map((p) => (p.id === param ? updatedProd : p)),
      };
      setDb(nextDb);
      setResponseStatus(200);
      setResponseJson(JSON.stringify(mapProductDto(updatedProd, nextDb.categories), null, 2));
      return;
    }

    // Parse JSON for POST/PUT
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody || '{}') as Record<string, unknown>;
    } catch {
      setResponseStatus(400);
      setResponseJson(
        JSON.stringify({ code: 'BAD_REQUEST', message: 'El cuerpo JSON no es válido' }, null, 2)
      );
      return;
    }

    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (!name) {
      setResponseStatus(400);
      setResponseJson(
        JSON.stringify({ code: 'VALIDATION_ERROR', message: 'El campo "name" es obligatorio' }, null, 2)
      );
      return;
    }
    const nameKey = normalizeNameKey(name);

    if (targetId === 'create-category') {
      const duplicate = db.categories.find((c) => !c.deletedAt && c.nameKey === nameKey);
      if (duplicate) {
        setResponseStatus(409);
        setResponseJson(
          JSON.stringify(
            {
              code: 'DUPLICATE_NAME_KEY',
              message: `Ya existe una categoría equivalente: '${duplicate.name}' (name_key='${nameKey}')`,
            },
            null,
            2
          )
        );
        return;
      }
      const id =
        typeof payload.id === 'string' && payload.id.trim()
          ? payload.id.trim()
          : `cat-${toSlugId(name)}`;
      const record: CategoryRecord = {
        id,
        storeId: DEMO_STORE_ID,
        name,
        nameKey,
        createdAt: typeof payload.createdAt === 'string' ? payload.createdAt : now,
        updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : now,
        deletedAt: null,
      };
      const nextDb: SimulatorDb = { ...db, categories: [...db.categories, record] };
      setDb(nextDb);
      setResponseStatus(201);
      setResponseJson(JSON.stringify(mapCategoryDto(record), null, 2));
      return;
    }

    if (targetId === 'update-category') {
      const target = db.categories.find((c) => c.id === param);
      if (!target) {
        setResponseStatus(404);
        setResponseJson(
          JSON.stringify({ code: 'NOT_FOUND', message: `Categoría '${param}' no encontrada` }, null, 2)
        );
        return;
      }
      const conflict = db.categories.find(
        (c) => !c.deletedAt && c.nameKey === nameKey && c.id !== param
      );
      if (conflict) {
        setResponseStatus(409);
        setResponseJson(
          JSON.stringify(
            {
              code: 'DUPLICATE_NAME_KEY',
              message: `Ya existe otra categoría con name_key='${nameKey}' ('${conflict.name}')`,
            },
            null,
            2
          )
        );
        return;
      }
      const updated: CategoryRecord = { ...target, name, nameKey, updatedAt: now, deletedAt: null };
      const nextDb: SimulatorDb = {
        ...db,
        categories: db.categories.map((c) => (c.id === param ? updated : c)),
      };
      setDb(nextDb);
      setResponseStatus(200);
      setResponseJson(JSON.stringify(mapCategoryDto(updated), null, 2));
      return;
    }

    if (targetId === 'create-product') {
      const duplicate = db.products.find((p) => !p.deletedAt && p.nameKey === nameKey);
      if (duplicate) {
        setResponseStatus(409);
        setResponseJson(
          JSON.stringify(
            {
              code: 'DUPLICATE_NAME_KEY',
              message: `Ya existe un producto equivalente: '${duplicate.name}' (name_key='${nameKey}')`,
            },
            null,
            2
          )
        );
        return;
      }
      const id =
        typeof payload.id === 'string' && payload.id.trim()
          ? payload.id.trim()
          : toSlugId(name);
      const record: ProductRecord = {
        id,
        storeId: DEMO_STORE_ID,
        name,
        nameKey,
        aliases: Array.isArray(payload.aliases) ? payload.aliases.map(String) : [],
        defaultUnit: typeof payload.defaultUnit === 'string' ? payload.defaultUnit : 'unidad',
        lastPrice: toDecimalString(payload.lastPrice) ?? '0.00',
        costPrice: toDecimalString(payload.costPrice),
        salePrice: toDecimalString(payload.salePrice),
        minPrice: toDecimalString(payload.minPrice),
        maxPrice: toDecimalString(payload.maxPrice),
        stock: typeof payload.stock === 'number' ? Math.trunc(payload.stock) : null,
        barcode: typeof payload.barcode === 'string' ? payload.barcode : null,
        timesScanned: typeof payload.timesScanned === 'number' ? Math.trunc(payload.timesScanned) : 1,
        totalUnitsTracked:
          typeof payload.totalUnitsTracked === 'number' ? Math.trunc(payload.totalUnitsTracked) : 1,
        lastSupplier: typeof payload.lastSupplier === 'string' ? payload.lastSupplier : null,
        notes: typeof payload.notes === 'string' ? payload.notes : null,
        categoryId:
          typeof payload.categoryId === 'string' && payload.categoryId.trim()
            ? payload.categoryId.trim()
            : null,
        lastSeenAt: typeof payload.lastSeenAt === 'string' ? payload.lastSeenAt : now,
        createdAt: typeof payload.createdAt === 'string' ? payload.createdAt : now,
        updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : now,
        deletedAt: null,
      };
      const nextDb: SimulatorDb = { ...db, products: [...db.products, record] };
      setDb(nextDb);
      setResponseStatus(201);
      setResponseJson(JSON.stringify(mapProductDto(record, nextDb.categories), null, 2));
      return;
    }

    if (targetId === 'update-product') {
      const target = db.products.find((p) => p.id === param);
      if (!target) {
        setResponseStatus(404);
        setResponseJson(
          JSON.stringify({ code: 'NOT_FOUND', message: `Producto '${param}' no encontrado` }, null, 2)
        );
        return;
      }
      const conflict = db.products.find(
        (p) => !p.deletedAt && p.nameKey === nameKey && p.id !== param
      );
      if (conflict) {
        setResponseStatus(409);
        setResponseJson(
          JSON.stringify(
            {
              code: 'DUPLICATE_NAME_KEY',
              message: `Ya existe otro producto con name_key='${nameKey}' ('${conflict.name}')`,
            },
            null,
            2
          )
        );
        return;
      }
      const updated: ProductRecord = {
        ...target,
        name,
        nameKey,
        aliases: Array.isArray(payload.aliases) ? payload.aliases.map(String) : target.aliases,
        defaultUnit:
          typeof payload.defaultUnit === 'string' ? payload.defaultUnit : target.defaultUnit,
        lastPrice: toDecimalString(payload.lastPrice) ?? target.lastPrice,
        costPrice: 'costPrice' in payload ? toDecimalString(payload.costPrice) : target.costPrice,
        salePrice: 'salePrice' in payload ? toDecimalString(payload.salePrice) : target.salePrice,
        minPrice: 'minPrice' in payload ? toDecimalString(payload.minPrice) : target.minPrice,
        maxPrice: 'maxPrice' in payload ? toDecimalString(payload.maxPrice) : target.maxPrice,
        stock:
          'stock' in payload
            ? typeof payload.stock === 'number'
              ? Math.trunc(payload.stock)
              : null
            : target.stock,
        barcode:
          'barcode' in payload
            ? typeof payload.barcode === 'string'
              ? payload.barcode
              : null
            : target.barcode,
        timesScanned:
          typeof payload.timesScanned === 'number'
            ? Math.trunc(payload.timesScanned)
            : target.timesScanned,
        totalUnitsTracked:
          typeof payload.totalUnitsTracked === 'number'
            ? Math.trunc(payload.totalUnitsTracked)
            : target.totalUnitsTracked,
        lastSupplier:
          'lastSupplier' in payload
            ? typeof payload.lastSupplier === 'string'
              ? payload.lastSupplier
              : null
            : target.lastSupplier,
        notes:
          'notes' in payload
            ? typeof payload.notes === 'string'
              ? payload.notes
              : null
            : target.notes,
        categoryId:
          'categoryId' in payload
            ? typeof payload.categoryId === 'string' && payload.categoryId.trim()
              ? payload.categoryId.trim()
              : null
            : target.categoryId,
        lastSeenAt: typeof payload.lastSeenAt === 'string' ? payload.lastSeenAt : now,
        updatedAt: now,
        deletedAt: null,
      };
      const nextDb: SimulatorDb = {
        ...db,
        products: db.products.map((p) => (p.id === param ? updated : p)),
      };
      setDb(nextDb);
      setResponseStatus(200);
      setResponseJson(JSON.stringify(mapProductDto(updated, nextDb.categories), null, 2));
    }
  };

  const resetDb = () => {
    const fresh = createInitialDb();
    setDb(fresh);
    setResponseStatus(200);
    setResponseJson(
      JSON.stringify(
        fresh.products.map((p) => mapProductDto(p, fresh.categories)),
        null,
        2
      )
    );
  };

  const resolvedPath = useMemo(() => {
    if (activeEndpoint.path.includes('{id}')) {
      return activeEndpoint.path.replace('{id}', pathParam || 'id');
    }
    if (activeEndpoint.id === 'sync') {
      return `/api/sync${sinceParam ? `?since=${encodeURIComponent(sinceParam)}` : ''}`;
    }
    return activeEndpoint.path;
  }, [activeEndpoint, pathParam, sinceParam]);

  const curlCommand = useMemo(() => {
    const parts = [`curl -X ${activeEndpoint.method} "http://localhost:8080${resolvedPath}"`];
    if (multiTenant) {
      parts.push(`  -H "X-Store-Id: ${DEMO_STORE_ID}"`);
    }
    if (activeEndpoint.method === 'POST' || activeEndpoint.method === 'PUT') {
      parts.push(`  -H "Content-Type: application/json"`);
      parts.push(`  -d '${requestBody.replace(/\n\s*/g, ' ')}'`);
    }
    return parts.join(' \\\n');
  }, [activeEndpoint, resolvedPath, multiTenant, requestBody]);

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curlCommand);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const statusTextClass =
    responseStatus >= 400
      ? 'text-rose-400'
      : responseStatus === 201
      ? 'text-indigo-300'
      : 'text-emerald-400';

  const statusLabel =
    responseStatus === 200
      ? '200 OK'
      : responseStatus === 201
      ? '201 Created'
      : responseStatus === 400
      ? '400 Bad Request'
      : responseStatus === 404
      ? '404 Not Found'
      : '409 Conflict';

  return (
    <div className="space-y-6">
      {/* Quick scenario triggers */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium mr-1">Escenarios rápidos:</span>
          <button
            type="button"
            onClick={() => {
              const dupBody = JSON.stringify({ name: '  Bébidas  ' }, null, 2);
              setSelectedId('create-category');
              setRequestBody(dupBody);
              executeRequest({ id: 'create-category', body: dupBody });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Probar duplicado ("Bébidas")
          </button>
          <button
            type="button"
            onClick={() => {
              const renameBody = JSON.stringify({ name: 'Bebidas y Refrescos' }, null, 2);
              setSelectedId('update-category');
              setPathParam('cat-bebidas');
              setRequestBody(renameBody);
              executeRequest({ id: 'update-category', param: 'cat-bebidas', body: renameBody });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Renombrar "Bebidas"
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedId('delete-category');
              setPathParam('cat-aseo');
              executeRequest({ id: 'delete-category', param: 'cat-aseo' });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Borrar "Aseo" (FK → NULL)
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedId('sync');
              executeRequest({ id: 'sync', since: sinceParam });
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Ejecutar /api/sync
          </button>
        </div>

        <button
          type="button"
          onClick={resetDb}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restablecer datos</span>
        </button>
      </div>

      {/* Main Simulator Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-4 items-stretch">
        {/* Endpoints List */}
        <aside className="bg-white border border-slate-200 rounded-xl p-2 space-y-0.5">
          {ENDPOINTS.map((ep) => {
            const isActive = ep.id === selectedId;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => selectEndpoint(ep)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  isActive ? 'bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <span className={`font-mono text-[11px] font-semibold w-12 shrink-0 ${methodColor(ep.method)}`}>
                  {ep.method}
                </span>
                <div className="min-w-0">
                  <div className={`text-xs font-medium truncate ${isActive ? 'text-indigo-800' : 'text-slate-900'}`}>
                    {ep.label}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">{ep.path}</div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Request & Response */}
        <section className="space-y-4 min-w-0">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex-1 flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 min-w-0">
                <span className={`font-mono text-xs font-semibold shrink-0 ${methodColor(activeEndpoint.method)}`}>
                  {activeEndpoint.method}
                </span>
                <span className="font-mono text-xs text-slate-800 truncate">{resolvedPath}</span>
              </div>
              <button
                type="button"
                onClick={() => executeRequest()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Ejecutar</span>
              </button>
            </div>

            {activeEndpoint.path.includes('{id}') && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label htmlFor="path-param-input" className="text-xs font-medium text-slate-600 shrink-0 w-24">
                  Parámetro id:
                </label>
                <input
                  id="path-param-input"
                  type="text"
                  value={pathParam}
                  onChange={(e) => setPathParam(e.target.value)}
                  className="flex-1 px-3 py-1.5 font-mono text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            )}

            {activeEndpoint.id === 'sync' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label htmlFor="since-param-input" className="text-xs font-medium text-slate-600 shrink-0 w-24">
                  since (ISO):
                </label>
                <input
                  id="since-param-input"
                  type="text"
                  value={sinceParam}
                  onChange={(e) => setSinceParam(e.target.value)}
                  placeholder="2026-12-22T00:00:00.000Z"
                  className="flex-1 px-3 py-1.5 font-mono text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            )}

            {(activeEndpoint.method === 'POST' || activeEndpoint.method === 'PUT') && (
              <div>
                <label htmlFor="json-body-input" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Cuerpo JSON de la petición
                </label>
                <textarea
                  id="json-body-input"
                  rows={8}
                  value={requestBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  spellCheck={false}
                  className="w-full p-3 font-mono text-xs leading-relaxed bg-slate-950 text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            )}

            {/* cURL Preview */}
            <div className="border-t border-slate-100 pt-3 flex items-start justify-between gap-3">
              <pre className="font-mono text-[11.5px] text-slate-600 overflow-x-auto m-0 leading-relaxed flex-1">
                {curlCommand}
              </pre>
              <button
                type="button"
                onClick={handleCopyCurl}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
              >
                {copiedCurl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCurl ? 'Copiado' : 'cURL'}</span>
              </button>
            </div>
          </div>

          {/* Response Viewer */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Respuesta simulada</span>
              <span className={`font-mono font-semibold tabular-nums ${statusTextClass}`}>{statusLabel}</span>
            </div>
            <div className="p-4 overflow-auto max-h-[340px] code-scroll-dark">
              <pre className="font-mono text-[12px] leading-relaxed m-0">
                <code>
                  {responseJson.split('\n').map((line, i) => (
                    <div key={i}>{highlightLine(line, 'json')}</div>
                  ))}
                </code>
              </pre>
            </div>
          </div>
        </section>
      </div>

      {/* Live DB State Inspector */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold text-slate-900">Estado local de tablas</h2>
            <span className="text-xs text-slate-500">
              Incluye filas con soft delete para verificar sincronización
            </span>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setDbTab('products')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                dbTab === 'products' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              products ({db.products.length})
            </button>
            <button
              type="button"
              onClick={() => setDbTab('categories')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                dbTab === 'categories' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              product_categories ({db.categories.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {dbTab === 'products' ? (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">id</th>
                  <th className="py-2.5 px-3 font-medium">name / name_key</th>
                  <th className="py-2.5 px-3 font-medium">category_id</th>
                  <th className="py-2.5 px-3 font-medium text-right">last_price</th>
                  <th className="py-2.5 px-3 font-medium text-right">stock</th>
                  <th className="py-2.5 px-4 font-medium">deleted_at</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.products.map((p) => (
                  <tr key={p.id} className={p.deletedAt ? 'bg-rose-50/40 text-slate-500' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">{p.id}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.nameKey}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {p.categoryId ?? 'NULL'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-right tabular-nums text-slate-900">
                      {p.lastPrice}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-right tabular-nums text-slate-700">
                      {p.stock ?? 'NULL'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {p.deletedAt ? p.deletedAt.slice(0, 19) + 'Z' : 'NULL'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">id</th>
                  <th className="py-2.5 px-3 font-medium">name</th>
                  <th className="py-2.5 px-3 font-medium">name_key</th>
                  <th className="py-2.5 px-3 font-medium">updated_at</th>
                  <th className="py-2.5 px-4 font-medium">deleted_at</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.categories.map((c) => (
                  <tr key={c.id} className={c.deletedAt ? 'bg-rose-50/40 text-slate-500' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">{c.id}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{c.nameKey}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {c.updatedAt.slice(0, 19) + 'Z'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {c.deletedAt ? c.deletedAt.slice(0, 19) + 'Z' : 'NULL'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
