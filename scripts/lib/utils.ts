import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type CheckStatus = 'passed' | 'warning' | 'failed' | 'skipped';

export interface CheckIssue {
  level: 'error' | 'warning' | 'info';
  code: string;
  target?: string;
  message: string;
}

export interface ScriptCheckReport {
  script: string;
  title: string;
  status: CheckStatus;
  executedAt: string;
  summary: string;
  metrics: Record<string, string | number | boolean>;
  issues: CheckIssue[];
}

export interface CliArgs {
  flags: Set<string>;
  options: Map<string, string>;
  positional: string[];
}

const THIS_FILE = fileURLToPath(import.meta.url);
export const ROOT_DIR = path.resolve(path.dirname(THIS_FILE), '..', '..');

let jsonOutputMode = false;
let dotEnvLoaded = false;

export function setJsonOutputMode(enabled: boolean): void {
  jsonOutputMode = enabled;
}

export function isJsonOutputMode(): boolean {
  return jsonOutputMode;
}

export function resolveRootPath(...segments: string[]): string {
  return path.resolve(ROOT_DIR, ...segments);
}

export function fileExists(relOrAbsPath: string): boolean {
  const fullPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : resolveRootPath(relOrAbsPath);
  return fs.existsSync(fullPath);
}

export function ensureDir(relOrAbsDir: string): void {
  const fullDir = path.isAbsolute(relOrAbsDir)
    ? relOrAbsDir
    : resolveRootPath(relOrAbsDir);
  fs.mkdirSync(fullDir, { recursive: true });
}

export function readTextFile(relOrAbsPath: string): string {
  const fullPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : resolveRootPath(relOrAbsPath);
  return fs.readFileSync(fullPath, 'utf8');
}

export function writeTextFile(relOrAbsPath: string, content: string): void {
  const fullPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : resolveRootPath(relOrAbsPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

export function readJsonFile<T = unknown>(relOrAbsPath: string): T {
  const raw = readTextFile(relOrAbsPath);
  return JSON.parse(raw) as T;
}

export function writeJsonFile(relOrAbsPath: string, data: unknown): void {
  writeTextFile(relOrAbsPath, `${JSON.stringify(data, null, 2)}\n`);
}

export function walkFiles(relDir: string, extensions?: string[]): string[] {
  const baseDir = resolveRootPath(relDir);
  if (!fs.existsSync(baseDir)) {
    return [];
  }
  const results: string[] = [];
  const stack: string[] = [baseDir];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        if (!extensions || extensions.some((ext) => entry.name.endsWith(ext))) {
          results.push(path.relative(ROOT_DIR, fullPath).split(path.sep).join('/'));
        }
      }
    }
  }

  return results.sort();
}

export function loadDotEnv(): void {
  if (dotEnvLoaded) return;
  dotEnvLoaded = true;

  for (const filename of ['.env', '.env.local']) {
    const fullPath = resolveRootPath(filename);
    if (!fs.existsSync(fullPath)) continue;
    const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

export function parseCliArgs(argv: string[] = process.argv.slice(2)): CliArgs {
  const flags = new Set<string>();
  const options = new Map<string, string>();
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const stripped = token.slice(2);
    const eqIndex = stripped.indexOf('=');
    if (eqIndex !== -1) {
      const key = stripped.slice(0, eqIndex);
      const value = stripped.slice(eqIndex + 1);
      options.set(key, value);
    } else {
      flags.add(stripped);
    }
  }

  return { flags, options, positional };
}

export function parseCsv(raw: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i] ?? '';
    const next = raw[i + 1] ?? '';

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim().length > 0));
  if (nonEmptyRows.length === 0) return [];

  const headers = nonEmptyRows[0].map((h) => h.trim());
  return nonEmptyRows.slice(1).map((cols) => {
    const record: Record<string, string> = {};
    for (let j = 0; j < headers.length; j += 1) {
      const header = headers[j] ?? `col_${j}`;
      record[header] = (cols[j] ?? '').trim();
    }
    return record;
  });
}

export function isMainModule(metaUrl: string): boolean {
  const entryPath = process.argv[1];
  if (!entryPath) return false;
  return path.resolve(entryPath) === path.resolve(fileURLToPath(metaUrl));
}

export function formatIsoDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function maskSecret(value?: string): string {
  if (!value || value.trim().length === 0) return '未配置';
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '已配置 (****)';
  return `已配置 (${trimmed.slice(0, 3)}***${trimmed.slice(-3)})`;
}

function writeLog(stream: 'stdout' | 'stderr', prefix: string, msg: string): void {
  const targetStream = jsonOutputMode ? process.stderr : process[stream];
  targetStream.write(`${prefix} ${msg}\n`);
}

export function logInfo(msg: string): void {
  writeLog('stdout', '[信息]', msg);
}

export function logSuccess(msg: string): void {
  writeLog('stdout', '[通过]', msg);
}

export function logWarn(msg: string): void {
  writeLog('stderr', '[警告]', msg);
}

export function logError(msg: string): void {
  writeLog('stderr', '[错误]', msg);
}

export function finalizeStatus(issues: CheckIssue[], skipped = false): CheckStatus {
  if (skipped) return 'skipped';
  if (issues.some((i) => i.level === 'error')) return 'failed';
  if (issues.some((i) => i.level === 'warning')) return 'warning';
  return 'passed';
}

export function printCheckReport(report: ScriptCheckReport, asJson = false): void {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }

  const statusLabels: Record<CheckStatus, string> = {
    passed: '通过 (PASSED)',
    warning: '存在警告 (WARNING)',
    failed: '校验失败 (FAILED)',
    skipped: '已跳过 (SKIPPED)',
  };

  process.stdout.write(`\n========================================\n`);
  process.stdout.write(`脚本: ${report.script} | ${report.title}\n`);
  process.stdout.write(`状态: ${statusLabels[report.status]}\n`);
  process.stdout.write(`时间: ${report.executedAt}\n`);
  process.stdout.write(`摘要: ${report.summary}\n`);

  const metricEntries = Object.entries(report.metrics);
  if (metricEntries.length > 0) {
    process.stdout.write(`指标:\n`);
    for (const [key, val] of metricEntries) {
      process.stdout.write(`  - ${key}: ${String(val)}\n`);
    }
  }

  if (report.issues.length > 0) {
    process.stdout.write(`明细 (${report.issues.length} 条):\n`);
    for (const issue of report.issues.slice(0, 50)) {
      const tag = issue.level === 'error' ? '错误' : issue.level === 'warning' ? '警告' : '提示';
      const targetStr = issue.target ? ` [${issue.target}]` : '';
      process.stdout.write(`  [${tag}] (${issue.code})${targetStr} ${issue.message}\n`);
    }
    if (report.issues.length > 50) {
      process.stdout.write(`  ... 其余 ${report.issues.length - 50} 条已省略\n`);
    }
  }
  process.stdout.write(`========================================\n`);
}
