import path from 'node:path';
import { z } from 'zod';
import {
  finalizeStatus,
  formatIsoDate,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  walkFiles,
  writeJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  PlanSchema,
  ProviderSchema,
  type PlanEntry,
  type ProviderEntry,
} from './lib/content.ts';

const PriceHistorySnapshotSchema = z.object({
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currency: z.string(),
  totalProviders: z.number().int().nonnegative(),
  totalPlans: z.number().int().nonnegative(),
  entries: z.array(
    z.object({
      planId: z.string(),
      providerSlug: z.string(),
      planName: z.string(),
      cycle: z.enum(['monthly', 'yearly', 'one_time', 'trial']),
      price: z.number().min(0),
      trafficGb: z.number().positive(),
      recordedAt: z.string(),
    })
  ),
});

export interface PriceDiffItem {
  planId: string;
  providerSlug: string;
  planName: string;
  changeType: 'added' | 'removed' | 'price_up' | 'price_down' | 'traffic_changed';
  oldPrice?: number;
  newPrice?: number;
  oldTrafficGb?: number;
  newTrafficGb?: number;
}

export function runVerifyPricing(options?: {
  writeSnapshot?: boolean;
}): ScriptCheckReport & { diffs: PriceDiffItem[]; baselineSnapshot: string | null } {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];

  const providersRaw = readJsonFile<unknown[]>('data/providers.json');
  const providers: ProviderEntry[] = [];
  for (const item of providersRaw) {
    const res = ProviderSchema.safeParse(item);
    if (res.success) providers.push(res.data);
  }
  const providerMap = new Map(providers.map((p) => [p.slug, p]));

  const plansRaw = readJsonFile<unknown[]>('data/plans.json');
  const plans: PlanEntry[] = [];
  const seenPlanIds = new Set<string>();

  for (let i = 0; i < plansRaw.length; i += 1) {
    const parsed = PlanSchema.safeParse(plansRaw[i]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'PLAN_SCHEMA_ERROR',
        target: `plans[${i}]`,
        message: parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      });
      continue;
    }
    const plan = parsed.data;
    plans.push(plan);

    if (seenPlanIds.has(plan.id)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_PLAN_ID',
        target: plan.id,
        message: `套餐 ID 重复: ${plan.id}`,
      });
    }
    seenPlanIds.add(plan.id);

    const provider = providerMap.get(plan.providerSlug);
    if (!provider) {
      issues.push({
        level: 'error',
        code: 'ORPHAN_PLAN_PROVIDER',
        target: plan.id,
        message: `关联机场 slug 不存在: ${plan.providerSlug}`,
      });
    } else if (provider.riskStatus !== plan.riskStatus) {
      issues.push({
        level: 'error',
        code: 'PLAN_RISK_STATUS_MISMATCH',
        target: plan.id,
        message: `套餐 riskStatus (${plan.riskStatus}) 与机场主记录 (${provider.riskStatus}) 不一致`,
      });
    }

    // 1. 算术复算每 GB 成本
    if (plan.price === 0) {
      if (plan.costPerGb !== null && plan.costPerGb !== 0) {
        issues.push({
          level: 'error',
          code: 'FREE_PLAN_COST_NON_ZERO',
          target: plan.id,
          message: `免费套餐 costPerGb 应为 null 或 0，实际为 ${plan.costPerGb}`,
        });
      }
    } else {
      const effectiveTrafficGb =
        plan.cycle === 'yearly'
          ? plan.totalYearlyGb ?? plan.trafficGb * 12
          : plan.trafficGb;
      const expectedCost = plan.price / effectiveTrafficGb;

      if (plan.costPerGb === null) {
        issues.push({
          level: 'error',
          code: 'MISSING_COST_PER_GB',
          target: plan.id,
          message: `付费套餐缺少 costPerGb 算术字段 (预期约 ${expectedCost.toFixed(3)})`,
        });
      } else {
        const diff = Math.abs(plan.costPerGb - expectedCost);
        // 允许 2~3 位小数的正常舍入（例如 0.5333 -> 0.53）
        if (diff > 0.006) {
          issues.push({
            level: 'error',
            code: 'COST_PER_GB_MISMATCH',
            target: plan.id,
            message: `每 GB 成本算术不符: 记录 ¥${plan.costPerGb}, 复算 ¥${expectedCost.toFixed(4)} (${plan.price} / ${effectiveTrafficGb}GB)`,
          });
        }
      }
    }

    // 2. 月付 / 年付折算校验
    if (plan.cycle === 'yearly' && plan.monthlyEquiv !== null) {
      const expectedMonthly = plan.price / 12;
      const monthlyDiff = Math.abs(plan.monthlyEquiv - expectedMonthly);
      if (monthlyDiff > 0.1) {
        issues.push({
          level: 'error',
          code: 'YEARLY_MONTHLY_EQUIV_MISMATCH',
          target: plan.id,
          message: `年付折算月价不符: 记录 ${plan.monthlyEquiv} vs 计算 ${expectedMonthly.toFixed(2)}`,
        });
      } else if (monthlyDiff > 0.05) {
        issues.push({
          level: 'info',
          code: 'YEARLY_MONTHLY_TRUNCATION_NOTE',
          target: plan.id,
          message: `年付折算月价采用 1 位小数截断展示: 记录 ${plan.monthlyEquiv} vs 精确 ${expectedMonthly.toFixed(2)}`,
        });
      }
    }

    if (plan.yearlyPrice !== null && plan.yearlyMonthlyEquiv !== null) {
      const expectedYearlyMonthly = plan.yearlyPrice / 12;
      const attachedDiff = Math.abs(plan.yearlyMonthlyEquiv - expectedYearlyMonthly);
      if (attachedDiff > 0.1) {
        issues.push({
          level: 'error',
          code: 'ATTACHED_YEARLY_EQUIV_MISMATCH',
          target: plan.id,
          message: `附带年付折算月均价不符: 记录 ${plan.yearlyMonthlyEquiv} vs 计算 ${expectedYearlyMonthly.toFixed(2)}`,
        });
      }
      if (plan.yearlyMonthlyEquiv > plan.price + 0.01) {
        issues.push({
          level: 'warning',
          code: 'YEARLY_MORE_EXPENSIVE_THAN_MONTHLY',
          target: plan.id,
          message: `附带年付月均价 (¥${plan.yearlyMonthlyEquiv}) 高于月付单价 (¥${plan.price})`,
        });
      }
    }

    if (plan.firstOrderPrice !== null && plan.firstOrderPrice > plan.price) {
      issues.push({
        level: 'warning',
        code: 'FIRST_ORDER_EXCEEDS_BASE',
        target: plan.id,
        message: `首单特惠价 (¥${plan.firstOrderPrice}) 高于原价 (¥${plan.price})`,
      });
    }
  }

  // 3. 核对每家机场汇总字段与 plans.json 最低成本的一致性
  for (const provider of providers) {
    const pPlans = plans.filter((p) => p.providerSlug === provider.slug);
    if (pPlans.length === 0) {
      issues.push({
        level: 'error',
        code: 'PROVIDER_NO_PLANS',
        target: provider.slug,
        message: `机场 ${provider.name} 在 plans.json 中无任何套餐记录`,
      });
      continue;
    }

    const monthlyEquivs = pPlans
      .map((p) => p.monthlyEquiv)
      .filter((v): v is number => v !== null && v > 0);
    const computedStart =
      monthlyEquivs.length > 0 ? Math.min(...monthlyEquivs) : null;
    if (
      computedStart !== null &&
      provider.startingMonthlyPrice !== null &&
      Math.abs(computedStart - provider.startingMonthlyPrice) > 0.1
    ) {
      issues.push({
        level: 'warning',
        code: 'STARTING_PRICE_DIFF',
        target: provider.slug,
        message: `起始月均价与套餐明细有偏差: providers=${provider.startingMonthlyPrice}, plans最低=${computedStart}`,
      });
    }
  }

  // 4. 价格历史对比（读取 data/price-history/*.json）
  const snapshotFiles = walkFiles('data/price-history', ['.json']);
  let baselineSnapshot: string | null = null;
  const diffs: PriceDiffItem[] = [];

  if (snapshotFiles.length === 0) {
    issues.push({
      level: 'warning',
      code: 'NO_PRICE_HISTORY_SNAPSHOT',
      target: 'data/price-history',
      message: '未找到历史价格快照文件，无法比对价格异动',
    });
  } else {
    baselineSnapshot = snapshotFiles[snapshotFiles.length - 1] ?? null;
    if (baselineSnapshot) {
      const rawSnap = readJsonFile<unknown>(baselineSnapshot);
      const parsedSnap = PriceHistorySnapshotSchema.safeParse(rawSnap);
      if (!parsedSnap.success) {
        issues.push({
          level: 'error',
          code: 'INVALID_PRICE_SNAPSHOT',
          target: baselineSnapshot,
          message: parsedSnap.error.issues
            .map((e) => `${e.path.join('.')}: ${e.message}`)
            .join('; '),
        });
      } else {
        const snap = parsedSnap.data;
        const oldMap = new Map(snap.entries.map((e) => [e.planId, e]));
        const curMap = new Map(plans.map((p) => [p.id, p]));

        for (const plan of plans) {
          const prev = oldMap.get(plan.id);
          if (!prev) {
            diffs.push({
              planId: plan.id,
              providerSlug: plan.providerSlug,
              planName: plan.name,
              changeType: 'added',
              newPrice: plan.price,
              newTrafficGb: plan.trafficGb,
            });
          } else {
            if (Math.abs(plan.price - prev.price) > 0.001) {
              diffs.push({
                planId: plan.id,
                providerSlug: plan.providerSlug,
                planName: plan.name,
                changeType: plan.price > prev.price ? 'price_up' : 'price_down',
                oldPrice: prev.price,
                newPrice: plan.price,
              });
            }
            if (Math.abs(plan.trafficGb - prev.trafficGb) > 0.001) {
              diffs.push({
                planId: plan.id,
                providerSlug: plan.providerSlug,
                planName: plan.name,
                changeType: 'traffic_changed',
                oldTrafficGb: prev.trafficGb,
                newTrafficGb: plan.trafficGb,
              });
            }
          }
        }

        for (const prev of snap.entries) {
          if (!curMap.has(prev.planId)) {
            diffs.push({
              planId: prev.planId,
              providerSlug: prev.providerSlug,
              planName: prev.planName,
              changeType: 'removed',
              oldPrice: prev.price,
              oldTrafficGb: prev.trafficGb,
            });
          }
        }

        for (const d of diffs) {
          issues.push({
            level: 'info',
            code: `PRICE_DIFF_${d.changeType.toUpperCase()}`,
            target: d.planId,
            message: `套餐异动 (${d.changeType}): 价格 ${d.oldPrice ?? '-'} -> ${d.newPrice ?? '-'}, 流量 ${d.oldTrafficGb ?? '-'} -> ${d.newTrafficGb ?? '-'}`,
          });
        }
      }
    }
  }

  // 仅当明确传递 --write-snapshot 且确实发生实质异动时生成新月度快照（不覆盖已有历史文件）
  if (options?.writeSnapshot && diffs.length > 0) {
    const ym = formatIsoDate().slice(0, 7);
    const outPath = path.posix.join('data/price-history', `${ym}.json`);
    const snapshotPayload = {
      snapshotDate: formatIsoDate(),
      currency: 'CNY',
      totalProviders: providers.length,
      totalPlans: plans.length,
      entries: plans.map((p) => ({
        planId: p.id,
        providerSlug: p.providerSlug,
        planName: p.name,
        cycle: p.cycle,
        price: p.price,
        trafficGb: p.trafficGb,
        recordedAt: formatIsoDate(),
      })),
    };
    writeJsonFile(outPath, snapshotPayload);
  }

  const status = finalizeStatus(issues);
  return {
    script: 'verify-pricing.ts',
    title: '套餐每 GB 算术成本、周期折算与价格异动校验',
    status,
    executedAt,
    summary:
      status === 'passed'
        ? `已复算全部 ${plans.length} 档套餐每 GB 成本与周期折算；对比快照 ${baselineSnapshot ?? '无'} 共发现 ${diffs.length} 项价格/流量异动。`
        : `完成 ${plans.length} 档套餐核验：发现 ${issues.filter((i) => i.level === 'error').length} 个错误，${issues.filter((i) => i.level === 'warning').length} 条警告。`,
    metrics: {
      totalPlans: plans.length,
      coveredProviders: new Set(plans.map((p) => p.providerSlug)).size,
      baselineSnapshot: baselineSnapshot ?? 'none',
      priceAndTrafficDiffs: diffs.length,
    },
    issues,
    diffs,
    baselineSnapshot,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const writeSnapshot = args.flags.has('write-snapshot');
  if (!asJson) {
    logInfo('正在复算 data/plans.json 每 GB 成本并对比价格历史快照...');
  }
  const report = runVerifyPricing({ writeSnapshot });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
