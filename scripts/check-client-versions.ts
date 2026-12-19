import {
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  writeJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import { ClientSchema, type ClientEntry } from './lib/content.ts';

const ALLOWED_OFFICIAL_HOSTS = new Set([
  'github.com',
  'apps.apple.com',
  'nssurge.com',
  'stash.ws',
  'nsloon.com',
]);

export interface ClientVersionCheckItem {
  slug: string;
  name: string;
  maintenanceStatus: ClientEntry['maintenanceStatus'];
  sourceType: 'github_release' | 'official_store_or_site';
  officialDownloadUrl: string;
  checkStatus: 'verified_release' | 'non_github_skipped' | 'skipped/offline' | 'rate_limited' | 'error';
  latestTag: string | null;
  publishedAt: string | null;
  detail: string;
}

function extractGitHubRepo(urlStr: string): { owner: string; repo: string } | null {
  try {
    const parsed = new URL(urlStr);
    if (parsed.hostname !== 'github.com') return null;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;
    return { owner: segments[0] ?? '', repo: segments[1] ?? '' };
  } catch {
    return null;
  }
}

async function queryGitHubLatestRelease(
  owner: string,
  repo: string,
  token?: string
): Promise<{
  status: 'verified_release' | 'skipped/offline' | 'rate_limited' | 'error';
  latestTag: string | null;
  publishedAt: string | null;
  detail: string;
}> {
  const endpoint = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'jichang-index-client-verifier/1.0',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const resp = await fetch(endpoint, { headers, signal: controller.signal });
    if (resp.status === 403 || resp.status === 429) {
      return {
        status: 'rate_limited',
        latestTag: null,
        publishedAt: null,
        detail: `GitHub API 返回 HTTP ${resp.status} 限流（未伪造版本号，保留官网链接标识）`,
      };
    }
    if (resp.status === 404) {
      // 某些仓库可能只打 tag 或未设 latest release，尝试 /releases?per_page=1
      const listResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=1`,
        { headers, signal: controller.signal }
      );
      if (listResp.ok) {
        const listJson = (await listResp.json()) as Array<{
          tag_name?: string;
          published_at?: string;
        }>;
        const first = listJson[0];
        if (first?.tag_name) {
          return {
            status: 'verified_release',
            latestTag: first.tag_name,
            publishedAt: first.published_at ?? null,
            detail: `已从 GitHub Releases 列表获取最新真实版本 ${first.tag_name}`,
          };
        }
      }
      return {
        status: 'error',
        latestTag: null,
        publishedAt: null,
        detail: `GitHub 仓库 ${owner}/${repo} 未找到公开发布 Release (HTTP 404)`,
      };
    }

    if (!resp.ok) {
      return {
        status: 'skipped/offline',
        latestTag: null,
        publishedAt: null,
        detail: `GitHub API HTTP ${resp.status}，跳过实时版本拉取`,
      };
    }

    const data = (await resp.json()) as {
      tag_name?: string;
      published_at?: string;
    };
    if (!data.tag_name) {
      return {
        status: 'skipped/offline',
        latestTag: null,
        publishedAt: null,
        detail: 'GitHub API 响应缺少 tag_name 字段',
      };
    }

    return {
      status: 'verified_release',
      latestTag: data.tag_name,
      publishedAt: data.published_at ?? null,
      detail: `已核验最新官方 Release: ${data.tag_name}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      status: 'skipped/offline',
      latestTag: null,
      publishedAt: null,
      detail: `离线或网络超时 (${message})，已诚实记录为 skipped/offline 绝不伪造版本号`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runCheckClientVersions(options?: {
  offline?: boolean;
  writeReportFile?: boolean;
}): Promise<ScriptCheckReport & { items: ClientVersionCheckItem[] }> {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];
  const rawClients = readJsonFile<unknown[]>('data/clients.json');

  const clients: ClientEntry[] = [];
  const seenSlugs = new Set<string>();

  for (let i = 0; i < rawClients.length; i += 1) {
    const parsed = ClientSchema.safeParse(rawClients[i]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'CLIENT_SCHEMA_ERROR',
        target: `clients[${i}]`,
        message: parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      });
      continue;
    }
    const client = parsed.data;
    clients.push(client);
    if (seenSlugs.has(client.slug)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_CLIENT_SLUG',
        target: client.slug,
        message: `客户端 slug 重复: ${client.slug}`,
      });
    }
    seenSlugs.add(client.slug);

    for (const urlField of [client.officialRepoUrl, client.officialDownloadUrl]) {
      try {
        const u = new URL(urlField);
        if (u.protocol !== 'https:') {
          issues.push({
            level: 'error',
            code: 'NON_HTTPS_CLIENT_URL',
            target: client.slug,
            message: `客户端官方链接必须使用 HTTPS: ${urlField}`,
          });
        }
        if (!ALLOWED_OFFICIAL_HOSTS.has(u.hostname)) {
          issues.push({
            level: 'warning',
            code: 'UNEXPECTED_CLIENT_HOST',
            target: client.slug,
            message: `客户端域名不在常见官方白名单内: ${u.hostname}`,
          });
        }
      } catch {
        issues.push({
          level: 'error',
          code: 'INVALID_CLIENT_URL',
          target: client.slug,
          message: `非法官方 URL: ${urlField}`,
        });
      }
    }
  }

  if (clients.length !== 16) {
    issues.push({
      level: 'error',
      code: 'CLIENT_COUNT_MISMATCH',
      target: 'data/clients.json',
      message: `预期收录 16 款客户端，实际解析 ${clients.length} 款`,
    });
  }

  // 特殊维护状态核验
  const cmfa = clients.find((c) => c.slug === 'clash-meta-for-android');
  if (!cmfa || cmfa.maintenanceStatus !== 'archived') {
    issues.push({
      level: 'error',
      code: 'CMFA_ARCHIVED_STATUS_MISSING',
      target: 'clash-meta-for-android',
      message: 'Clash Meta for Android 必须标注 maintenanceStatus="archived"',
    });
  }
  const neko = clients.find((c) => c.slug === 'nekobox');
  if (!neko || neko.maintenanceStatus !== 'caution') {
    issues.push({
      level: 'error',
      code: 'NEKOBOX_CAUTION_STATUS_MISSING',
      target: 'nekobox',
      message: 'NekoBox / NekoRay 必须标注 maintenanceStatus="caution" 提示分支状况',
    });
  }

  const githubToken = process.env.GITHUB_TOKEN?.trim() || undefined;
  const offline = Boolean(options?.offline);
  const items: ClientVersionCheckItem[] = [];

  for (const client of clients) {
    const gh = extractGitHubRepo(client.officialRepoUrl);
    if (!gh) {
      items.push({
        slug: client.slug,
        name: client.name,
        maintenanceStatus: client.maintenanceStatus,
        sourceType: 'official_store_or_site',
        officialDownloadUrl: client.officialDownloadUrl,
        checkStatus: 'non_github_skipped',
        latestTag: null,
        publishedAt: null,
        detail: '非 GitHub 托管客户端（App Store 或商业官网发布），已核验官方 HTTPS 入口格式',
      });
      continue;
    }

    if (offline) {
      items.push({
        slug: client.slug,
        name: client.name,
        maintenanceStatus: client.maintenanceStatus,
        sourceType: 'github_release',
        officialDownloadUrl: client.officialDownloadUrl,
        checkStatus: 'skipped/offline',
        latestTag: null,
        publishedAt: null,
        detail: '启用 --offline 参数，跳过 GitHub Releases API 联网拉取（未伪造版本号）',
      });
      continue;
    }

    const res = await queryGitHubLatestRelease(gh.owner, gh.repo, githubToken);
    items.push({
      slug: client.slug,
      name: client.name,
      maintenanceStatus: client.maintenanceStatus,
      sourceType: 'github_release',
      officialDownloadUrl: client.officialDownloadUrl,
      checkStatus: res.status,
      latestTag: res.latestTag,
      publishedAt: res.publishedAt,
      detail: res.detail,
    });

    if (res.status === 'skipped/offline' || res.status === 'rate_limited') {
      issues.push({
        level: 'info',
        code: res.status === 'rate_limited' ? 'GITHUB_RATE_LIMITED' : 'GITHUB_OFFLINE_SKIPPED',
        target: client.slug,
        message: res.detail,
      });
    } else if (res.status === 'error') {
      issues.push({
        level: 'warning',
        code: 'GITHUB_RELEASE_NOT_FOUND',
        target: client.slug,
        message: res.detail,
      });
    }
  }

  const verifiedOnline = items.filter((i) => i.checkStatus === 'verified_release').length;
  const skippedOffline = items.filter(
    (i) => i.checkStatus === 'skipped/offline' || i.checkStatus === 'rate_limited'
  ).length;

  if (options?.writeReportFile !== false) {
    writeJsonFile('reports/client-versions-latest.json', {
      checkedAt: executedAt,
      offlineMode: offline,
      totalClients: clients.length,
      verifiedOnlineReleases: verifiedOnline,
      skippedOrRateLimited: skippedOffline,
      items,
    });
  }

  const status = finalizeStatus(issues);
  return {
    script: 'check-client-versions.ts',
    title: '16 款代理客户端官方入口与 GitHub Releases 版本核验',
    status,
    executedAt,
    summary: `已核验全部 ${clients.length} 款客户端官方链接及维护状态；GitHub 实时 Release 成功获取 ${verifiedOnline} 款，离线/限流跳过 ${skippedOffline} 款，非 GitHub 商店/官网 ${items.filter((i) => i.sourceType === 'official_store_or_site').length} 款（绝不伪造版本号）。`,
    metrics: {
      totalClients: clients.length,
      githubRepos: items.filter((i) => i.sourceType === 'github_release').length,
      verifiedOnlineReleases: verifiedOnline,
      skippedOrRateLimited: skippedOffline,
      nonGithubOfficial: items.filter((i) => i.sourceType === 'official_store_or_site').length,
    },
    issues,
    items,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const offline = args.flags.has('offline');
  if (!asJson) {
    logInfo(
      offline
        ? '正在以离线模式核验 data/clients.json (16 款客户端)...'
        : '正在核验 data/clients.json 并尝试请求 GitHub Releases API 获取真实版本...'
    );
  }
  const report = await runCheckClientVersions({ offline });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
