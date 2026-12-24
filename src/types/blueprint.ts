export type Framework = 'ktor' | 'spring';

export type ViewTab = 'code' | 'schema' | 'api' | 'deploy';

export type FileLanguage =
  | 'kotlin'
  | 'sql'
  | 'yaml'
  | 'hocon'
  | 'json'
  | 'bash'
  | 'dockerfile'
  | 'xml'
  | 'properties'
  | 'markdown';

export interface ProjectFile {
  path: string;
  folder: string;
  name: string;
  language: FileLanguage;
  summary: string;
  content: string;
}

export interface CategoryRecord {
  id: string;
  storeId?: string;
  name: string;
  nameKey: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ProductRecord {
  id: string;
  storeId?: string;
  name: string;
  nameKey: string;
  aliases: string[];
  defaultUnit: string;
  lastPrice: string;
  costPrice: string | null;
  salePrice: string | null;
  minPrice: string | null;
  maxPrice: string | null;
  stock: number | null;
  barcode: string | null;
  timesScanned: number;
  totalUnitsTracked: number;
  lastSupplier: string | null;
  notes: string | null;
  categoryId: string | null;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CategoryDto {
  id: string;
  storeId?: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface ProductDto {
  id: string;
  storeId?: string;
  name: string;
  aliases: string[];
  defaultUnit: string;
  lastPrice: number;
  costPrice: number | null;
  salePrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  timesScanned: number;
  totalUnitsTracked: number;
  lastSupplier: string | null;
  categoryId: string | null;
  category: string | null;
  notes: string | null;
  stock: number | null;
  barcode: string | null;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface SyncResponseDto {
  serverTime: string;
  since: string | null;
  categories: CategoryDto[];
  products: ProductDto[];
}

export interface SimulatorDb {
  categories: CategoryRecord[];
  products: ProductRecord[];
}
