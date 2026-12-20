import providersRaw from '../../data/providers.json';
import plansRaw from '../../data/plans.json';
import couponsRaw from '../../data/coupons.json';
import clientsRaw from '../../data/clients.json';
import operationalStatusRaw from '../../data/operational-status.json';
import testEvidenceRaw from '../../data/test-evidence.json';
import articleTasksRaw from '../../data/article-tasks.json';
import benchmarkSummaryRaw from '../../data/benchmarks/summary.json';

export interface ProviderDataProvenance {
  priceSource: string;
  lineSpecSource: string;
  unlockEvidenceStatus: 'merchant_claimed' | 'unavailable';
  lastVerifiedSourceNote: string;
}

export interface ProviderRecord {
  slug: string;
  sourceIndex: number;
  displayOrder: number;
  isFeatured: boolean;
  isFlagship: boolean;
  tier: string;
  name: string;
  englishName: string;
  tagline: string;
  summary: string;
  lineType: string;
  lineCategory: string;
  protocols: string[];
  regions: string[];
  nodeCountLabel: string;
  peakBandwidthLabel: string;
  multiplier: string;
  deviceLimit: string;
  streamingUnlock: string[];
  aiUnlock: string[];
  hasCustomClient: boolean;
  hasUnlimitedTimePlan: boolean;
  hasTrialPlan: boolean;
  hasCheapPlan: boolean;
  refundPolicy: string;
  startingMonthlyPrice: number | null;
  lowestMonthlyPackagePrice: number | null;
  minCostPerGbMonthly: number | null;
  couponCode: string | null;
  couponDiscountRate: number | null;
  couponNote: string;
  registerUrl: string;
  logo?: string | null;
  isSponsored: boolean;
  disclosure: string;
  riskStatus: 'active' | 'defunct' | 'high_risk';
  riskWarning: string | null;
  verifiedAt: string;
  verificationStatus: string;
  dataProvenance?: ProviderDataProvenance;
  supportedSubscriptionFormats?: string[];
  compatibleClientSlugs?: string[];
}

export interface PlanRecord {
  id: string;
  providerSlug: string;
  providerName: string;
  riskStatus: string;
  name: string;
  cycle: 'monthly' | 'yearly' | 'one_time' | 'trial';
  price: number;
  currency: string;
  monthlyEquiv: number | null;
  firstOrderPrice: number | null;
  yearlyPrice: number | null;
  yearlyMonthlyEquiv: number | null;
  trafficGb: number;
  totalYearlyGb: number | null;
  isUnlimitedTime: boolean;
  costPerGb: number | null;
  multiplier: string;
  deviceLimit: string;
  note: string;
  verifiedAt: string;
  sourceType?: string;
  priceBasisNote?: string;
}

export interface CouponRecord {
  id: string;
  providerSlug: string;
  providerName: string;
  code: string | null;
  discountRate: number | null;
  discountLabel: string;
  note: string;
  applicableScope: string;
  status: string;
  verifiedAt: string;
  registerUrl: string;
  sourceType?: string;
  verificationMethod?: string;
  lastCheckedAt?: string;
  expiryPolicy?: string;
}

export interface ClientRecord {
  slug: string;
  name: string;
  category: string;
  platforms: string[];
  architectures: string[];
  protocols: string[];
  coreEngine: string;
  developer: string;
  maintenanceStatus: 'active' | 'archived' | 'caution';
  maintenanceLabel: string;
  officialRepoUrl: string;
  officialDownloadUrl: string;
  pricing: string;
  versionDisplay: string;
  summary: string;
  securityNote: string;
  recommendedFor: string[];
}

export interface OperationalIncident {
  date: string;
  event: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface OperationalStatusRecord {
  providerSlug: string;
  providerName: string;
  status: 'operational' | 'degraded_watch' | 'high_risk_warning' | 'confirmed_defunct';
  lastCheckedAt: string;
  lastStatusChangeAt: string;
  sourceType: 'official_portal_check' | 'public_incident_record' | 'merchant_announcement';
  evidenceSummary: string;
  incidentHistory: OperationalIncident[];
  recommendedAction: string;
}

export interface SpeedtestScreenshotItem {
  id: string;
  label: string;
  ispTag: string;
  backend: string;
  testedAt: string;
  nodeSummary: string;
  trafficConsumed: string;
  protocol: string;
  peakHighlight: string;
  summaryNote: string;
  imageSrc: string;
  width: number;
  height: number;
  sourceType: string;
  limitationNote: string;
}

export interface TestEvidenceRecord {
  providerSlug: string;
  providerName: string;
  evidenceGrade: 'probe_verified' | 'screenshot_reference' | 'public_spec_only' | 'suspended_risk';
  evidenceCount: number;
  lastEvidenceDate: string | null;
  probeStatusLabel: string;
  limitationNote: string;
  screenshots: SpeedtestScreenshotItem[];
}

export interface TestEvidenceDataset {
  generatedAt: string;
  evidencePolicy: string;
  records: TestEvidenceRecord[];
}

export interface ArticleTaskRecord {
  number: number;
  code: string;
  id: string;
  title: string;
  cluster: string;
  clusterLabel: string;
  primaryKeyword: string;
  searchIntent: string;
  sources: string[];
  bodyStatus: string;
  reviewStatus: string;
  canonicalUrl: string;
  pillarUrl: string;
  publishedAt: string;
  updatedAt: string;
}

export const allProviders: ProviderRecord[] = providersRaw as ProviderRecord[];
export const activeProviders: ProviderRecord[] = allProviders.filter((p) => p.riskStatus === 'active');
export const riskProviders: ProviderRecord[] = allProviders.filter((p) => p.riskStatus !== 'active');
export const coreEightProviders: ProviderRecord[] = activeProviders.filter((p) => p.displayOrder <= 8);

export const providerLogoMap: Record<string, string> = Object.fromEntries(
  allProviders
    .filter((p): p is ProviderRecord & { logo: string } => typeof p.logo === 'string' && p.logo.length > 0)
    .map((p) => [p.slug, p.logo])
);

export const allPlans: PlanRecord[] = plansRaw as PlanRecord[];
export const activePlans: PlanRecord[] = allPlans.filter((pl) => pl.riskStatus === 'active');

export const allCoupons: CouponRecord[] = couponsRaw as CouponRecord[];
export const activeCoupons: CouponRecord[] = allCoupons.filter((c) => c.status === 'verified');

export const allClients: ClientRecord[] = clientsRaw as ClientRecord[];

export const allOperationalStatuses: OperationalStatusRecord[] =
  operationalStatusRaw as OperationalStatusRecord[];
export const operationalStatusMap: Record<string, OperationalStatusRecord> = Object.fromEntries(
  allOperationalStatuses.map((s) => [s.providerSlug, s])
);

export const testEvidenceData: TestEvidenceDataset = testEvidenceRaw as TestEvidenceDataset;
export const testEvidenceMap: Record<string, TestEvidenceRecord> = Object.fromEntries(
  testEvidenceData.records.map((r) => [r.providerSlug, r])
);

export const allArticleTasks: ArticleTaskRecord[] = articleTasksRaw as ArticleTaskRecord[];
export const benchmarkSummary = benchmarkSummaryRaw;

const activeMonthlyPackagePrices = activeProviders
  .map((p) => p.lowestMonthlyPackagePrice)
  .filter((v): v is number => v !== null && v > 0);
const activeStartingMonthlyPrices = activeProviders
  .map((p) => p.startingMonthlyPrice)
  .filter((v): v is number => v !== null && v > 0);
const activeMinCosts = activeProviders
  .map((p) => p.minCostPerGbMonthly)
  .filter((v): v is number => v !== null && v > 0);

export const SITE_METRICS = {
  totalProviders: allProviders.length,
  activeProviders: activeProviders.length,
  riskProviders: riskProviders.length,
  dedicatedProviders: activeProviders.filter((p) => p.lineCategory === 'dedicated').length,
  bgpProviders: activeProviders.filter((p) => p.lineCategory === 'bgp').length,
  transitProviders: activeProviders.filter((p) => p.lineCategory === 'transit').length,
  hybridProviders: activeProviders.filter((p) => p.lineCategory === 'hybrid').length,
  cheapProviders: activeProviders.filter((p) => p.hasCheapPlan).length,
  unlimitedProviders: activeProviders.filter((p) => p.hasUnlimitedTimePlan).length,
  trialProviders: activeProviders.filter((p) => p.hasTrialPlan).length,
  customClientProviders: activeProviders.filter((p) => p.hasCustomClient).length,
  totalPlans: allPlans.length,
  activePlans: activePlans.length,
  activeCoupons: activeCoupons.length,
  clientsCount: allClients.length,
  articlesCount: allArticleTasks.length,
  evidenceProvidersCount: testEvidenceData.records.filter((r) => r.evidenceCount > 0).length,
  lowestMonthlyPackagePrice: activeMonthlyPackagePrices.length > 0 ? Math.min(...activeMonthlyPackagePrices) : 5.9,
  lowestStartingMonthlyPrice: activeStartingMonthlyPrices.length > 0 ? Math.min(...activeStartingMonthlyPrices) : 5.83,
  minCostPerGbMonthly: activeMinCosts.length > 0 ? Math.min(...activeMinCosts) : 0.01,
} as const;

export function getProviderBySlug(slug: string): ProviderRecord | undefined {
  return allProviders.find((p) => p.slug === slug);
}

export function getPlansByProvider(slug: string): PlanRecord[] {
  return allPlans.filter((p) => p.providerSlug === slug);
}

export function getCouponByProvider(slug: string): CouponRecord | undefined {
  return allCoupons.find((c) => c.providerSlug === slug);
}

export function getClientBySlug(slug: string): ClientRecord | undefined {
  return allClients.find((c) => c.slug === slug);
}

export function getOperationalStatusBySlug(slug: string): OperationalStatusRecord | undefined {
  return operationalStatusMap[slug];
}

export function getTestEvidenceByProvider(slug: string): TestEvidenceRecord | undefined {
  return testEvidenceMap[slug];
}

export function getCompatibleClientsForProvider(slug: string): ClientRecord[] {
  const provider = getProviderBySlug(slug);
  if (!provider || provider.riskStatus !== 'active') return [];
  if (provider.compatibleClientSlugs && provider.compatibleClientSlugs.length > 0) {
    return provider.compatibleClientSlugs
      .map((cSlug) => getClientBySlug(cSlug))
      .filter((c): c is ClientRecord => Boolean(c));
  }
  return allClients.filter(
    (c) =>
      c.maintenanceStatus !== 'archived' &&
      c.protocols.some((cp) => provider.protocols.includes(cp))
  );
}

export function getCompatibleProvidersForClient(slug: string, limit = 8): ProviderRecord[] {
  return activeProviders
    .filter((p) => p.compatibleClientSlugs?.includes(slug))
    .sort((a, b) => (a.minCostPerGbMonthly ?? 999) - (b.minCostPerGbMonthly ?? 999))
    .slice(0, limit);
}

export function formatOperationalStatusLabel(status: OperationalStatusRecord['status']): string {
  switch (status) {
    case 'operational':
      return '正常在营';
    case 'degraded_watch':
      return '波动观察';
    case 'high_risk_warning':
      return '高危预警';
    case 'confirmed_defunct':
      return '已确认跑路';
  }
}

export function formatCycleLabel(cycle: PlanRecord['cycle']): string {
  switch (cycle) {
    case 'monthly':
      return '月付';
    case 'yearly':
      return '年付';
    case 'one_time':
      return '不限时 / 一次性';
    case 'trial':
      return '试用体验';
  }
}

export function formatCurrency(val: number | null): string {
  if (val === null) return '—';
  if (val === 0) return '¥0 / 免费';
  return `¥${Number.isInteger(val) ? val : val.toFixed(2).replace(/0$/, '')}`;
}
