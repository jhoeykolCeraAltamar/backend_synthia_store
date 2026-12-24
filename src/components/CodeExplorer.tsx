import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Folder, Search } from 'lucide-react';
import type { ProjectFile } from '../types/blueprint';
import { highlightLine } from '../utils/syntaxHighlight';

interface CodeExplorerProps {
  files: ProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
}

export function CodeExplorer({ files, selectedPath, onSelectPath }: CodeExplorerProps) {
  const [filter, setFilter] = useState('');
  const [copied, setCopied] = useState(false);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath]
  );

  const groupedFiles = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const filtered = query
      ? files.filter(
          (f) =>
            f.name.toLowerCase().includes(query) ||
            f.path.toLowerCase().includes(query) ||
            f.summary.toLowerCase().includes(query)
        )
      : files;

    const groups = new Map<string, ProjectFile[]>();
    for (const file of filtered) {
      const existing = groups.get(file.folder) ?? [];
      existing.push(file);
      groups.set(file.folder, existing);
    }
    return Array.from(groups.entries());
  }, [files, filter]);

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored if unavailable
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 items-stretch min-h-[640px]">
      {/* File Tree Sidebar */}
      <aside className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
        <div className="p-3 border-b border-slate-200">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrar archivos..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto code-scroll p-2 space-y-3 max-h-[620px]" aria-label="Archivos del proyecto">
          {groupedFiles.length === 0 ? (
            <p className="text-xs text-slate-500 px-3 py-6 text-center">
              Ningún archivo coincide con "{filter}".
            </p>
          ) : (
            groupedFiles.map(([folder, items]) => (
              <div key={folder}>
                <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-slate-500">
                  <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{folder}</span>
                </div>
                <div className="space-y-0.5 mt-0.5">
                  {items.map((file) => {
                    const isActive = file.path === activeFile.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => onSelectPath(file.path)}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 text-left rounded-lg text-xs transition-colors ${
                          isActive
                            ? 'bg-indigo-50 text-indigo-700 font-medium'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <FileCode2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-indigo-600' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{file.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </nav>

        <div className="px-4 py-2.5 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <span className="tabular-nums">{files.length} archivos</span>
          <span>Gradle · JDK 21</span>
        </div>
      </aside>

      {/* Code Viewer Pane */}
      <section className="bg-slate-950 border border-slate-800 rounded-xl flex flex-col overflow-hidden min-w-0">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono truncate">
              <span className="text-slate-100 font-medium truncate">{activeFile.path}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums shrink-0">{lines.length} líneas</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 truncate">{activeFile.summary}</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-300" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-auto code-scroll-dark p-4 max-h-[620px]">
          <pre className="font-mono text-[12.5px] leading-relaxed m-0">
            <code>
              {lines.map((line, index) => (
                <div key={index} className="flex hover:bg-slate-900/70 rounded px-1 -mx-1">
                  <span
                    className="w-10 shrink-0 pr-4 text-right select-none text-slate-600 tabular-nums"
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span className="whitespace-pre text-slate-100 min-w-0">
                    {highlightLine(line, activeFile.language)}
                  </span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </section>
    </div>
  );
}
