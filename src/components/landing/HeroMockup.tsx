import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Receipt, Truck } from 'lucide-react';
import { usePrefersReducedMotion } from './motion';

/**
 * A live-feeling, HTML-built product preview (no screenshots, no external images).
 * Figures are illustrative demo data and are labelled as such inside the frame.
 */

type FeedItem = { id: number; icon: React.ElementType; tone: string; title: string; meta: string; amount?: string };

const EVENTS: Omit<FeedItem, 'id'>[] = [
  { icon: Receipt, tone: 'text-emerald-300 bg-emerald-400/10', title: "Pidol's Bakeshop · Davao", meta: 'Daily sales report submitted', amount: '₱18,420.00' },
  { icon: ClipboardCheck, tone: 'text-amber-300 bg-amber-400/10', title: "Pidol's Bakeshop · Angeles", meta: 'Supply order awaiting approval', amount: '₱12,656.00' },
  { icon: Receipt, tone: 'text-emerald-300 bg-emerald-400/10', title: 'Krispy Papi · Silang', meta: 'Daily sales report submitted', amount: '₱31,980.50' },
  { icon: Truck, tone: 'text-sky-300 bg-sky-400/10', title: "Pidol's Bakeshop · Zamboanga", meta: 'Flour & monggo delivery out today' },
  { icon: CheckCircle2, tone: 'text-emerald-300 bg-emerald-400/10', title: "Pidol's Bakeshop · Sto. Tomas", meta: 'Sales report approved by head office', amount: '₱9,371.02' },
  { icon: Receipt, tone: 'text-emerald-300 bg-emerald-400/10', title: "Pidol's Bakeshop · Dasmariñas", meta: 'Daily sales report submitted', amount: '₱14,208.75' },
];

const BARS = [42, 55, 48, 61, 58, 66, 72, 64, 70, 78, 74, 86];

export const HeroMockup: React.FC = () => {
  const reduced = usePrefersReducedMotion();
  const [feed, setFeed] = useState<FeedItem[]>(() => EVENTS.slice(0, 3).map((e, i) => ({ ...e, id: i })));
  const [count, setCount] = useState(3);

  useEffect(() => {
    if (reduced) return;
    const t = window.setInterval(() => {
      setCount((c) => {
        const next = EVENTS[c % EVENTS.length];
        setFeed((f) => [{ ...next, id: c }, ...f].slice(0, 4));
        return c + 1;
      });
    }, 2600);
    return () => window.clearInterval(t);
  }, [reduced]);

  return (
    <div className="relative" aria-label="Product preview with sample data" role="img">
      {/* window chrome */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0E1424] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/5">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <div className="ml-3 flex-1 truncate rounded bg-white/5 px-3 py-1 text-[11px] text-white/45">franchisehub.ph/head-office</div>
          <span className="rounded bg-[#F5B544]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#F5B544]">Sample data</span>
        </div>

        <div className="grid grid-cols-[148px_1fr] text-white">
          {/* mini sidebar */}
          <div className="hidden border-r border-white/10 p-3 sm:block">
            <p className="mb-3 text-[11px] font-semibold text-white">Pidol's family</p>
            {['Overview', 'Order approvals', 'Sales reviews', 'Royalties', 'Branches'].map((x, i) => (
              <div key={x} className={`mb-1 rounded px-2 py-1.5 text-[11px] ${i === 0 ? 'bg-white/10 text-white' : 'text-white/50'}`}>
                {x}
              </div>
            ))}
          </div>

          <div className="col-span-2 space-y-3 p-4 sm:col-span-1">
            <div className="grid grid-cols-3 gap-2">
              {[
                ['Network sales · 30d', '₱2.84M', '+6.2%'],
                ['Branches reporting today', '41 / 44', ''],
                ['Awaiting approval', '7', ''],
              ].map(([l, v, c]) => (
                <div key={l} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                  <p className="truncate text-[10px] text-white/50">{l}</p>
                  <p className="num mt-1 text-base font-semibold tracking-tight">{v}</p>
                  {c && <p className="num text-[10px] text-emerald-300">{c} vs prior</p>}
                </div>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-5">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 lg:col-span-2">
                <p className="text-[10px] text-white/50">Approved sales by week</p>
                <div className="mt-3 flex h-24 items-end gap-1">
                  {BARS.map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-[3px] bg-[#257de0] transition-[height] duration-700"
                      style={{ height: `${h}%`, opacity: i === BARS.length - 1 ? 1 : 0.55 + i * 0.03 }}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-white/[0.03] lg:col-span-3">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                  <p className="text-[10px] text-white/50">Live from branches</p>
                  <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                    <span className="lp-live-dot size-1.5 rounded-full bg-emerald-300" /> Live
                  </span>
                </div>
                <ul className="h-[168px] overflow-hidden">
                  {feed.map((e) => (
                    <li key={e.id} className="lp-feed-in flex items-center gap-2.5 border-b border-white/5 px-3 py-2 last:border-0">
                      <span className={`grid size-6 shrink-0 place-items-center rounded ${e.tone}`}>
                        <e.icon className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-medium">{e.title}</span>
                        <span className="block truncate text-[10px] text-white/50">{e.meta}</span>
                      </span>
                      {e.amount && <span className="num shrink-0 text-[11px] text-white/80">{e.amount}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* floating phone: the franchisee side of the same moment */}
      <div className="absolute -bottom-10 -left-6 hidden w-[184px] rounded-[22px] border border-white/10 bg-[#0E1424] p-2 shadow-2xl ring-1 ring-white/5 md:block">
        <div className="rounded-2xl bg-white p-3 text-[#111827]">
          <p className="text-[9px] font-medium text-[#6B7280]">Pidol's Bakeshop · Davao</p>
          <p className="mt-1 text-[12px] font-semibold leading-tight">Today's sales report</p>
          <div className="mt-2 space-y-1.5">
            {[
              ['Gross sales', '₱18,420.00'],
              ['Transactions', '612'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between rounded-md bg-[#F3F4F6] px-2 py-1.5 text-[10px]">
                <span className="text-[#6B7280]">{k}</span>
                <span className="num font-medium">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 rounded-md bg-[#1E3A8A] py-1.5 text-center text-[10px] font-medium text-white">Submit report</div>
          <p className="mt-1.5 text-center text-[9px] text-[#6B7280]">One screen, no spreadsheets</p>
        </div>
      </div>
    </div>
  );
};
