import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  ProviderSchema,
  scanSensitiveCredentials,
  type ProviderEntry,
} from './lib/content.ts';

const EXPECTED_CORE_EIGHT_SLUGS = [
  'jilianyun',
  'guangnianti',
  'yunjing',
  'shunyun',
  'kunpengjiasu',
  'yuntujichang',
  'dalaoyun',
  'shandianshu',
] as const;

export function runVerifyProviders(): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];
  const rawList = readJsonFile<unknown[]>('data/providers.json');

  if (!Array.isArray(rawList)) {
    return {
      script: 'verify-providers.ts',
      title: '48 家机场源数据与风险隔离校验',
      status: 'failed',
      executedAt,
      summary: 'data/providers.json 根节点不是数组',
      metrics: {},
      issues: [
        {
          level: 'error',
          code: 'INVALID_ROOT',
          target: 'data/providers.json',
          message: '根节点必须是数组结构',
        },
      ],
    };
  }

  const providers: ProviderEntry[] = [];
  for (let idx = 0; idx < rawList.length; idx += 1) {
    const parsed = ProviderSchema.safeParse(rawList[idx]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'PROVIDER_SCHEMA_ERROR',
        target: `providers[${idx}]`,
        message: parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      });
    } else {
      providers.push(parsed.data);
    }
  }

  if (providers.length !== 48) {
    issues.push({
      level: 'error',
      code: 'PROVIDER_COUNT_MISMATCH',
      target: 'data/providers.json',
      message: `预期收录 48 家机场，实际解析 ${providers.length} 家`,
    });
  }

  // 校验 slug、sourceIndex 1..48 与 displayOrder 1..48 唯一连续性
  const seenSlugs = new Set<string>();
  const seenSourceIdx = new Set<number>();
  const seenOrder = new Set<number>();

  for (const p of providers) {
    if (seenSlugs.has(p.slug)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_SLUG',
        target: p.slug,
        message: `机场 slug 重复: ${p.slug}`,
      });
    }
    seenSlugs.add(p.slug);

    if (seenSourceIdx.has(p.sourceIndex)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_SOURCE_INDEX',
        target: p.slug,
        message: `sourceIndex 重复: ${p.sourceIndex}`,
      });
    }
    seenSourceIdx.add(p.sourceIndex);

    if (seenOrder.has(p.displayOrder)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_DISPLAY_ORDER',
        target: p.slug,
        message: `displayOrder 重复: ${p.displayOrder}`,
      });
    }
    seenOrder.add(p.displayOrder);
  }

  for (let i = 1; i <= 48; i += 1) {
    if (!seenSourceIdx.has(i)) {
      issues.push({
        level: 'error',
        code: 'MISSING_SOURCE_INDEX',
        message: `缺少 sourceIndex=${i}`,
      });
    }
    if (!seenOrder.has(i)) {
      issues.push({
        level: 'error',
        code: 'MISSING_DISPLAY_ORDER',
        message: `缺少 displayOrder=${i}`,
      });
    }
  }

  // 按 displayOrder 排序后检查前 8 名固定顺序与剩余 40 家确定性排序
  const ordered = [...providers].sort((a, b) => a.displayOrder - b.displayOrder);
  for (let i = 0; i < EXPECTED_CORE_EIGHT_SLUGS.length; i += 1) {
    const expectedSlug = EXPECTED_CORE_EIGHT_SLUGS[i];
    const actual = ordered[i];
    if (!actual || actual.slug !== expectedSlug) {
      issues.push({
        level: 'error',
        code: 'CORE_EIGHT_ORDER_ERROR',
        target: actual?.slug ?? `order_${i + 1}`,
        message: `第 ${i + 1} 位核心合作机场应为 ${expectedSlug}，实际为 ${actual?.slug ?? '缺失'}`,
      });
    } else {
      if (!actual.isFeatured) {
        issues.push({
          level: 'error',
          code: 'CORE_NOT_FEATURED',
          target: actual.slug,
          message: `核心前 8 家必须设置 isFeatured: true`,
        });
      }
      if (i === 0 && !actual.isFlagship) {
        issues.push({
          level: 'error',
          code: 'FLAGSHIP_FLAG_MISSING',
          target: actual.slug,
          message: `第 1 位极连云必须设置 isFlagship: true`,
        });
      }
    }
  }

  // 检查剩余 40 家确定性排列范围与层级隔离
  const tail40 = ordered.slice(8);
  for (const item of tail40) {
    if (item.isFeatured || item.isFlagship) {
      issues.push({
        level: 'warning',
        code: 'TAIL_FEATURED_UNEXPECTED',
        target: item.slug,
        message: `第 9-48 家确定性列表成员不应擅自标为 Featured/Flagship`,
      });
    }
  }

  // 检查注册邀请链接、rel="sponsored" 披露与风险隔离
  let sponsoredCount = 0;
  let inviteParamCount = 0;
  let activeCount = 0;
  let riskCount = 0;
  let logoCount = 0;

  for (const p of providers) {
    if (p.logo) {
      logoCount += 1;
      if (p.logo.startsWith('/')) {
        const publicRel = `public${p.logo}`;
        if (!fileExists(publicRel)) {
          issues.push({
            level: 'error',
            code: 'MISSING_PROVIDER_LOGO_FILE',
            target: p.slug,
            message: `配置的本地 Logo 文件不存在: ${publicRel}`,
          });
        }
      }
    }
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(p.registerUrl);
    } catch {
      issues.push({
        level: 'error',
        code: 'INVALID_REGISTER_URL',
        target: p.slug,
        message: `registerUrl 不是有效 URL: ${p.registerUrl}`,
      });
    }

    if (parsedUrl && parsedUrl.protocol !== 'https:') {
      issues.push({
        level: 'warning',
        code: 'NON_HTTPS_REGISTER_URL',
        target: p.slug,
        message: `registerUrl 非 HTTPS 协议: ${p.registerUrl}`,
      });
    }

    const hasInviteParam = /(?:code=|aff=|invite=|ref=|register\?|\/r\/[A-Za-z0-9_-]+)/i.test(
      p.registerUrl
    );
    if (p.riskStatus === 'active') {
      if (hasInviteParam) inviteParamCount += 1;
      if (!hasInviteParam) {
        issues.push({
          level: 'info',
          code: 'DEDICATED_AFF_SUBDOMAIN',
          target: p.slug,
          message: `在营机场注册链接采用专属推广子域/直达入口（无显式查询参数）: ${p.registerUrl}`,
        });
      }
      activeCount += 1;
      if (!p.isSponsored) {
        issues.push({
          level: 'error',
          code: 'MISSING_SPONSORED_FLAG',
          target: p.slug,
          message: `在营合作推广机场必须设置 isSponsored: true 以确保外链标注 rel="sponsored"`,
        });
      } else {
        sponsoredCount += 1;
        if (!p.disclosure.includes('sponsored')) {
          issues.push({
            level: 'error',
            code: 'MISSING_SPONSORED_DISCLOSURE',
            target: p.slug,
            message: `disclosure 声明未包含 rel="sponsored" 合规标识说明`,
          });
        }
      }
    } else {
      riskCount += 1;
      if (p.isSponsored || p.isFeatured || p.isFlagship) {
        issues.push({
          level: 'error',
          code: 'RISK_PROVIDER_SPONSORED',
          target: p.slug,
          message: `风险/跑路机场 (${p.name}) 禁止设置 isSponsored/isFeatured/isFlagship`,
        });
      }
      if (p.couponCode !== null) {
        issues.push({
          level: 'error',
          code: 'RISK_PROVIDER_HAS_COUPON',
          target: p.slug,
          message: `风险/跑路机场 (${p.name}) 不应保留有效优惠码`,
        });
      }
      if (p.lineCategory !== 'risk' || !p.riskWarning) {
        issues.push({
          level: 'error',
          code: 'RISK_ISOLATION_INCOMPLETE',
          target: p.slug,
          message: `风险机场必须标注 lineCategory="risk" 且具备明确 riskWarning 预警文案`,
        });
      }
    }
  }

  // 专项确认奈云与隐云均处于严格隔离状态
  const naiyun = providers.find((p) => p.slug === 'naiyun');
  const yinyun = providers.find((p) => p.slug === 'yinyun');
  if (!naiyun || naiyun.riskStatus !== 'defunct') {
    issues.push({
      level: 'error',
      code: 'NAIYUN_ISOLATION_MISSING',
      target: 'naiyun',
      message: '未找到奈云或未将其 riskStatus 标记为 defunct（已跑路）',
    });
  }
  if (!yinyun || yinyun.riskStatus !== 'high_risk') {
    issues.push({
      level: 'error',
      code: 'YINYUN_ISOLATION_MISSING',
      target: 'yinyun',
      message: '未找到隐云或未将其 riskStatus 标记为 high_risk（高危预警）',
    });
  }

  // 扫描是否存在后台登录账号密码、真实密钥泄漏
  const serialized = JSON.stringify(providers);
  const credentialHits = scanSensitiveCredentials(serialized);
  for (const hit of credentialHits) {
    issues.push({
      level: 'error',
      code: hit.code,
      target: 'data/providers.json',
      message: `${hit.label} (${hit.snippet})`,
    });
  }

  const status = finalizeStatus(issues);
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warnCount = issues.filter((i) => i.level === 'warning').length;

  return {
    script: 'verify-providers.ts',
    title: '48 家机场源数据与风险隔离校验',
    status,
    executedAt,
    summary:
      status === 'passed'
        ? `全部 ${providers.length} 家机场校验通过（在营 ${activeCount} 家，风险隔离 ${riskCount} 家；前 8 位合作排序准确；${tail40.length} 家确定性排序完整；无凭据泄漏）。`
        : `完成 48 家机场核验：发现 ${errorCount} 个错误，${warnCount} 条警告。`,
    metrics: {
      totalProviders: providers.length,
      activeProviders: activeCount,
      riskIsolatedProviders: riskCount,
      coreEightVerified: issues.every((i) => i.code !== 'CORE_EIGHT_ORDER_ERROR'),
      tailDeterministicCount: tail40.length,
      sponsoredFlaggedCount: sponsoredCount,
      inviteParamUrlsCount: inviteParamCount,
      logoConfiguredCount: logoCount,
      credentialLeakCount: credentialHits.length,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在核验 data/providers.json (48 家机场完整度、排序、推广合规与风险隔离)...');
  }
  const report = runVerifyProviders();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
