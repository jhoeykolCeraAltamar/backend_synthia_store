import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { DOCKER_COMPOSE_YML, ENV_EXAMPLE, SEED_SQL } from '../data/sqlTemplates';
import { highlightLine } from '../utils/syntaxHighlight';
import type { FileLanguage, Framework } from '../types/blueprint';

interface DeployGuideProps {
  framework: Framework;
  multiTenant: boolean;
  onDownloadZip: () => void;
}

interface CodeBlockProps {
  title: string;
  content: string;
  language: FileLanguage;
}

function CodeBlock({ title, content, language }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-200">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
      <div className="p-4 overflow-x-auto code-scroll-dark">
        <pre className="font-mono text-[12px] leading-relaxed m-0">
          <code>
            {content.split('\n').map((line, i) => (
              <div key={i}>{highlightLine(line, language)}</div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

export function DeployGuide({ framework, multiTenant, onDownloadZip }: DeployGuideProps) {
  const runCmd = framework === 'ktor' ? './gradlew run' : './gradlew bootRun';
  const buildCmd = framework === 'ktor' ? './gradlew buildFatJar' : './gradlew bootJar';

  const steps = [
    {
      num: '01',
      title: 'Descargar y descomprimir el proyecto Gradle',
      description: `Obtén los archivos fuente de ${
        framework === 'ktor' ? 'Ktor 3 + Exposed' : 'Spring Boot 3.4 + JPA'
      } listos para abrir en IntelliJ IDEA.`,
    },
    {
      num: '02',
      title: 'Levantar PostgreSQL 16 con Docker Compose',
      description: 'Ejecuta `docker compose up -d` en la raíz del proyecto. El contenedor expone el puerto 5432 con volumen persistente.',
    },
    {
      num: '03',
      title: 'Arrancar el servidor Kotlin',
      description: `Ejecuta \`${runCmd}\`. Flyway aplicará automáticamente \`V1__init.sql\` y la API escuchará en http://localhost:8080.`,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-base font-semibold text-slate-900">
            Despliegue local con PostgreSQL 16 y Flyway
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Stack seleccionado: {framework === 'ktor' ? 'Ktor 3 + Exposed + HikariCP' : 'Spring Boot 3.4 + Spring Data JPA'} ·{' '}
            {multiTenant ? 'Multi-negocio (X-Store-Id UUID)' : 'Tienda única'}.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Descargar proyecto (.zip)</span>
        </button>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {steps.map((step) => (
          <div key={step.num} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="font-mono text-xs text-indigo-600 font-semibold tabular-nums">{step.num}</div>
            <h3 className="text-sm font-semibold text-slate-900 mt-1.5">{step.title}</h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{step.description}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CodeBlock title="docker-compose.yml" content={DOCKER_COMPOSE_YML} language="yaml" />
        <CodeBlock title=".env.example" content={ENV_EXAMPLE} language="properties" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CodeBlock
          title="Comandos de arranque"
          content={`# 1. Crear archivo de entorno
cp .env.example .env

# 2. Iniciar PostgreSQL 16
docker compose up -d

# 3. Iniciar backend en desarrollo
${runCmd}

# 4. Empaquetar para producción
${buildCmd}`}
          language="bash"
        />
        <CodeBlock
          title="src/main/resources/db/seed.sql (opcional)"
          content={SEED_SQL(multiTenant)}
          language="sql"
        />
      </div>
    </div>
  );
}
