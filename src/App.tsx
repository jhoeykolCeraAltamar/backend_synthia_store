import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ApiPlayground } from './components/ApiPlayground';
import { CodeExplorer } from './components/CodeExplorer';
import { DeployGuide } from './components/DeployGuide';
import { SchemaView } from './components/SchemaView';
import { buildKtorProject } from './data/ktorBlueprint';
import { buildSpringProject } from './data/springBlueprint';
import type { Framework, ViewTab } from './types/blueprint';
import { downloadProjectZip } from './utils/zipExporter';

const NAV_ITEMS: { id: ViewTab; label: string }[] = [
  { id: 'code', label: 'Código' },
  { id: 'schema', label: 'Esquema SQL' },
  { id: 'api', label: 'Probador API' },
  { id: 'deploy', label: 'Despliegue' },
];

export default function App() {
  const [framework, setFramework] = useState<Framework>('ktor');
  const [multiTenant, setMultiTenant] = useState(false);
  const [activeTab, setActiveTab] = useState<ViewTab>('code');
  const [selectedPath, setSelectedPath] = useState<string>(
    'src/main/resources/db/migration/V1__init.sql'
  );
  const [downloading, setDownloading] = useState(false);

  const projectFiles = useMemo(
    () => (framework === 'ktor' ? buildKtorProject(multiTenant) : buildSpringProject(multiTenant)),
    [framework, multiTenant]
  );

  const handleSwitchFramework = (next: Framework) => {
    setFramework(next);
    const nextFiles = next === 'ktor' ? buildKtorProject(multiTenant) : buildSpringProject(multiTenant);
    if (!nextFiles.some((f) => f.path === selectedPath)) {
      setSelectedPath(nextFiles[0].path);
    }
  };

  const handleOpenFile = (path: string) => {
    setSelectedPath(path);
    setActiveTab('code');
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadProjectZip(projectFiles, framework, multiTenant);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f8fa] text-slate-900">
      {/* Top Bar Contract: 3 zones, single-line controls */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#codigo"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('code');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Catálogo Kotlin
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Navegación principal"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-slate-900 border-indigo-600'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{downloading ? 'Generando...' : 'Descargar ZIP'}</span>
          </button>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-xs font-medium pb-1 border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-indigo-700 border-indigo-600' : 'text-slate-600 border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Hero / Workspace Controls */}
        <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 pb-5 border-b border-slate-200">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Backend REST en Kotlin con PostgreSQL
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Proyecto completo con migraciones Flyway, normalización de{' '}
              <span className="font-mono text-xs text-slate-800">name_key</span>, borrado lógico,{' '}
              <span className="font-mono text-xs text-slate-800">NUMERIC(14,2)</span> y
              sincronización offline-first.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <div
              className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
              role="group"
              aria-label="Seleccionar framework Kotlin"
            >
              <button
                type="button"
                onClick={() => handleSwitchFramework('ktor')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  framework === 'ktor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ktor + Exposed
              </button>
              <button
                type="button"
                onClick={() => handleSwitchFramework('spring')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  framework === 'spring'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Spring Boot + JPA
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={multiTenant}
                onChange={(e) => setMultiTenant(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span>Multi-negocio (store_id)</span>
            </label>
          </div>
        </section>

        {/* Active View */}
        {activeTab === 'code' && (
          <CodeExplorer
            files={projectFiles}
            selectedPath={selectedPath}
            onSelectPath={setSelectedPath}
          />
        )}

        {activeTab === 'schema' && (
          <SchemaView
            multiTenant={multiTenant}
            framework={framework}
            onOpenFile={handleOpenFile}
          />
        )}

        {activeTab === 'api' && <ApiPlayground multiTenant={multiTenant} />}

        {activeTab === 'deploy' && (
          <DeployGuide
            framework={framework}
            multiTenant={multiTenant}
            onDownloadZip={handleDownloadZip}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <span>
            {framework === 'ktor' ? 'Ktor 3.0 · Exposed 0.57 · HikariCP' : 'Spring Boot 3.4 · Spring Data JPA · Hibernate 6'}
            {' · '}PostgreSQL 16 · Flyway
          </span>
          <span>
            {multiTenant ? 'Esquema multi-negocio con X-Store-Id (UUID)' : 'Esquema tienda única'}
          </span>
        </div>
      </footer>
    </div>
  );
}
