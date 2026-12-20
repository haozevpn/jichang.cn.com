import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  ROOT_DIR,
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readTextFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import { loadAutomationConfig, normalizePageUrlPath } from './lib/content.ts';

function collectUrlsFromGitDiff(): string[] {
  const urls = new Set<string>();
  try {
    const output = execFileSync(
      'git',
      ['diff', '--name-only', 'HEAD~1..HEAD'],
      { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const files = output
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const f of files) {
      if (f.startsWith('src/content/articles/') && /\.(md|mdx)$/i.test(f)) {
        const slug = path.basename(f, path.extname(f));
        urls.add(`/articles/${slug}/`);
      } else if (f.startsWith('src/content/providers/') && /\.(md|mdx)$/i.test(f)) {
        const slug = path.basename(f, path.extname(f));
        urls.add(`/airport/${slug}/`);
      } else if (f.startsWith('src/content/clients/') && /\.(md|mdx)$/i.test(f)) {
        const slug = path.basename(f, path.extname(f));
        urls.add(`/clients/${slug}/`);
      } else if (f === 'data/providers.json') {
        urls.add('/');
        urls.add('/airport/');
        urls.add('/ranking/');
      } else if (f === 'data/operational-status.json') {
        urls.add('/airport/');
        urls.add('/ranking/');
        urls.add('/rss.xml');
      } else if (f === 'data/test-evidence.json' || f === 'data/benchmarks/summary.json') {
        urls.add('/ranking/');
        urls.add('/airport/jilianyun/');
      } else if (f === 'data/plans.json') {
        urls.add('/compare/');
        urls.add('/cheap/');
      } else if (f === 'data/coupons.json') {
        urls.add('/coupon/');
      } else if (f === 'data/clients.json') {
        urls.add('/download/');
      } else if (f.startsWith('src/pages/') && f.endsWith('.astro') && !f.includes('[')) {
        const rel = f.replace(/^src\/pages/, '').replace(/\.astro$/, '');
        if (rel === '/404') continue;
        if (rel === '/index') urls.add('/');
        else if (rel.endsWith('/index')) urls.add(`${rel.slice(0, -'/index'.length)}/`);
        else urls.add(`${rel}/`);
      }
    }
  } catch {
    // 仓库尚未形成 2 个以上 commit 或不在 git 历史环境时安全跳过
  }
  return [...urls];
}

function collectUrlsFromSitemap(): string[] {
  const urls: string[] = [];
  for (const name of ['dist/sitemap-0.xml', 'dist/sitemap.xml']) {
    if (!fileExists(name)) continue;
    const xml = readTextFile(name);
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/gi)) {
      if (m[1]) urls.push(m[1].trim());
    }
  }
  return urls;
}

function normalizeToFullHostUrls(
  inputs: string[],
  host: string,
  issues: CheckIssue[]
): string[] {
  const valid = new Set<string>();
  const origin = `https://${host}`;

  for (const raw of inputs) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    let candidate: URL | null = null;
    try {
      candidate = trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? new URL(trimmed)
        : new URL(normalizePageUrlPath(trimmed), origin);
    } catch {
      issues.push({
        level: 'warning',
        code: 'INVALID_URL_SKIPPED',
        target: trimmed,
        message: `跳过非法 URL: ${trimmed}`,
      });
      continue;
    }

    if (candidate.hostname !== host) {
      issues.push({
        level: 'warning',
        code: 'CROSS_HOST_URL_SKIPPED',
        target: trimmed,
        message: `URL 主机名与 INDEXNOW_HOST (${host}) 不一致，已过滤`,
      });
      continue;
    }

    if (candidate.pathname.includes('/404/') || candidate.pathname.includes('/draft/')) {
      continue;
    }

    valid.add(candidate.toString());
  }

  return [...valid].slice(0, 10_000);
}

export async function runIndexNow(options?: {
  urls?: string[];
  filePath?: string;
  gitDiff?: boolean;
  fromSitemap?: boolean;
  dryRun?: boolean;
}): Promise<ScriptCheckReport> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const issues: CheckIssue[] = [];

  const host = process.env[config.indexNow.hostEnv]?.trim() || 'jichang.cn.com';
  const envKey = process.env[config.indexNow.keyEnv]?.trim() ?? '';
  const fallbackPublicKey = 'jichangcncom2026indexnowkey8848';
  const effectiveKey = envKey || fallbackPublicKey;
  const keyLocation =
    process.env[config.indexNow.keyLocationEnv]?.trim() ||
    `https://${host}/${effectiveKey}.txt`;

  const keyFileRel = `public/${effectiveKey}.txt`;
  if (!fileExists(keyFileRel)) {
    issues.push({
      level: 'error',
      code: 'INDEXNOW_KEY_FILE_MISSING',
      target: keyFileRel,
      message: `未在 public/ 下找到 IndexNow 验证文件: ${keyFileRel}`,
    });
  } else if (readTextFile(keyFileRel).trim() !== effectiveKey) {
    issues.push({
      level: 'error',
      code: 'INDEXNOW_KEY_FILE_MISMATCH',
      target: keyFileRel,
      message: `IndexNow 验证文件内容与密钥不一致`,
    });
  }

  // 收集待提交 URL（仅提交真实变更 URL）
  const rawCandidates: string[] = [];
  if (options?.urls) {
    rawCandidates.push(...options.urls);
  }
  if (options?.filePath) {
    if (!fileExists(options.filePath)) {
      issues.push({
        level: 'error',
        code: 'URL_FILE_NOT_FOUND',
        target: options.filePath,
        message: `指定 URL 列表文件不存在: ${options.filePath}`,
      });
    } else {
      const lines = readTextFile(options.filePath)
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('#'));
      rawCandidates.push(...lines);
    }
  }
  if (options?.gitDiff) {
    rawCandidates.push(...collectUrlsFromGitDiff());
  }
  if (options?.fromSitemap) {
    rawCandidates.push(...collectUrlsFromSitemap());
  }

  const normalizedUrls = normalizeToFullHostUrls(rawCandidates, host, issues);
  const dryRun = Boolean(options?.dryRun);

  if (!envKey && !dryRun) {
    issues.push({
      level: 'info',
      code: 'INDEXNOW_KEY_ENV_UNCONFIGURED',
      message: `环境变量 ${config.indexNow.keyEnv} 未显式配置，仅在演练 (--dry-run) 下可预览 Payload，生产环境请通过 GitHub Secrets 注入 INDEXNOW_KEY 后推送（绝不虚构推送结果）。`,
    });
    return {
      script: 'indexnow.ts',
      title: 'IndexNow 变更 URL 批量推送客户端',
      status: 'skipped',
      executedAt,
      summary: `已跳过实际网络推送（未配置 ${config.indexNow.keyEnv} 环境变量；本地验证文件就绪，待提交 URL ${normalizedUrls.length} 条）。`,
      metrics: {
        host,
        keyFileReady: fileExists(keyFileRel),
        envKeyConfigured: false,
        candidateUrls: normalizedUrls.length,
        submitted: false,
      },
      issues,
    };
  }

  if (normalizedUrls.length === 0) {
    issues.push({
      level: 'info',
      code: 'NO_CHANGED_URLS',
      message: '未检测到真实变更 URL（可通过 --urls=...、--file=... 或 --git-diff 传入），跳过 IndexNow 请求以遵守“仅提交真实变更”策略',
    });
    return {
      script: 'indexnow.ts',
      title: 'IndexNow 变更 URL 批量推送客户端',
      status: finalizeStatus(issues, !dryRun),
      executedAt,
      summary: dryRun
        ? 'IndexNow 演练模式：当前无待推送变更 URL（配置与验证文件核验通过）。'
        : '当前无变更 URL，已跳过 IndexNow 提交。',
      metrics: {
        host,
        keyFileReady: fileExists(keyFileRel),
        envKeyConfigured: Boolean(envKey),
        candidateUrls: 0,
        submitted: false,
        dryRun,
      },
      issues,
    };
  }

  const payload = {
    host,
    key: effectiveKey,
    keyLocation,
    urlList: normalizedUrls,
  };

  if (dryRun) {
    issues.push({
      level: 'info',
      code: 'INDEXNOW_DRY_RUN_PAYLOAD',
      message: `演练模式已构造 ${normalizedUrls.length} 条 URL 的 IndexNow Payload（endpoint: ${config.indexNow.endpoint}），未发出 HTTP POST。`,
    });
    return {
      script: 'indexnow.ts',
      title: 'IndexNow 变更 URL 批量推送客户端',
      status: finalizeStatus(issues),
      executedAt,
      summary: `IndexNow 演练通过：已为 ${normalizedUrls.length} 条真实变更 URL 生成标准推送体（未调用 Google Indexing API）。`,
      metrics: {
        host,
        endpoint: config.indexNow.endpoint,
        keyFileReady: fileExists(keyFileRel),
        candidateUrls: normalizedUrls.length,
        dryRun: true,
        submitted: false,
      },
      issues,
    };
  }

  // 真实向 IndexNow 官方端点发送批量 POST
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const resp = await fetch(config.indexNow.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const bodyText = await resp.text();
    if (resp.status === 200 || resp.status === 202) {
      issues.push({
        level: 'info',
        code: 'INDEXNOW_SUBMITTED',
        message: `IndexNow 接收成功 (HTTP ${resp.status})，共提交 ${normalizedUrls.length} 条变更 URL`,
      });
    } else {
      issues.push({
        level: 'error',
        code: 'INDEXNOW_HTTP_ERROR',
        message: `IndexNow 返回 HTTP ${resp.status}: ${bodyText.slice(0, 300)}`,
      });
    }
  } catch (err) {
    issues.push({
      level: 'error',
      code: 'INDEXNOW_NETWORK_ERROR',
      message: `请求 IndexNow 失败: ${err instanceof Error ? err.message : String(err)}`,
    });
  } finally {
    clearTimeout(timer);
  }

  const status = finalizeStatus(issues);
  return {
    script: 'indexnow.ts',
    title: 'IndexNow 变更 URL 批量推送客户端',
    status,
    executedAt,
    summary:
      status === 'passed'
        ? `已成功向 ${config.indexNow.endpoint} 提交 ${normalizedUrls.length} 条变更 URL。`
        : `IndexNow 推送遇到错误，请查看明细。`,
    metrics: {
      host,
      endpoint: config.indexNow.endpoint,
      candidateUrls: normalizedUrls.length,
      submitted: status === 'passed',
      dryRun: false,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const dryRun = args.flags.has('dry-run');
  const urlsOpt = args.options.get('urls');
  const urls = urlsOpt ? urlsOpt.split(',').map((s) => s.trim()) : undefined;

  if (!asJson) {
    logInfo(
      dryRun
        ? '正在以演练模式 (--dry-run) 检查 IndexNow 配置与待提交 URL...'
        : '正在执行 IndexNow 变更 URL 推送...'
    );
  }
  const report = await runIndexNow({
    urls,
    filePath: args.options.get('file'),
    gitDiff: args.flags.has('git-diff'),
    fromSitemap: args.flags.has('from-sitemap'),
    dryRun,
  });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
