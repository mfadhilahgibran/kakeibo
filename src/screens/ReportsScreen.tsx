import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AnimatedRupiah } from '../components/AnimatedRupiah';
import { useDashboard } from '../hooks/useKakeiboData';
import { formatRupiah } from '../utils/currency';
import { CATEGORY_META, formatMonthYear, shiftMonth } from '../utils/format';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

export function ReportsScreen() {
  const now = new Date();
  const [period, setPeriod] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const { summary, loading } = useDashboard(period);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (loading) return;
      const cards = containerRef.current?.querySelectorAll('.kb-reveal');
      if (!cards || cards.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          cards,
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            duration: 0.34,
            stagger: 0.06,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [loading, period.year, period.month] },
  );

  const chartData = (summary?.categoryBreakdown ?? [])
    .filter((item) => item.amount > 0)
    .map((item) => ({
      name: item.label,
      value: item.amount,
      percentage: item.percentage,
      color: CATEGORY_META[item.category].color,
    }));

  const netCashflow = (summary?.monthIncome ?? 0) - (summary?.monthExpense ?? 0);

  return (
    <div ref={containerRef} className="space-y-5">
      <header className="pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5EFE0]">Laporan Kakeibo</h1>
      </header>

      {/* Pemilih Bulan & Tahun */}
      <div className="glass-panel flex items-center justify-between px-2 py-1.5">
        <button
          type="button"
          onClick={() => setPeriod((p) => shiftMonth(p, -1))}
          aria-label="Bulan sebelumnya"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F5EFE0]/80 hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="tabular-nums text-sm font-semibold text-[#F5EFE0]">
          {formatMonthYear(period.year, period.month)}
        </span>
        <button
          type="button"
          onClick={() => setPeriod((p) => shiftMonth(p, 1))}
          aria-label="Bulan berikutnya"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F5EFE0]/80 hover:bg-white/10"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Ringkasan Arus Kas Bulanan */}
      <section aria-label="Ringkasan arus kas bulanan" className="kb-reveal glass-hero p-5">
        <div className="grid grid-cols-2 divide-x divide-white/15">
          <div className="pr-3">
            <p className="text-xs text-[#F5EFE0]/72">Pemasukan</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#9FD49B]">
              {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.monthIncome} />}
            </p>
          </div>
          <div className="pl-3.5">
            <p className="text-xs text-[#F5EFE0]/72">Pengeluaran</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#F4A292]">
              {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.monthExpense} />}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs">
          <span className="text-[#F5EFE0]/75">Selisih bulan ini</span>
          <span
            className={`tabular-nums text-sm font-bold ${
              netCashflow >= 0 ? 'text-[#9FD49B]' : 'text-[#F4A292]'
            }`}
          >
            <AnimatedRupiah value={netCashflow} prefix={netCashflow > 0 ? '+' : ''} />
          </span>
        </div>
      </section>

      {/* Donut 4 Kategori Kakeibo */}
      <section aria-labelledby="report-donut-heading" className="kb-reveal glass-tile p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="report-donut-heading" className="text-base font-semibold text-[#F5EFE0]">
            Komposisi Pengeluaran
          </h2>
          <span className="text-xs text-[#F5EFE0]/76">Transfer tidak dihitung</span>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-[#F5EFE0]/85">
              Belum ada pengeluaran di {formatMonthYear(period.year, period.month)}
            </p>
            <p className="mt-1 text-xs text-[#F5EFE0]/76">
              Catat pengeluaran dengan salah satu dari 4 kategori Kakeibo untuk melihat grafik
              donut di sini.
            </p>
          </div>
        ) : (
          <div className="relative mt-3 h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={220} minWidth={200}>
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={92}
                  paddingAngle={3}
                  stroke="rgba(21, 29, 48, 0.7)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatRupiah(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: '#1B253C',
                    border: '1px solid rgba(245, 239, 224, 0.25)',
                    borderRadius: '14px',
                    color: '#F5EFE0',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: '#F5EFE0' }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Total di tengah donut */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] text-[#F5EFE0]/76">Total</span>
              <span className="tabular-nums mt-0.5 text-sm font-bold text-[#F5EFE0]">
                {summary ? formatRupiah(summary.monthExpense) : 'Rp 0'}
              </span>
            </div>
          </div>
        )}

        {/* Rincian 4 kategori (aksesibel tanpa mengandalkan warna saja) */}
        <ul className="mt-4 space-y-3">
          {(summary?.categoryBreakdown ?? []).map((item) => {
            const meta = CATEGORY_META[item.category];
            return (
              <li key={item.category}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-[#F5EFE0]">{item.label}</span>
                    <span className="truncate text-[#F5EFE0]/76">{meta.hint}</span>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <span className="font-semibold text-[#F5EFE0]">
                      {formatRupiah(item.amount)}
                    </span>
                    <span className="ml-2 text-[#F5EFE0]/76">{item.percentage}%</span>
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: meta.color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Posisi Kekayaan Bersih */}
      <section aria-labelledby="report-networth-heading" className="kb-reveal glass-tile p-5">
        <h2 id="report-networth-heading" className="text-base font-semibold text-[#F5EFE0]">
          Posisi Kekayaan Bersih
        </h2>
        <dl className="mt-3.5 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-[#F5EFE0]/75">Total saldo kantong</dt>
            <dd className="tabular-nums font-semibold text-[#F5EFE0]">
              {summary ? formatRupiah(summary.totalBalance) : 'Rp 0'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#F5EFE0]/75">Piutang berjalan (+)</dt>
            <dd className="tabular-nums font-semibold text-[#A3C6EF]">
              {summary ? formatRupiah(summary.totalReceivable) : 'Rp 0'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#F5EFE0]/75">Hutang berjalan (-)</dt>
            <dd className="tabular-nums font-semibold text-[#F0C674]">
              {summary ? formatRupiah(summary.totalDebt) : 'Rp 0'}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-2.5">
            <dt className="font-semibold text-[#F5EFE0]">Kekayaan bersih</dt>
            <dd className="tabular-nums text-base font-bold text-[#F5EFE0]">
              {summary ? <AnimatedRupiah value={summary.netWorth} /> : 'Rp 0'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
