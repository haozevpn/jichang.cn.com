import { z } from 'zod';
import { readJsonFile } from './utils.ts';

export const AutomationConfigSchema = z.object({
  projectName: z.string().min(1),
  siteUrl: z.string().url(),
  schedule: z.object({
    cronUtc: z.string().min(1),
    timezone: z.string().min(1),
    localScheduleDescription: z.string().min(1),
  }),
  weeklyLimits: z.object({
    maxNewArticles: z.number().int().min(1).max(20),
    maxReviewArticles: z.number().int().min(1).max(50),
    requireIndependentTopicValue: z.boolean(),
    reduceNewArticlesIfNoValueGap: z.boolean(),
  }),
  verificationTasks: z.record(z.string(), z.boolean()),
  dateModifiedPolicy: z.object({
    requireSubstantiveChange: z.boolean(),
    forbidMechanicalTimestampBump: z.boolean(),
    trackedFields: z.array(z.string()),
    ruleDescription: z.string(),
  }),
  buildPolicy: z.object({
    hostingPlatform: z.string(),
    buildCommand: z.string(),
    outputDirectory: z.string(),
    nodeVersion: z.string(),
    forbidAiInCloudflarePagesBuild: z.boolean(),
    forbidExternalResearchApiInBuild: z.boolean(),
    ruleDescription: z.string(),
  }),
  aiEnvMapping: z.object({
    openaiApiKeyEnv: z.string(),
    openaiBaseUrlEnv: z.string(),
    openaiModelEnv: z.string(),
    geminiApiKeyEnv: z.string(),
    geminiModelEnv: z.string(),
    dailyBudgetUsdEnv: z.string(),
    maxConcurrencyEnv: z.string(),
    defaultDailyBudgetUsd: z.number().positive(),
    defaultMaxConcurrency: z.number().int().positive(),
  }),
  indexNow: z.object({
    enabled: z.boolean(),
    endpoint: z.string().url(),
    hostEnv: z.string(),
    keyEnv: z.string(),
    keyLocationEnv: z.string(),
    submitOnlyChangedUrls: z.boolean(),
    triggerOnlyAfterProductionDeploy: z.boolean(),
    forbidGoogleIndexingApiForBlog: z.boolean(),
    googleIndexingApiNote: z.string(),
  }),
  qualityThresholds: z.object({
    minArticleChars: z.number().int().positive(),
    minCoreReviewChars: z.number().int().positive(),
    minDirectAnswerChars: z.number().int().positive(),
    titleJaccardWarnThreshold: z.number().min(0).max(1),
    bodyJaccardWarnThreshold: z.number().min(0).max(1),
    bodyJaccardErrorThreshold: z.number().min(0).max(1),
  }),
  paths: z.object({
    reportOutput: z.string(),
    changesOutput: z.string(),
    bootstrapState: z.string(),
    bootstrapStatus: z.string(),
    cronReadme: z.string(),
    lockFile: z.string(),
  }),
});

export type AutomationConfig = z.infer<typeof AutomationConfigSchema>;

export const ProviderSchema = z.object({
  slug: z.string().min(1),
  sourceIndex: z.number().int().min(1),
  displayOrder: z.number().int().min(1),
  isFeatured: z.boolean(),
  isFlagship: z.boolean(),
  tier: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  tagline: z.string().min(1),
  summary: z.string().min(1),
  lineType: z.string().min(1),
  lineCategory: z.string().min(1),
  protocols: z.array(z.string()).min(1),
  regions: z.array(z.string()).min(1),
  nodeCountLabel: z.string().min(1),
  peakBandwidthLabel: z.string().min(1),
  multiplier: z.string().min(1),
  deviceLimit: z.string().min(1),
  streamingUnlock: z.array(z.string()),
  aiUnlock: z.array(z.string()),
  hasCustomClient: z.boolean(),
  hasUnlimitedTimePlan: z.boolean(),
  hasTrialPlan: z.boolean(),
  hasCheapPlan: z.boolean(),
  refundPolicy: z.string().min(1),
  startingMonthlyPrice: z.number().nullable(),
  lowestMonthlyPackagePrice: z.number().nullable(),
  minCostPerGbMonthly: z.number().nullable(),
  couponCode: z.string().nullable(),
  couponDiscountRate: z.number().nullable(),
  couponNote: z.string(),
  registerUrl: z.string().url(),
  logo: z.string().nullable().optional(),
  isSponsored: z.boolean(),
  disclosure: z.string().min(1),
  riskStatus: z.enum(['active', 'defunct', 'high_risk']),
  riskWarning: z.string().nullable(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  verificationStatus: z.string().min(1),
  dataProvenance: z
    .object({
      priceSource: z.string().min(1),
      lineSpecSource: z.string().min(1),
      unlockEvidenceStatus: z.enum(['merchant_claimed', 'unavailable']),
      lastVerifiedSourceNote: z.string().min(1),
    })
    .optional(),
  supportedSubscriptionFormats: z.array(z.string()).optional(),
  compatibleClientSlugs: z.array(z.string()).optional(),
});

export type ProviderEntry = z.infer<typeof ProviderSchema>;

export const PlanSchema = z.object({
  id: z.string().min(1),
  providerSlug: z.string().min(1),
  providerName: z.string().min(1),
  riskStatus: z.enum(['active', 'defunct', 'high_risk']),
  name: z.string().min(1),
  cycle: z.enum(['monthly', 'yearly', 'one_time', 'trial']),
  price: z.number().min(0),
  currency: z.string().min(1),
  monthlyEquiv: z.number().nullable(),
  firstOrderPrice: z.number().nullable(),
  yearlyPrice: z.number().nullable(),
  yearlyMonthlyEquiv: z.number().nullable(),
  trafficGb: z.number().positive(),
  totalYearlyGb: z.number().nullable(),
  isUnlimitedTime: z.boolean(),
  costPerGb: z.number().nullable(),
  multiplier: z.string().min(1),
  deviceLimit: z.string().min(1),
  note: z.string(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceType: z.string().optional(),
  priceBasisNote: z.string().optional(),
});

export type PlanEntry = z.infer<typeof PlanSchema>;

export const CouponSchema = z.object({
  id: z.string().min(1),
  providerSlug: z.string().min(1),
  providerName: z.string().min(1),
  code: z.string().nullable(),
  discountRate: z.number().nullable(),
  discountLabel: z.string().min(1),
  note: z.string(),
  applicableScope: z.string().min(1),
  status: z.enum(['verified', 'expired', 'disabled']),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  registerUrl: z.string().url(),
  sourceType: z.string().optional(),
  verificationMethod: z.string().optional(),
  lastCheckedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expiryPolicy: z.string().optional(),
});

export type CouponEntry = z.infer<typeof CouponSchema>;

export const ClientSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  platforms: z.array(z.string()).min(1),
  architectures: z.array(z.string()).min(1),
  protocols: z.array(z.string()).min(1),
  coreEngine: z.string().min(1),
  developer: z.string().min(1),
  maintenanceStatus: z.enum(['active', 'archived', 'caution']),
  maintenanceLabel: z.string().min(1),
  officialRepoUrl: z.string().url(),
  officialDownloadUrl: z.string().url(),
  pricing: z.string().min(1),
  versionDisplay: z.string().min(1),
  summary: z.string().min(1),
  securityNote: z.string().min(1),
  recommendedFor: z.array(z.string()).min(1),
});

export type ClientEntry = z.infer<typeof ClientSchema>;

export const OperationalStatusSchema = z.object({
  providerSlug: z.string().min(1),
  providerName: z.string().min(1),
  status: z.enum(['operational', 'degraded_watch', 'high_risk_warning', 'confirmed_defunct']),
  lastCheckedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lastStatusChangeAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceType: z.enum(['official_portal_check', 'public_incident_record', 'merchant_announcement']),
  evidenceSummary: z.string().min(1),
  incidentHistory: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      event: z.string().min(1),
      severity: z.enum(['info', 'warning', 'critical']),
    })
  ),
  recommendedAction: z.string().min(1),
});

export type OperationalStatusEntry = z.infer<typeof OperationalStatusSchema>;

export const TestEvidenceSchema = z.object({
  generatedAt: z.string().min(1),
  evidencePolicy: z.string().min(1),
  records: z.array(
    z.object({
      providerSlug: z.string().min(1),
      providerName: z.string().min(1),
      evidenceGrade: z.enum(['probe_verified', 'screenshot_reference', 'public_spec_only', 'suspended_risk']),
      evidenceCount: z.number().int().nonnegative(),
      lastEvidenceDate: z.string().nullable(),
      probeStatusLabel: z.string().min(1),
      limitationNote: z.string().min(1),
      screenshots: z.array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          ispTag: z.string().min(1),
          backend: z.string().min(1),
          testedAt: z.string().min(1),
          nodeSummary: z.string().min(1),
          trafficConsumed: z.string().min(1),
          protocol: z.string().min(1),
          peakHighlight: z.string().min(1),
          summaryNote: z.string().min(1),
          imageSrc: z.string().startsWith('/'),
          width: z.number().int().positive(),
          height: z.number().int().positive(),
          sourceType: z.string().min(1),
          limitationNote: z.string().min(1),
        })
      ),
    })
  ),
});

export type TestEvidenceEntry = z.infer<typeof TestEvidenceSchema>;

export const ArticleTaskSchema = z.object({
  number: z.number().int().min(1),
  code: z.string().regex(/^ART-\d{3}$/),
  id: z.string().min(1),
  title: z.string().min(1),
  cluster: z.enum([
    'recommendations',
    'reviews',
    'clients',
    'wiki',
    'faq',
    'digital-life',
  ]),
  clusterLabel: z.string().min(1),
  primaryKeyword: z.string().min(1),
  searchIntent: z.enum(['informational', 'commercial', 'transactional', 'navigational']),
  sources: z.array(z.string()).min(1),
  bodyStatus: z.string().min(1),
  reviewStatus: z.string().min(1),
  canonicalUrl: z.string().startsWith('/'),
  pillarUrl: z.string().startsWith('/'),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type ArticleTaskEntry = z.infer<typeof ArticleTaskSchema>;

export const BenchmarkSummarySchema = z.object({
  generatedAt: z.string().min(1),
  methodology: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    dimensions: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        type: z.string().min(1),
        unit: z.string().min(1),
      })
    ).min(1),
  }),
  records: z.array(
    z.object({
      providerSlug: z.string().min(1),
      providerName: z.string().min(1),
      riskStatus: z.enum(['active', 'defunct', 'high_risk']),
      officialPeakBandwidth: z.string(),
      lineArchitecture: z.string(),
      multiplier: z.string(),
      minCostPerGbMonthly: z.number().nullable(),
      fieldTestStatus: z.enum(['pending_verification', 'verified', 'suspended']),
      evidenceGrade: z
        .enum(['probe_verified', 'screenshot_reference', 'public_spec_only', 'suspended_risk'])
        .optional(),
      evidenceCount: z.number().int().nonnegative().optional(),
      sourceRef: z.string().optional(),
      measuredLatencyMs: z.number().nullable(),
      measuredDownloadMbps: z.number().nullable(),
      measuredPacketLossPct: z.number().nullable(),
      testedAt: z.string().optional(),
      probeRegion: z.string().optional(),
      probeIsp: z.string().optional(),
      sampleCount: z.number().int().positive().optional(),
      note: z.string(),
    })
  ),
});

export type BenchmarkSummary = z.infer<typeof BenchmarkSummarySchema>;

export const ArticleFrontmatterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(4),
  description: z.string().min(20),
  cluster: z.enum([
    'recommendations',
    'reviews',
    'clients',
    'wiki',
    'faq',
    'digital-life',
  ]),
  primaryKeyword: z.string().min(1),
  secondaryKeywords: z.array(z.string()).default([]),
  searchIntent: z
    .enum(['informational', 'commercial', 'transactional', 'navigational'])
    .default('informational'),
  directAnswer: z.string().min(1),
  applicableConditions: z.string().optional(),
  relatedProviders: z.array(z.string()).default([]),
  relatedClients: z.array(z.string()).default([]),
  relatedTools: z.array(z.string()).default([]),
  sources: z
    .array(
      z.object({
        label: z.string(),
        url: z.string().optional(),
        note: z.string().optional(),
      })
    )
    .default([]),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isSubstantiveUpdate: z.boolean().default(false),
  featured: z.boolean().default(false),
  draft: z.boolean().default(false),
  canonicalPath: z.string().optional(),
  faqItems: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .default([]),
});

export const ProviderMdxFrontmatterSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  summaryVerdict: z.string().min(1),
  isCoreReview: z.boolean().default(false),
  pros: z.array(z.string()).default([]),
  cons: z.array(z.string()).default([]),
  buyingAdvice: z.string().min(1),
  targetAudience: z.array(z.string()).default([]),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updateLogs: z
    .array(
      z.object({
        date: z.string(),
        note: z.string(),
      })
    )
    .default([]),
  faqItems: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .default([]),
});

export const ClientMdxFrontmatterSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  installSteps: z.array(z.string()).default([]),
  faqItems: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .default([]),
});

export function loadAutomationConfig(): AutomationConfig {
  const raw = readJsonFile<unknown>('automation.config.json');
  return AutomationConfigSchema.parse(raw);
}

function unquoteYamlScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null' || trimmed === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\n/g, '\n')
      .replace(/\\\\/g, '\\');
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return splitInlineYamlArray(inner).map((part) => unquoteYamlScalar(part));
  }
  return trimmed;
}

function splitInlineYamlArray(inner: string): string[] {
  const items: string[] = [];
  let buf = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i] ?? '';
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < inner.length) {
        buf += ch + (inner[i + 1] ?? '');
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      buf += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
    } else if (ch === ',') {
      items.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim().length > 0) items.push(buf.trim());
  return items;
}

function splitKeyVal(line: string): [string, string] | null {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? '';
    if (quote) {
      if (ch === '\\' && quote === '"') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ':' && (i + 1 === line.length || line[i + 1] === ' ')) {
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }
  }
  return null;
}

export interface ParsedMdx {
  frontmatter: Record<string, unknown>;
  rawFrontmatter: string;
  body: string;
}

export function parseMdxDocument(rawContent: string): ParsedMdx {
  const normalized = rawContent.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    throw new Error('MDX 缺少标准起始 Frontmatter 分隔符 ---');
  }
  const endMarker = normalized.indexOf('\n---\n', 4);
  const endAtEof = endMarker === -1 && normalized.endsWith('\n---')
    ? normalized.length - 4
    : endMarker;
  if (endAtEof === -1) {
    throw new Error('MDX 缺少闭合 Frontmatter 分隔符 ---');
  }

  const rawFrontmatter = normalized.slice(4, endAtEof);
  const body = normalized.slice(endAtEof + 5);
  const lines = rawFrontmatter.split('\n');
  const data: Record<string, unknown> = {};

  let currentArrayKey: string | null = null;
  let currentObjectItem: Record<string, unknown> | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = rawLine.length - rawLine.trimStart().length;

    if (indent === 0) {
      currentArrayKey = null;
      currentObjectItem = null;
      const kv = splitKeyVal(trimmed);
      if (!kv) continue;
      const [key, val] = kv;
      if (val === '') {
        data[key] = [];
        currentArrayKey = key;
      } else {
        data[key] = unquoteYamlScalar(val);
      }
      continue;
    }

    if (currentArrayKey) {
      const targetArr = data[currentArrayKey] as unknown[];
      if (trimmed.startsWith('- ')) {
        const afterDash = trimmed.slice(2).trim();
        const nestedKv = splitKeyVal(afterDash);
        if (nestedKv) {
          const obj: Record<string, unknown> = {
            [nestedKv[0]]: unquoteYamlScalar(nestedKv[1]),
          };
          targetArr.push(obj);
          currentObjectItem = obj;
        } else {
          currentObjectItem = null;
          targetArr.push(unquoteYamlScalar(afterDash));
        }
      } else if (currentObjectItem) {
        const nestedKv = splitKeyVal(trimmed);
        if (nestedKv) {
          currentObjectItem[nestedKv[0]] = unquoteYamlScalar(nestedKv[1]);
        }
      }
    }
  }

  return { frontmatter: data, rawFrontmatter, body };
}

export function stripMdxSyntax(body: string): string {
  return body
    .replace(/^import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|`-]{1,3}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countReadableChars(text: string): number {
  const cleaned = stripMdxSyntax(text);
  return cleaned.replace(/\s+/g, '').length;
}

export function buildCharacterNgrams(input: string, n = 3): Set<string> {
  const normalized = input
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
  const result = new Set<string>();
  if (normalized.length === 0) return result;
  if (normalized.length <= n) {
    result.add(normalized);
    return result;
  }
  for (let i = 0; i <= normalized.length - n; i += 1) {
    result.add(normalized.slice(i, i + n));
  }
  return result;
}

export function computeJaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const token of smaller) {
    if (larger.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const CREDENTIAL_PATTERNS: ReadonlyArray<{ code: string; label: string; pattern: RegExp }> = [
  {
    code: 'CRED_OPENAI_KEY',
    label: '疑似 OpenAI API Key 硬编码',
    pattern: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{24,}\b/g,
  },
  {
    code: 'CRED_GOOGLE_KEY',
    label: '疑似 Google/Gemini API Key 硬编码',
    pattern: /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  },
  {
    code: 'CRED_AWS_KEY',
    label: '疑似 AWS Access Key 硬编码',
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
  },
  {
    code: 'CRED_GITHUB_TOKEN',
    label: '疑似 GitHub Token 硬编码',
    pattern: /\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g,
  },
  {
    code: 'CRED_PRIVATE_KEY',
    label: '疑似 PEM 私钥内容泄漏',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  },
  {
    code: 'CRED_ADMIN_SECRET',
    label: '疑似后台管理账号/密码明文泄漏',
    pattern: /(?:后台登录账号|后台账号|后台密码|管理员密码|adminPassword|admin_password|root_password)\s*[:：=]\s*["']?[^\s"'`]{3,}/gi,
  },
];

export function scanSensitiveCredentials(
  text: string
): Array<{ code: string; label: string; snippet: string }> {
  const hits: Array<{ code: string; label: string; snippet: string }> = [];
  for (const rule of CREDENTIAL_PATTERNS) {
    const matches = text.match(rule.pattern);
    if (matches && matches.length > 0) {
      hits.push({
        code: rule.code,
        label: rule.label,
        snippet: `${matches[0].slice(0, 12)}...`,
      });
    }
  }
  return hits;
}

const FORBIDDEN_CLAIM_PATTERNS: ReadonlyArray<{
  code: string;
  label: string;
  pattern: RegExp;
}> = [
  {
    code: 'FAKE_RATING_CLAIM',
    label: '疑似未经真实数据支撑的综合评分表述（禁止虚构评分）',
    pattern: /(?:本站|我们)?(?:综合评分|总评|实测评分)\s*[:：]?\s*(?:9\.\d|10(?:\.0)?)\s*\/\s*10/g,
  },
  {
    code: 'FAKE_SPEED_CLAIM',
    label: '疑似编造本地晚高峰实测延迟/速率断言（需核实是否来自真实外部探针）',
    pattern: /(?:本站实测三网晚高峰平均延迟|全国三网晚高峰跑满千兆实测如下)/g,
  },
  {
    code: 'RISK_PROVIDER_PROMO',
    label: '疑似向高危/跑路机场（奈云/隐云）提供购买引导',
    pattern: /(?:推荐购买|优惠购买|立刻入手|点击注册)\s*(?:奈云|隐云)/g,
  },
];

export function scanForbiddenClaims(
  text: string
): Array<{ code: string; label: string; snippet: string }> {
  const hits: Array<{ code: string; label: string; snippet: string }> = [];
  for (const rule of FORBIDDEN_CLAIM_PATTERNS) {
    const matches = text.match(rule.pattern);
    if (matches && matches.length > 0) {
      hits.push({
        code: rule.code,
        label: rule.label,
        snippet: matches[0],
      });
    }
  }
  return hits;
}

export function normalizePageUrlPath(rawPath: string): string {
  const noQuery = rawPath.split('#')[0]?.split('?')[0] ?? rawPath;
  if (noQuery === '' || noQuery === '/') return '/';
  const withLead = noQuery.startsWith('/') ? noQuery : `/${noQuery}`;
  const hasFileExt = /\.[a-z0-9]{1,8}$/i.test(withLead);
  if (hasFileExt) return withLead;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}
