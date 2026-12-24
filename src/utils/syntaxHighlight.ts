import type { ReactNode } from 'react';
import { createElement } from 'react';
import type { FileLanguage } from '../types/blueprint';

const KOTLIN_KEYWORDS = new Set([
  'package', 'import', 'fun', 'val', 'var', 'class', 'data', 'object', 'interface',
  'override', 'return', 'if', 'else', 'when', 'null', 'true', 'false', 'is', 'in',
  'as', 'try', 'catch', 'finally', 'throw', 'private', 'public', 'internal',
  'protected', 'open', 'abstract', 'sealed', 'companion', 'by', 'suspend',
  'constructor', 'init', 'this', 'super', 'for', 'while', 'break', 'continue',
  'it', 'typealias', 'const', 'lateinit', 'vararg', 'out', 'reified', 'inline',
]);

const SQL_KEYWORDS = new Set([
  'CREATE', 'TABLE', 'IF', 'NOT', 'EXISTS', 'PRIMARY', 'KEY', 'UNIQUE', 'NULL',
  'DEFAULT', 'NOW', 'REFERENCES', 'ON', 'DELETE', 'SET', 'UPDATE', 'CASCADE',
  'INDEX', 'WHERE', 'IS', 'CONSTRAINT', 'INSERT', 'INTO', 'VALUES', 'CONFLICT',
  'DO', 'NOTHING', 'SELECT', 'FROM', 'LEFT', 'JOIN', 'EXTENSION', 'ARRAY', 'AND',
  'OR', 'ORDER', 'BY', 'ASC', 'DESC', 'VARCHAR', 'TEXT', 'INTEGER', 'NUMERIC',
  'TIMESTAMPTZ', 'UUID', 'BIGINT', 'BOOLEAN',
]);

const KOTLIN_TYPES = new Set([
  'String', 'Int', 'Long', 'Double', 'Boolean', 'BigDecimal', 'OffsetDateTime',
  'UUID', 'Unit', 'Any', 'List', 'Map', 'Set', 'Pair', 'Throwable', 'Exception',
  'ResponseEntity', 'HttpStatus', 'HttpStatusCode', 'Application', 'Routing',
  'DataSource', 'HikariDataSource', 'HikariConfig', 'Table', 'Column',
]);

interface Token {
  text: string;
  className: string;
}

function tokenizeLine(line: string, lang: FileLanguage): Token[] {
  const tokens: Token[] = [];

  if (lang === 'sql') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('--')) {
      return [{ text: line, className: 'text-slate-500 italic' }];
    }
    const regex = /('(?:[^']|'')*')|(--.*$)|\b([A-Za-z_][A-Za-z0-9_]*)\b|(\d+(?:\.\d+)?)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > last) {
        tokens.push({ text: line.slice(last, match.index), className: 'text-slate-300' });
      }
      const [full, str, comment, word, num] = match;
      if (str) {
        tokens.push({ text: full, className: 'text-emerald-300' });
      } else if (comment) {
        tokens.push({ text: full, className: 'text-slate-500 italic' });
      } else if (word) {
        if (SQL_KEYWORDS.has(word.toUpperCase())) {
          tokens.push({ text: full, className: 'text-sky-300 font-medium' });
        } else {
          tokens.push({ text: full, className: 'text-slate-100' });
        }
      } else if (num) {
        tokens.push({ text: full, className: 'text-amber-300' });
      }
      last = match.index + full.length;
    }
    if (last < line.length) {
      tokens.push({ text: line.slice(last), className: 'text-slate-300' });
    }
    return tokens;
  }

  if (lang === 'json') {
    const regex = /("(?:\\.|[^"\\])*")\s*:|("(?:\\.|[^"\\])*")|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > last) {
        tokens.push({ text: line.slice(last, match.index), className: 'text-slate-400' });
      }
      const [full, key, str, lit, num] = match;
      if (key) {
        tokens.push({ text: key, className: 'text-sky-300' });
        tokens.push({ text: full.slice(key.length), className: 'text-slate-400' });
      } else if (str) {
        tokens.push({ text: full, className: 'text-emerald-300' });
      } else if (lit) {
        tokens.push({ text: full, className: 'text-indigo-300 font-medium' });
      } else if (num) {
        tokens.push({ text: full, className: 'text-amber-300' });
      }
      last = match.index + full.length;
    }
    if (last < line.length) {
      tokens.push({ text: line.slice(last), className: 'text-slate-400' });
    }
    return tokens;
  }

  if (lang === 'yaml' || lang === 'properties' || lang === 'hocon' || lang === 'bash' || lang === 'dockerfile') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('#')) {
      return [{ text: line, className: 'text-slate-500 italic' }];
    }
    const regex = /^(\s*)([A-Za-z0-9_.\-]+)(\s*[:=])|("(?:\\.|[^"\\])*")|(\$\{[^}]+\})|\b(true|false|null)\b/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > last) {
        tokens.push({ text: line.slice(last, match.index), className: 'text-slate-200' });
      }
      const [full, indent, key, sep, str, env, boolLit] = match;
      if (key !== undefined && sep !== undefined) {
        tokens.push({ text: indent ?? '', className: '' });
        tokens.push({ text: key, className: 'text-sky-300' });
        tokens.push({ text: sep, className: 'text-slate-400' });
      } else if (str) {
        tokens.push({ text: full, className: 'text-emerald-300' });
      } else if (env) {
        tokens.push({ text: full, className: 'text-amber-300' });
      } else if (boolLit) {
        tokens.push({ text: full, className: 'text-indigo-300' });
      }
      last = match.index + full.length;
    }
    if (last < line.length) {
      tokens.push({ text: line.slice(last), className: 'text-slate-200' });
    }
    return tokens;
  }

  if (lang === 'kotlin') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return [{ text: line, className: 'text-slate-500 italic' }];
    }
    const regex =
      /(\/\/.*$)|("(?:\\.|[^"\\])*")|(@[A-Za-z_][A-Za-z0-9_]*)|\b([A-Za-z_][A-Za-z0-9_]*)\b|(\b\d+(?:\.\d+)?[fFLdD]?\b)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > last) {
        tokens.push({ text: line.slice(last, match.index), className: 'text-slate-300' });
      }
      const [full, comment, str, ann, word, num] = match;
      if (comment) {
        tokens.push({ text: full, className: 'text-slate-500 italic' });
      } else if (str) {
        tokens.push({ text: full, className: 'text-emerald-300' });
      } else if (ann) {
        tokens.push({ text: full, className: 'text-amber-300' });
      } else if (word) {
        if (KOTLIN_KEYWORDS.has(word)) {
          tokens.push({ text: full, className: 'text-indigo-300 font-medium' });
        } else if (KOTLIN_TYPES.has(word)) {
          tokens.push({ text: full, className: 'text-sky-300' });
        } else {
          tokens.push({ text: full, className: 'text-slate-100' });
        }
      } else if (num) {
        tokens.push({ text: full, className: 'text-amber-200' });
      }
      last = match.index + full.length;
    }
    if (last < line.length) {
      tokens.push({ text: line.slice(last), className: 'text-slate-300' });
    }
    return tokens;
  }

  return [{ text: line, className: 'text-slate-200' }];
}

export function highlightLine(line: string, lang: FileLanguage): ReactNode {
  const tokens = tokenizeLine(line, lang);
  if (tokens.length === 0) return ' ';
  return tokens.map((token, idx) =>
    createElement('span', { key: idx, className: token.className }, token.text)
  );
}
