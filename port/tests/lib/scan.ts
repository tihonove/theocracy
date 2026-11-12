// Маленький лексер TS/JS для тестов-сторожей: импорты и числовые литералы с номерами строк; комментарии по строкам.
// Строки, шаблоны, регулярные выражения и комментарии не дают ложных чисел. (TypeScript 7 не даёт JS API — свой разбор.)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export interface Tok { kind: 'id' | 'num' | 'str' | 'punct'; text: string; line: number }
export interface Scan { tokens: Tok[]; comments: Map<number, string>; imports: { spec: string; line: number }[]; numbers: Tok[] }

const ID = /[A-Za-z0-9_$]/;
const NUM = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?)n?/;
const REGEX_AFTER = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'of', 'in', '=>', '&&', '||', '??']);

export function scan(src: string): Scan {
  const tokens: Tok[] = [];
  const comments = new Map<number, string>();
  let i = 0, line = 1;
  const tpl: number[] = []; // стек глубины скобок для ${…} в шаблонах
  let depth = 0;
  const addComment = (l: number, t: string) => comments.set(l, (comments.get(l) ?? '') + t);
  const last = () => tokens[tokens.length - 1];
  const readTemplate = () => { // от позиции после ` или } до ` или ${
    let s = '';
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { s += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { i++; tokens.push({ kind: 'str', text: s, line }); return; }
      if (c === '$' && src[i + 1] === '{') { i += 2; tokens.push({ kind: 'str', text: s, line }); tpl.push(depth); depth = 0; return; }
      if (c === '\n') line++;
      s += c; i++;
    }
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; addComment(line, src.slice(i, end)); i = end; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2;
      const body = src.slice(i, end);
      addComment(line, body);
      line += body.split('\n').length - 1; i = end; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
      tokens.push({ kind: 'str', text: s, line }); i = j + 1; continue;
    }
    if (c === '`') { i++; readTemplate(); continue; }
    if (c === '/') {
      const p = last();
      const isRegex = !p || (p.kind === 'punct' && REGEX_AFTER.has(p.text)) || (p.kind === 'id' && REGEX_AFTER.has(p.text));
      if (isRegex) {
        let j = i + 1, cls = false;
        while (j < src.length) {
          const d = src[j];
          if (d === '\\') { j += 2; continue; }
          if (d === '[') cls = true; else if (d === ']') cls = false; else if (d === '/' && !cls) break; else if (d === '\n') break;
          j++;
        }
        j++;
        while (j < src.length && /[a-z]/.test(src[j])) j++;
        tokens.push({ kind: 'str', text: src.slice(i, j), line }); i = j; continue;
      }
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = NUM.exec(src.slice(i, i + 64))!;
      tokens.push({ kind: 'num', text: m[0], line }); i += m[0].length; continue;
    }
    if (ID.test(c)) { let j = i; while (j < src.length && ID.test(src[j])) j++; tokens.push({ kind: 'id', text: src.slice(i, j), line }); i = j; continue; }
    if (c === '{') depth++;
    if (c === '}') {
      if (tpl.length && depth === 0) { depth = tpl.pop()!; i++; readTemplate(); continue; }
      depth--;
    }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    const op = ['===', '!==', '...', '>>>', '**=', '??='].includes(three) ? three : ['=>', '&&', '||', '??', '==', '!=', '<=', '>=', '?.', '++', '--', '+=', '-=', '>>', '<<'].includes(two) ? two : c;
    tokens.push({ kind: 'punct', text: op, line }); i += op.length;
  }
  const imports: { spec: string; line: number }[] = [];
  for (let k = 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.kind !== 'str') continue;
    const p = tokens[k - 1], pp = tokens[k - 2];
    if ((p.kind === 'id' && (p.text === 'from' || p.text === 'import')) || (p.text === '(' && pp?.text === 'import'))
      imports.push({ spec: t.text, line: t.line });
  }
  return { tokens, comments, imports, numbers: tokens.filter(t => t.kind === 'num') };
}

/** Числовое значение литерала. */
export function numValue(text: string): number {
  const t = text.replace(/_/g, '').replace(/n$/, '');
  return /^0[bBoO]/.test(t) ? Number(t) : Number(t);
}

/** Все .ts под каталогом (пути от root, через «/»). */
export function tsFiles(dir: string, root: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) out.push(relative(root, p).split(sep).join('/'));
    }
  };
  if (existsSync(dir)) walk(dir); // каталог заявленного, но ещё не начатого модуля — пусто
  return out.sort();
}

export const readText = (p: string) => readFileSync(p, 'utf8');
