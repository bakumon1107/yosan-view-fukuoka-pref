'use client';

/**
 * 外部の検査・監査の結果（表示専用）。会計検査院の指摘を先に、指摘のない審査・監査の結果を後に並べる。
 * 設計: docs/local-gov/tasks/20261204_0418_会計検査院の指摘と基金の設置目的の設計.md
 */
import type { LocalAudit, LocalGovIndex } from '@/types/local-gov';
import { formatManYen } from '@/client/lib/local-gov-yen';

function Item({ a, index }: { a: LocalAudit; index: LocalGovIndex }) {
  const src = index.sources.find(s => s.id === a.source);
  const where = `${a.report}（PDF の ${a.page} ページ目）`;
  return (
    <li className={`space-y-1 rounded-lg border px-3 py-2 ${a.finding ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-mirai-border bg-card'}`}>
      <p className="text-[11px]">
        <span className="font-bold">{a.body}</span>・{a.kind}
        {a.ministry && `（所管: ${a.ministry}）`}
      </p>
      <p className="font-bold">{a.title}</p>
      {a.amount !== undefined && (
        <p>
          {a.amount_label}: <b>{formatManYen(a.amount)}</b>（福岡県の分）
        </p>
      )}
      <p>{a.summary}</p>
      {a.funds.length > 0 && (
        <p className="text-[11px]">
          関係する基金: {a.funds.join('・')}
          {a.fund_note && `（${a.fund_note}）`}
        </p>
      )}
      <p className="text-[11px]">
        出典:{' '}
        {src ? (
          <a href={src.url} className="text-primary-accent underline" target="_blank" rel="noreferrer" title={src.title}>
            {where}
          </a>
        ) : (
          where
        )}
      </p>
    </li>
  );
}

export function AuditsSection({ audits, index }: { audits: LocalAudit[]; index: LocalGovIndex }) {
  const findings = audits.filter(a => a.finding);
  const others = audits.filter(a => !a.finding);
  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold">外部の検査・監査</h2>
      <p className="text-xs text-mirai-text-muted">
        県の外の目による検査・監査の結果のうち、県が対象になったもの・基金に関わるものを、報告書から写しています。
        文言（要旨の元の文）と額（千円の書き方）は、書き出すときに報告書のそのページの文字と突き合わせて確かめています。要旨はこのサイトの言い換えです。
      </p>
      {findings.length > 0 && (
        <>
          <h3 className="text-sm font-bold">指摘（{findings.length} 件）</h3>
          <ul className="space-y-2 text-xs">
            {findings.map(a => (
              <Item key={a.id} a={a} index={index} />
            ))}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <>
          <h3 className="text-sm font-bold">基金への指摘のなかった審査・監査</h3>
          <ul className="space-y-2 text-xs">
            {others.map(a => (
              <Item key={a.id} a={a} index={index} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
