import {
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
  CouponSchema,
  ProviderSchema,
  type CouponEntry,
  type ProviderEntry,
} from './lib/content.ts';

const COUPON_CODE_REGEX = /^[A-Za-z0-9_-]{2,32}$/;

export function runCheckCoupons(): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];

  const providersRaw = readJsonFile<unknown[]>('data/providers.json');
  const providers: ProviderEntry[] = [];
  for (const item of providersRaw) {
    const parsed = ProviderSchema.safeParse(item);
    if (parsed.success) providers.push(parsed.data);
  }
  const providerMap = new Map(providers.map((p) => [p.slug, p]));

  const couponsRaw = readJsonFile<unknown[]>('data/coupons.json');
  const coupons: CouponEntry[] = [];
  const seenIds = new Set<string>();
  const seenProviderSlugs = new Set<string>();

  for (let i = 0; i < couponsRaw.length; i += 1) {
    const parsed = CouponSchema.safeParse(couponsRaw[i]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'COUPON_SCHEMA_ERROR',
        target: `coupons[${i}]`,
        message: parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      });
      continue;
    }
    const coupon = parsed.data;
    coupons.push(coupon);

    if (seenIds.has(coupon.id)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_COUPON_ID',
        target: coupon.id,
        message: `优惠记录 ID 重复: ${coupon.id}`,
      });
    }
    seenIds.add(coupon.id);
    seenProviderSlugs.add(coupon.providerSlug);

    // 1. 优惠码格式检查
    if (coupon.code !== null && !COUPON_CODE_REGEX.test(coupon.code)) {
      issues.push({
        level: 'error',
        code: 'INVALID_COUPON_CODE_FORMAT',
        target: coupon.id,
        message: `优惠码格式异常（含非法空格或字符）: "${coupon.code}"`,
      });
    }

    // 2. 折扣率检查
    if (coupon.discountRate !== null) {
      if (coupon.discountRate <= 0 || coupon.discountRate >= 1) {
        issues.push({
          level: 'error',
          code: 'INVALID_DISCOUNT_RATE',
          target: coupon.id,
          message: `折扣率必须在 (0, 1) 区间内，当前为 ${coupon.discountRate}`,
        });
      } else {
        const expectedFold = Number((coupon.discountRate * 10).toFixed(1));
        const foldMatch = coupon.discountLabel.match(/(\d+(?:\.\d+)?)\s*折/);
        if (foldMatch) {
          const labelFold = Number(foldMatch[1]);
          if (Math.abs(labelFold - expectedFold) > 0.15) {
            issues.push({
              level: 'error',
              code: 'DISCOUNT_LABEL_MISMATCH',
              target: coupon.id,
              message: `折扣文案 "${coupon.discountLabel}" 与折扣率 ${coupon.discountRate} 不一致`,
            });
          }
        }
      }
    }

    // 3. 关联机场正常在营状态检查
    const provider = providerMap.get(coupon.providerSlug);
    if (!provider) {
      issues.push({
        level: 'error',
        code: 'ORPHAN_COUPON_PROVIDER',
        target: coupon.id,
        message: `关联机场 slug 不存在: ${coupon.providerSlug}`,
      });
      continue;
    }

    if (provider.riskStatus !== 'active') {
      issues.push({
        level: 'error',
        code: 'RISK_PROVIDER_COUPON_FORBIDDEN',
        target: coupon.id,
        message: `风险/跑路机场 (${provider.name}, ${provider.riskStatus}) 严禁保留优惠码条目`,
      });
    }

    // 4. 与 providers.json 双向一致性检查
    if (provider.couponCode !== coupon.code) {
      issues.push({
        level: 'error',
        code: 'PROVIDER_COUPON_CODE_MISMATCH',
        target: coupon.providerSlug,
        message: `coupons.json (${coupon.code ?? 'null'}) 与 providers.json (${provider.couponCode ?? 'null'}) 优惠码不一致`,
      });
    }

    if (provider.couponDiscountRate !== coupon.discountRate) {
      issues.push({
        level: 'error',
        code: 'PROVIDER_DISCOUNT_RATE_MISMATCH',
        target: coupon.providerSlug,
        message: `coupons.json 折扣率 (${coupon.discountRate ?? 'null'}) 与 providers.json (${provider.couponDiscountRate ?? 'null'}) 不一致`,
      });
    }

    if (provider.registerUrl !== coupon.registerUrl) {
      issues.push({
        level: 'warning',
        code: 'COUPON_REGISTER_URL_DIFF',
        target: coupon.providerSlug,
        message: `优惠码注册链接与 providers.json 主注册链接不一致`,
      });
    }
  }

  // 检查 providers.json 中有优惠码但 coupons.json 遗漏的情况
  for (const p of providers) {
    if (p.couponCode !== null && !seenProviderSlugs.has(p.slug)) {
      issues.push({
        level: 'error',
        code: 'MISSING_COUPON_ENTRY',
        target: p.slug,
        message: `providers.json 中 ${p.name} 存在优惠码 ${p.couponCode}，但 coupons.json 未收录`,
      });
    }
  }

  const withCodeCount = coupons.filter((c) => c.code !== null).length;
  const status = finalizeStatus(issues);

  return {
    script: 'check-coupons.ts',
    title: '优惠码格式、折扣率与在营状态校验',
    status,
    executedAt,
    summary:
      status === 'passed'
        ? `全部 ${coupons.length} 条优惠信息（含 ${withCodeCount} 个专属优惠码）格式、折扣率与在营状态双向校验通过。`
        : `完成 ${coupons.length} 条优惠信息检查：发现 ${issues.filter((i) => i.level === 'error').length} 个错误，${issues.filter((i) => i.level === 'warning').length} 条警告。`,
    metrics: {
      totalCouponRecords: coupons.length,
      explicitPromoCodes: withCodeCount,
      tierDiscountPolicies: coupons.length - withCodeCount,
      verifiedStatusCount: coupons.filter((c) => c.status === 'verified').length,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在核验 data/coupons.json 与 providers.json 优惠折扣一致性...');
  }
  const report = runCheckCoupons();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
