import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, ShieldAlert } from 'lucide-react';
import type { ClientRecord } from '../../utils/data';

interface ClientResourcesIslandProps {
  clients: ClientRecord[];
}

export default function ClientResourcesIsland({ clients }: ClientResourcesIslandProps) {
  const [platform, setPlatform] = useState<string>('all');

  const filtered = useMemo(() => {
    if (platform === 'all') return clients;
    return clients.filter((c) =>
      c.platforms.some((p) => p.toLowerCase().includes(platform.toLowerCase()))
    );
  }, [clients, platform]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'all', label: `全部客户端 (${clients.length})` },
            { id: 'Windows', label: 'Windows' },
            { id: 'macOS', label: 'macOS' },
            { id: 'iOS', label: 'iOS / iPadOS' },
            { id: 'Android', label: 'Android 安卓' },
            { id: 'Linux', label: 'Linux' },
            { id: 'OpenWrt', label: 'OpenWrt / 路由器' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPlatform(item.id)}
              className={`rounded-lg border px-3 py-1.5 font-bold transition-colors cursor-pointer ${
                platform === item.id
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--text-muted)]">全部指引均直连官方开源仓库或正版商店</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((client) => {
          const isArchived = client.maintenanceStatus === 'archived';
          const isCaution = client.maintenanceStatus === 'caution';
          return (
            <article
              key={client.slug}
              id={client.slug}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                isArchived
                  ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <a
                      href={`/clients/${client.slug}/`}
                      className="text-lg font-black text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                    >
                      {client.name}
                    </a>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      内核：{client.coreEngine} · 开发者：{client.developer}
                    </p>
                  </div>
                  {isArchived ? (
                    <span className="badge-danger">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      已停止维护
                    </span>
                  ) : isCaution ? (
                    <span className="badge-warning">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      分支维护提示
                    </span>
                  ) : (
                    <span className="badge-emerald">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      活跃维护
                    </span>
                  )}
                </div>

                <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">{client.summary}</p>

                <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-2.5 border border-[var(--border-subtle)]">
                    <dt className="text-[var(--text-muted)]">支持系统</dt>
                    <dd className="mt-0.5 font-semibold">{client.platforms.join(' / ')}</dd>
                  </div>
                  <div className="rounded-lg bg-[var(--bg-surface-subtle)] p-2.5 border border-[var(--border-subtle)]">
                    <dt className="text-[var(--text-muted)]">版本核验来源</dt>
                    <dd className="mt-0.5 font-semibold">{client.versionDisplay}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {client.protocols.map((proto) => (
                    <span
                      key={proto}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-num text-[11px] text-[var(--text-secondary)]"
                    >
                      {proto}
                    </span>
                  ))}
                </div>

                <p className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-xs text-[var(--text-muted)]">
                  🔒 安全提醒：{client.securityNote}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <a href={`/clients/${client.slug}/`} className="btn-outline px-3 py-1.5 text-xs min-h-[36px] no-underline">
                  查看安装与配置教程
                </a>
                <a
                  href={client.officialDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary px-3 py-1.5 text-xs min-h-[36px] no-underline"
                >
                  官方下载入口 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
