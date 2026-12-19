import fs from 'node:fs';
import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  logWarn,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  readTextFile,
  resolveRootPath,
  writeJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  ArticleTaskSchema,
  ClientSchema,
  ProviderSchema,
  loadAutomationConfig,
  type ArticleTaskEntry,
  type ClientEntry,
  type ProviderEntry,
} from './lib/content.ts';
import { inspectAiAvailability } from './lib/ai-client.ts';
import { generateSingleArticle } from './generate-article.ts';
import { reviewSingleArticleMdx } from './review-article.ts';

interface BootstrapTaskState {
  code: string;
  id: string;
  status:
    | 'completed_verified'
    | 'completed_with_warnings'
    | 'generated'
    | 'failed'
    | 'blocked_missing_ai_key'
    | 'pending';
  attempts: number;
  lastError?: string;
  updatedAt: string;
}

interface BootstrapStateFile {
  lastRunAt: string;
  aiConfigured: boolean;
  tasks: Record<string, BootstrapTaskState>;
}

interface LockPayload {
  pid: number;
  startedAt: string;
  command: string;
}

function isPidRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock(lockRelPath: string, force: boolean): {
  acquired: boolean;
  staleCleaned: boolean;
  reason?: string;
} {
  const fullPath = resolveRootPath(lockRelPath);
  let staleCleaned = false;

  if (fs.existsSync(fullPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as LockPayload;
      if (isPidRunning(existing.pid) && !force) {
        return {
          acquired: false,
          staleCleaned: false,
          reason: `检测到活跃并发任务锁 ${lockRelPath} (PID=${existing.pid}, 启动于 ${existing.startedAt})，请勿双开或使用 --force 覆盖`,
        };
      }
      staleCleaned = true;
      fs.unlinkSync(fullPath);
    } catch {
      staleCleaned = true;
      fs.unlinkSync(fullPath);
    }
  }

  const payload: LockPayload = {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    command: process.argv.join(' '),
  };
  fs.writeFileSync(fullPath, `${JSON.stringify(payload, null, 2)}\n`, {
    encoding: 'utf8',
    flag: 'wx',
  });
  return { acquired: true, staleCleaned };
}

function releaseLock(lockRelPath: string): void {
  const fullPath = resolveRootPath(lockRelPath);
  if (!fs.existsSync(fullPath)) return;
  try {
    const payload = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as LockPayload;
    if (payload.pid === process.pid) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // 忽略损坏锁文件清理异常
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runBootstrapContent(options?: {
  concurrency?: number;
  limit?: number;
  retry?: number;
  budgetUsd?: number;
  cluster?: string;
  dryRun?: boolean;
  force?: boolean;
}): Promise<ScriptCheckReport> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const issues: CheckIssue[] = [];
  const lockPath = config.paths.lockFile;

  const lockRes = acquireLock(lockPath, Boolean(options?.force));
  if (!lockRes.acquired) {
    return {
      script: 'bootstrap-content.ts',
      title: '150 篇文章批量初始化调度与断点续跑校验',
      status: 'failed',
      executedAt,
      summary: lockRes.reason ?? '无法获取任务锁',
      metrics: { lockAcquired: false },
      issues: [
        {
          level: 'error',
          code: 'LOCK_CONTENTION',
          target: lockPath,
          message: lockRes.reason ?? '并发锁占用',
        },
      ],
    };
  }

  if (lockRes.staleCleaned) {
    issues.push({
      level: 'warning',
      code: 'STALE_LOCK_CLEANED',
      target: lockPath,
      message: `检测到失效进程残留锁 ${lockPath}，已自动清理并接管执行`,
    });
  }

  const cleanupSignalHandler = (): void => {
    releaseLock(lockPath);
    process.exit(130);
  };
  process.once('SIGINT', cleanupSignalHandler);
  process.once('SIGTERM', cleanupSignalHandler);

  try {
    const rawTasks = readJsonFile<unknown[]>('data/article-tasks.json');
    const tasks: ArticleTaskEntry[] = [];
    for (let i = 0; i < rawTasks.length; i += 1) {
      const parsed = ArticleTaskSchema.safeParse(rawTasks[i]);
      if (!parsed.success) {
        issues.push({
          level: 'error',
          code: 'TASK_SCHEMA_ERROR',
          target: `article-tasks[${i}]`,
          message: parsed.error.issues
            .map((e) => `${e.path.join('.')}: ${e.message}`)
            .join('; '),
        });
      } else {
        tasks.push(parsed.data);
      }
    }

    const providers = readJsonFile<unknown[]>('data/providers.json')
      .map((item) => ProviderSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) => r.data);
    const clients = readJsonFile<unknown[]>('data/clients.json')
      .map((item) => ClientSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) => r.data);

    const prevState: BootstrapStateFile = fileExists(config.paths.bootstrapState)
      ? readJsonFile<BootstrapStateFile>(config.paths.bootstrapState)
      : { lastRunAt: executedAt, aiConfigured: false, tasks: {} };

    const availability = inspectAiAvailability(
      config,
      options?.budgetUsd,
      options?.concurrency
    );
    const concurrency = Math.max(1, Math.min(8, availability.maxConcurrency));
    const maxRetries = Math.max(0, options?.retry ?? 2);

    const nextState: BootstrapStateFile = {
      lastRunAt: executedAt,
      aiConfigured: availability.configured,
      tasks: { ...prevState.tasks },
    };

    // 1. 首先盘点并校验所有已落地 MDX，支持断点续跑识别
    const pendingTasks: ArticleTaskEntry[] = [];
    let completedVerified = 0;
    let completedWithWarnings = 0;

    for (const task of tasks) {
      if (options?.cluster && task.cluster !== options.cluster) continue;
      const mdxPath = `src/content/articles/${task.id}.mdx`;
      if (fileExists(mdxPath)) {
        const review = reviewSingleArticleMdx(mdxPath, readTextFile(mdxPath), config);
        const hasErrors = review.issues.some((i) => i.level === 'error');
        if (!hasErrors) {
          const hasWarnings = review.issues.some((i) => i.level === 'warning');
          if (hasWarnings) completedWithWarnings += 1;
          else completedVerified += 1;
          nextState.tasks[task.id] = {
            code: task.code,
            id: task.id,
            status: hasWarnings ? 'completed_with_warnings' : 'completed_verified',
            attempts: prevState.tasks[task.id]?.attempts ?? 0,
            updatedAt: executedAt,
          };
          continue;
        }
        issues.push({
          level: 'warning',
          code: 'EXISTING_MDX_NEEDS_REPAIR',
          target: mdxPath,
          message: `已存在 MDX 未通过本地审查，已纳入待修复队列`,
        });
      }
      pendingTasks.push(task);
    }

    const limitedPending =
      options?.limit && options.limit > 0
        ? pendingTasks.slice(0, options.limit)
        : pendingTasks;

    let generatedThisRun = 0;
    let failedThisRun = 0;
    let blockedCount = 0;

    // 2. 若未配置 AI Key，则不虚构任何 AI 调用，执行结构化状态记录与断点登记
    if (!availability.configured || options?.dryRun) {
      for (const task of limitedPending) {
        blockedCount += 1;
        nextState.tasks[task.id] = {
          code: task.code,
          id: task.id,
          status: availability.configured ? 'pending' : 'blocked_missing_ai_key',
          attempts: prevState.tasks[task.id]?.attempts ?? 0,
          lastError: availability.configured
            ? 'dry-run 模式跳过调用'
            : availability.blockingReasons.join('；'),
          updatedAt: executedAt,
        };
      }

      if (!availability.configured) {
        issues.push({
          level: 'info',
          code: 'BOOTSTRAP_LOCAL_CHECK_ONLY',
          message: `未检测到完整 AI 凭据 (${availability.blockingReasons.join('；')})；已完成本地 150 项任务结构化校验与已有 ${completedVerified + completedWithWarnings} 篇落地正文核查，未虚构 AI 生成。`,
        });
      }
    } else {
      // 3. 并发 Worker 池真实执行生产与失败指数退避重试
      let cursor = 0;
      let budgetStopped = false;

      const worker = async (): Promise<void> => {
        while (cursor < limitedPending.length && !budgetStopped) {
          const idx = cursor;
          cursor += 1;
          const task = limitedPending[idx];
          if (!task) break;

          let attempts = prevState.tasks[task.id]?.attempts ?? 0;
          let succeeded = false;
          let lastErr = '';

          for (let tryIdx = 0; tryIdx <= maxRetries; tryIdx += 1) {
            const curAvail = inspectAiAvailability(
              config,
              options?.budgetUsd,
              concurrency
            );
            if (!curAvail.configured) {
              budgetStopped = true;
              lastErr = curAvail.blockingReasons.join('；');
              break;
            }
            attempts += 1;
            try {
              const res = await generateSingleArticle({
                task,
                config,
                availability: curAvail,
                providers: providers as ProviderEntry[],
                clients: clients as ClientEntry[],
                overwrite: false,
                dryRun: false,
              });
              if (res.status === 'generated') {
                generatedThisRun += 1;
                succeeded = true;
                nextState.tasks[task.id] = {
                  code: task.code,
                  id: task.id,
                  status: 'generated',
                  attempts,
                  updatedAt: new Date().toISOString(),
                };
                break;
              }
              lastErr = res.message;
            } catch (err) {
              lastErr = err instanceof Error ? err.message : String(err);
            }
            if (tryIdx < maxRetries) {
              await sleep(500 * 2 ** tryIdx);
            }
          }

          if (!succeeded && !budgetStopped) {
            failedThisRun += 1;
            nextState.tasks[task.id] = {
              code: task.code,
              id: task.id,
              status: 'failed',
              attempts,
              lastError: lastErr,
              updatedAt: new Date().toISOString(),
            };
            issues.push({
              level: 'error',
              code: 'BOOTSTRAP_TASK_FAILED',
              target: task.id,
              message: `重试 ${maxRetries} 次后仍失败: ${lastErr}`,
            });
          } else if (budgetStopped) {
            blockedCount += 1;
            nextState.tasks[task.id] = {
              code: task.code,
              id: task.id,
              status: 'blocked_missing_ai_key',
              attempts,
              lastError: lastErr,
              updatedAt: new Date().toISOString(),
            };
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, limitedPending.length) }, () =>
          worker()
        )
      );
    }

    if (!options?.dryRun) {
      writeJsonFile(config.paths.bootstrapState, nextState);
      writeJsonFile(config.paths.bootstrapStatus, {
        generatedAt: executedAt,
        totalTasks: tasks.length,
        landedVerified: completedVerified,
        landedWithWarnings: completedWithWarnings,
        pendingMissingMdx: pendingTasks.length,
        generatedThisRun,
        failedThisRun,
        blockedMissingAiKey: blockedCount,
        aiStatus: {
          configured: availability.configured,
          provider: availability.provider ?? null,
          model: availability.model ?? null,
          dailyBudgetUsd: availability.dailyBudgetUsd,
          remainingBudgetUsd: inspectAiAvailability(config, options?.budgetUsd)
            .remainingBudgetUsd,
          blockingReasons: availability.blockingReasons,
        },
        concurrency,
        maxRetries,
      });
    }

    const status = finalizeStatus(issues);
    return {
      script: 'bootstrap-content.ts',
      title: '150 篇文章批量初始化调度与断点续跑校验',
      status,
      executedAt,
      summary: availability.configured
        ? `并发=${concurrency} 完成断点续跑：已有合格 ${completedVerified + completedWithWarnings} 篇，本轮生成 ${generatedThisRun} 篇，失败 ${failedThisRun} 篇，剩余待生成 ${Math.max(0, pendingTasks.length - generatedThisRun)} 篇。`
        : `已完成本地结构化校验与断点盘点（共 ${tasks.length} 项任务，已落地通过 ${completedVerified + completedWithWarnings} 篇，待 AI 生产 ${pendingTasks.length} 篇）；无 AI Key 故未发起外部生成调用。`,
      metrics: {
        totalTasks: tasks.length,
        landedVerified: completedVerified,
        landedWithWarnings: completedWithWarnings,
        pendingTasks: pendingTasks.length,
        generatedThisRun,
        failedThisRun,
        blockedCount,
        concurrency,
        aiConfigured: availability.configured,
        lockProtected: true,
      },
      issues,
    };
  } finally {
    process.removeListener('SIGINT', cleanupSignalHandler);
    process.removeListener('SIGTERM', cleanupSignalHandler);
    releaseLock(lockPath);
  }
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const concRaw = args.options.get('concurrency');
  const limitRaw = args.options.get('limit');
  const retryRaw = args.options.get('retry');
  const budgetRaw = args.options.get('budget');
  const cluster = args.options.get('cluster');

  if (!asJson) {
    logInfo('正在启动文章内容库初始化检查与断点续跑调度 (带 .bootstrap.lock 锁保护)...');
  }

  const report = await runBootstrapContent({
    concurrency: concRaw ? Number(concRaw) : undefined,
    limit: limitRaw ? Number(limitRaw) : undefined,
    retry: retryRaw ? Number(retryRaw) : undefined,
    budgetUsd: budgetRaw ? Number(budgetRaw) : undefined,
    cluster,
    dryRun: args.flags.has('dry-run'),
    force: args.flags.has('force'),
  });

  if (report.status === 'warning' && !asJson) {
    logWarn(report.summary);
  }
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
