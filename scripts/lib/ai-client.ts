import {
  fileExists,
  formatIsoDate,
  loadDotEnv,
  readJsonFile,
  writeJsonFile,
} from './utils.ts';
import type { AutomationConfig } from './content.ts';

export type AiProviderKind = 'openai-compatible' | 'gemini';

export interface AiAvailability {
  configured: boolean;
  provider?: AiProviderKind;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  dailyBudgetUsd: number;
  maxConcurrency: number;
  spentTodayUsd: number;
  remainingBudgetUsd: number;
  blockingReasons: string[];
}

interface BudgetLedger {
  byDate: Record<
    string,
    {
      spentUsd: number;
      calls: number;
      promptTokens: number;
      completionTokens: number;
    }
  >;
}

const BUDGET_LEDGER_PATH = 'reports/.ai-budget-ledger.json';
const DEFAULT_COST_PER_1K_INPUT_USD = 0.0025;
const DEFAULT_COST_PER_1K_OUTPUT_USD = 0.01;

export function readBudgetLedger(): BudgetLedger {
  if (!fileExists(BUDGET_LEDGER_PATH)) {
    return { byDate: {} };
  }
  try {
    const parsed = readJsonFile<BudgetLedger>(BUDGET_LEDGER_PATH);
    if (parsed && typeof parsed === 'object' && parsed.byDate) {
      return parsed;
    }
  } catch {
    // 损坏时重新初始化，避免阻塞只读流程
  }
  return { byDate: {} };
}

export function getSpentTodayUsd(today = formatIsoDate()): number {
  const ledger = readBudgetLedger();
  return ledger.byDate[today]?.spentUsd ?? 0;
}

export function recordBudgetUsage(
  promptTokens: number,
  completionTokens: number,
  estimatedUsd?: number
): number {
  const today = formatIsoDate();
  const ledger = readBudgetLedger();
  const cost =
    estimatedUsd ??
    (promptTokens / 1000) * DEFAULT_COST_PER_1K_INPUT_USD +
      (completionTokens / 1000) * DEFAULT_COST_PER_1K_OUTPUT_USD;
  const current = ledger.byDate[today] ?? {
    spentUsd: 0,
    calls: 0,
    promptTokens: 0,
    completionTokens: 0,
  };
  current.spentUsd = Number((current.spentUsd + cost).toFixed(6));
  current.calls += 1;
  current.promptTokens += promptTokens;
  current.completionTokens += completionTokens;
  ledger.byDate[today] = current;
  writeJsonFile(BUDGET_LEDGER_PATH, ledger);
  return cost;
}

export function inspectAiAvailability(
  config: AutomationConfig,
  overrideBudgetUsd?: number,
  overrideConcurrency?: number
): AiAvailability {
  loadDotEnv();
  const mapping = config.aiEnvMapping;

  const envBudget = Number(process.env[mapping.dailyBudgetUsdEnv]);
  const dailyBudgetUsd =
    overrideBudgetUsd ??
    (Number.isFinite(envBudget) && envBudget > 0
      ? envBudget
      : mapping.defaultDailyBudgetUsd);

  const envConc = Number(process.env[mapping.maxConcurrencyEnv]);
  const maxConcurrency =
    overrideConcurrency ??
    (Number.isFinite(envConc) && envConc > 0
      ? Math.floor(envConc)
      : mapping.defaultMaxConcurrency);

  const spentTodayUsd = getSpentTodayUsd();
  const remainingBudgetUsd = Math.max(
    0,
    Number((dailyBudgetUsd - spentTodayUsd).toFixed(4))
  );

  const openaiKey = process.env[mapping.openaiApiKeyEnv]?.trim() ?? '';
  const openaiModel = process.env[mapping.openaiModelEnv]?.trim() ?? '';
  const openaiBaseUrl = (
    process.env[mapping.openaiBaseUrlEnv]?.trim() || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '');

  const geminiKey = process.env[mapping.geminiApiKeyEnv]?.trim() ?? '';
  const geminiModel = process.env[mapping.geminiModelEnv]?.trim() ?? '';

  const blockingReasons: string[] = [];

  if (openaiKey && openaiModel) {
    if (remainingBudgetUsd <= 0) {
      blockingReasons.push(
        `今日 AI 预算已用尽 (已用 $${spentTodayUsd.toFixed(4)} / 上限 $${dailyBudgetUsd.toFixed(2)})`
      );
      return {
        configured: false,
        provider: 'openai-compatible',
        model: openaiModel,
        baseUrl: openaiBaseUrl,
        dailyBudgetUsd,
        maxConcurrency,
        spentTodayUsd,
        remainingBudgetUsd,
        blockingReasons,
      };
    }
    return {
      configured: true,
      provider: 'openai-compatible',
      model: openaiModel,
      baseUrl: openaiBaseUrl,
      apiKey: openaiKey,
      dailyBudgetUsd,
      maxConcurrency,
      spentTodayUsd,
      remainingBudgetUsd,
      blockingReasons,
    };
  }

  if (geminiKey && geminiModel) {
    if (remainingBudgetUsd <= 0) {
      blockingReasons.push(
        `今日 AI 预算已用尽 (已用 $${spentTodayUsd.toFixed(4)} / 上限 $${dailyBudgetUsd.toFixed(2)})`
      );
      return {
        configured: false,
        provider: 'gemini',
        model: geminiModel,
        dailyBudgetUsd,
        maxConcurrency,
        spentTodayUsd,
        remainingBudgetUsd,
        blockingReasons,
      };
    }
    return {
      configured: true,
      provider: 'gemini',
      model: geminiModel,
      apiKey: geminiKey,
      dailyBudgetUsd,
      maxConcurrency,
      spentTodayUsd,
      remainingBudgetUsd,
      blockingReasons,
    };
  }

  if (!openaiKey && !geminiKey) {
    blockingReasons.push(
      `未配置 ${mapping.openaiApiKeyEnv} 或 ${mapping.geminiApiKeyEnv}`
    );
  }
  if (openaiKey && !openaiModel) {
    blockingReasons.push(
      `已配置 ${mapping.openaiApiKeyEnv}，但未配置环境变量 ${mapping.openaiModelEnv}（禁止硬编码模型名）`
    );
  }
  if (geminiKey && !geminiModel) {
    blockingReasons.push(
      `已配置 ${mapping.geminiApiKeyEnv}，但未配置环境变量 ${mapping.geminiModelEnv}（禁止硬编码模型名）`
    );
  }

  return {
    configured: false,
    dailyBudgetUsd,
    maxConcurrency,
    spentTodayUsd,
    remainingBudgetUsd,
    blockingReasons,
  };
}

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface AiCompletionResponse {
  content: string;
  provider: AiProviderKind;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
}

export async function callAiCompletion(
  availability: AiAvailability,
  request: AiCompletionRequest
): Promise<AiCompletionResponse> {
  if (!availability.configured || !availability.apiKey || !availability.model || !availability.provider) {
    throw new Error(
      `AI 接口未就绪: ${availability.blockingReasons.join('；') || '未知配置缺失'}`
    );
  }

  if (availability.remainingBudgetUsd <= 0.01) {
    throw new Error(
      `剩余日预算不足 ($${availability.remainingBudgetUsd.toFixed(4)})，已拦截请求`
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    request.timeoutMs ?? 90_000
  );

  try {
    if (availability.provider === 'openai-compatible') {
      const endpoint = `${availability.baseUrl ?? 'https://api.openai.com/v1'}/chat/completions`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${availability.apiKey}`,
        },
        body: JSON.stringify({
          model: availability.model,
          temperature: request.temperature ?? 0.3,
          max_tokens: request.maxTokens ?? 4096,
          messages: [
            { role: 'system', content: request.systemPrompt },
            { role: 'user', content: request.userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(
          `OpenAI 兼容接口返回 HTTP ${resp.status}: ${errText.slice(0, 300)}`
        );
      }

      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = json.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error('OpenAI 兼容接口返回内容为空');
      }
      const promptTokens = json.usage?.prompt_tokens ?? Math.ceil(request.userPrompt.length / 2);
      const completionTokens = json.usage?.completion_tokens ?? Math.ceil(content.length / 2);
      const estimatedCostUsd = recordBudgetUsage(promptTokens, completionTokens);
      return {
        content,
        provider: 'openai-compatible',
        model: availability.model,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
      };
    }

    // Gemini generateContent API
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(availability.model)}:generateContent?key=${encodeURIComponent(availability.apiKey)}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: request.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: request.temperature ?? 0.3,
          maxOutputTokens: request.maxTokens ?? 4096,
        },
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(
        `Gemini 接口返回 HTTP ${resp.status}: ${errText.slice(0, 300)}`
      );
    }

    const json = (await resp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };
    const content =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';
    if (!content) {
      throw new Error('Gemini 接口返回内容为空');
    }
    const promptTokens =
      json.usageMetadata?.promptTokenCount ?? Math.ceil(request.userPrompt.length / 2);
    const completionTokens =
      json.usageMetadata?.candidatesTokenCount ?? Math.ceil(content.length / 2);
    const estimatedCostUsd = recordBudgetUsage(promptTokens, completionTokens);

    return {
      content,
      provider: 'gemini',
      model: availability.model,
      promptTokens,
      completionTokens,
      estimatedCostUsd,
    };
  } finally {
    clearTimeout(timeout);
  }
}
