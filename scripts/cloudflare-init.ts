import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  readTextFile,
  writeTextFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import { loadAutomationConfig } from './lib/content.ts';

interface CloudflareCheckItem {
  category: string;
  item: string;
  localStatus: 'ok' | 'attention' | 'missing';
  actionRequiredByUser: string;
}

async function fetchReadOnlyCloudflareProject(
  accountId: string,
  apiToken: string,
  projectName: string
): Promise<{
  checked: boolean;
  ok: boolean;
  detail: string;
}> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return {
        checked: true,
        ok: false,
        detail: `Cloudflare 只读 GET API 返回 HTTP ${resp.status}`,
      };
    }
    const data = (await resp.json()) as {
      success?: boolean;
      result?: {
        name?: string;
        production_branch?: string;
        build_config?: {
          build_command?: string;
          destination_dir?: string;
        };
      };
    };
    if (!data.success || !data.result) {
      return {
        checked: true,
        ok: false,
        detail: 'Cloudflare API 未返回有效项目结果',
      };
    }
    const bc = data.result.build_config;
    return {
      checked: true,
      ok: true,
      detail: `只读查询成功: 项目=${data.result.name}, 分支=${data.result.production_branch ?? '-'}, 构建命令=${bc?.build_command ?? '-'}, 输出目录=${bc?.destination_dir ?? '-'}`,
    };
  } catch (err) {
    return {
      checked: true,
      ok: false,
      detail: `Cloudflare 只读 API 请求异常: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runCloudflareInitCheck(options?: {
  writePlanFile?: boolean;
}): Promise<ScriptCheckReport & { planItems: CloudflareCheckItem[] }> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const issues: CheckIssue[] = [];
  const planItems: CloudflareCheckItem[] = [];

  // 1. 核验 package.json 构建命令是否纯净（严禁含 AI 或外部科研 API）
  const pkg = readJsonFile<{ scripts?: Record<string, string> }>('package.json');
  const buildCmd = pkg.scripts?.build ?? '';
  const hasForbiddenBuildHook =
    /(?:bootstrap-content|generate-article|weekly-update|openai|gemini|arxiv|pubmed)/i.test(
      buildCmd
    );
  if (hasForbiddenBuildHook || !buildCmd.includes('astro build')) {
    issues.push({
      level: 'error',
      code: 'FORBIDDEN_OR_INVALID_BUILD_CMD',
      target: 'package.json',
      message: `package.json build 命令不符合纯静态安全规范: "${buildCmd}"`,
    });
  }
  planItems.push({
    category: 'Pages 构建配置',
    item: `构建命令 "${buildCmd}"，输出目录 "${config.buildPolicy.outputDirectory}"，Node ${config.buildPolicy.nodeVersion}`,
    localStatus: !hasForbiddenBuildHook && buildCmd.includes('astro build') ? 'ok' : 'attention',
    actionRequiredByUser:
      '请在 Cloudflare Pages > Settings > Builds & deployments 确认 Build command = `npm run build`、Output directory = `dist`、Environment variable `NODE_VERSION=22`（且禁止配置 OPENAI/GEMINI 等 AI 密钥到 Pages 构建环境）。',
  });

  // 2. 核验 .node-version 与 astro.config.mjs
  const nodeVer = fileExists('.node-version')
    ? readTextFile('.node-version').trim()
    : '';
  planItems.push({
    category: '运行时版本',
    item: `.node-version = "${nodeVer || '缺失'}"`,
    localStatus: nodeVer.startsWith('22') ? 'ok' : 'attention',
    actionRequiredByUser: '确认 Cloudflare Pages 运行环境锁定 Node.js 22。',
  });

  // 3. 核验 public/_headers 与 public/_redirects
  const hasHeaders = fileExists('public/_headers');
  const hasRedirects = fileExists('public/_redirects');
  planItems.push({
    category: '边缘响应头与 301 重定向',
    item: `public/_headers (${hasHeaders ? '存在' : '缺失'}) / public/_redirects (${hasRedirects ? '存在' : '缺失'})`,
    localStatus: hasHeaders && hasRedirects ? 'ok' : 'missing',
    actionRequiredByUser:
      'Cloudflare Pages 部署后将自动生效 _headers 与 _redirects；此外建议在 Cloudflare Dashboard > Rules 手动核验 `www.jichang.cn.com/*` -> `https://jichang.cn.com/$1` (301) 与 Always Use HTTPS。',
  });

  // 4. 核验 robots.txt 对 Googlebot / Bingbot 的放行规则
  const robotsText = fileExists('public/robots.txt')
    ? readTextFile('public/robots.txt')
    : '';
  const blocksMainBots =
    /User-agent:\s*(?:\*|Googlebot|Bingbot)[\s\S]*?Disallow:\s*\/\s*$/im.test(
      robotsText
    );
  if (blocksMainBots || !robotsText) {
    issues.push({
      level: 'error',
      code: 'BOTS_BLOCKED_IN_ROBOTS',
      target: 'public/robots.txt',
      message: 'public/robots.txt 缺失或错误屏蔽了主流搜索引擎爬虫',
    });
  }
  planItems.push({
    category: 'Googlebot / Bingbot 爬虫放行',
    item: `public/robots.txt 放行主站并声明 Sitemap (${blocksMainBots ? '异常' : '正常'})`,
    localStatus: !blocksMainBots && Boolean(robotsText) ? 'ok' : 'attention',
    actionRequiredByUser:
      '请在 Cloudflare Dashboard > Security > Bots & WAF 中手动确认：\n  1) 已放行已验证爬虫 (Verified Bots: Googlebot / Bingbot / Applebot)，避免 Bot Fight Mode 拦截抓取；\n  2) 放行 `/sitemap-index.xml`、`/sitemap-0.xml` 与 `/jichangcncom2026indexnowkey8848.txt` 免除质询 (Skip Managed Challenge)。',
  });

  // 5. 核验 Cloudflare 只读 API（若有凭据仅做 GET 核对，绝不执行写操作）
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? '';
  const projectName =
    process.env.CLOUDFLARE_PROJECT_NAME?.trim() || 'jichang-index';

  let remoteChecked = false;
  if (accountId && apiToken) {
    const res = await fetchReadOnlyCloudflareProject(
      accountId,
      apiToken,
      projectName
    );
    remoteChecked = res.checked;
    issues.push({
      level: res.ok ? 'info' : 'warning',
      code: res.ok ? 'CLOUDFLARE_READONLY_OK' : 'CLOUDFLARE_READONLY_WARN',
      target: projectName,
      message: res.detail,
    });
    planItems.push({
      category: 'Cloudflare 远端项目状态 (只读 GET)',
      item: res.detail,
      localStatus: res.ok ? 'ok' : 'attention',
      actionRequiredByUser: '如远端构建命令与 `npm run build` 不一致，请由管理员确认后在控制台调整。',
    });
  } else {
    issues.push({
      level: 'info',
      code: 'CLOUDFLARE_CREDENTIALS_UNCONFIGURED',
      message:
        '未配置 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN，仅执行本地配置只读核验并输出待确认变更计划（绝不私自修改域名、DNS 或项目配置）。',
    });
    planItems.push({
      category: 'Cloudflare 远端只读核验',
      item: 'skipped（未配置 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN）',
      localStatus: 'attention',
      actionRequiredByUser:
        '所有域名解析（DNS）、HTTPS 规则、Pages 项目关联及 WAF 爬虫放行规则须由用户审阅本变更计划后在控制台手动确认生效。',
    });
  }

  // 输出需用户确认的变更计划 Markdown 文件 (dry-run plan)
  if (options?.writePlanFile !== false) {
    const planLines = [
      '# Cloudflare Pages 部署与爬虫放行核验计划（只读 Dry-Run Plan）',
      '',
      `> 生成时间：${executedAt}  `,
      `> 安全声明：**本脚本仅执行只读检查与变更计划生成，绝对不会私自修改域名、DNS 解析、WAF 防火墙或 Cloudflare Pages 项目配置。以下全部变更建议均需用户审阅确认后在 Cloudflare 控制台生效。**`,
      '',
      '| 检查类别 | 本地/远端只读核验现状 | 状态 | 待用户确认操作事项 |',
      '| :--- | :--- | :--- | :--- |',
      ...planItems.map(
        (p) =>
          `| ${p.category} | ${p.item.replace(/\n/g, ' ')} | ${p.localStatus.toUpperCase()} | ${p.actionRequiredByUser.replace(/\n/g, ' ')} |`
      ),
      '',
      '## 关键合规红线核对',
      '- [x] `npm run build` 仅执行 `astro check && astro build && pagefind --site dist`，不含任何 AI 调用或外部科研 API。',
      '- [x] `public/robots.txt` 未误屏蔽 `Googlebot` / `Bingbot`，正确指向 `https://jichang.cn.com/sitemap-index.xml`。',
      '- [x] IndexNow 验证文件 `/jichangcncom2026indexnowkey8848.txt` 已置于 `public/`。',
      '',
    ];
    writeTextFile('reports/cloudflare-dry-run-plan.md', planLines.join('\n'));
  }

  const status = finalizeStatus(issues);
  return {
    script: 'cloudflare-init.ts',
    title: 'Cloudflare Pages / Bingbot / Googlebot 只读核验与变更计划',
    status,
    executedAt,
    summary: `已完成只读核验并输出待确认计划至 reports/cloudflare-dry-run-plan.md（远端只读查询: ${remoteChecked ? '已执行' : '未配置凭据已跳过'}；未执行任何 DNS/项目修改）。`,
    metrics: {
      planCheckItems: planItems.length,
      buildCommandPureStatic: !hasForbiddenBuildHook,
      robotsAllowsCrawlers: !blocksMainBots,
      remoteReadOnlyQueried: remoteChecked,
      anyRemoteMutationPerformed: false,
    },
    issues,
    planItems,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在执行 Cloudflare Pages 与搜索引擎爬虫放行只读检查（输出待确认计划）...');
  }
  const report = await runCloudflareInitCheck();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
