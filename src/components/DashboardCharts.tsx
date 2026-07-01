import React, { useMemo } from 'react';
import { Sale, Product } from '../types';

interface DashboardChartsProps {
  sales: Sale[];
  products: Product[];
}

export default function DashboardCharts({ sales, products }: DashboardChartsProps) {
  // 1. Prepare Daily Sales & Profit (Last 7 Days)
  const chartData7Days = useMemo(() => {
    const dataMap: { [key: string]: { dateStr: string; dateLabel: string; revenue: number; profit: number } } = {};
    
    // Initialize last 7 days
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dataMap[key] = { dateStr: key, dateLabel: label, revenue: 0, profit: 0 };
    }

    // Populate with actual sales
    sales.forEach(sale => {
      const key = sale.date.split('T')[0];
      if (dataMap[key]) {
        dataMap[key].revenue += sale.totalAmount;
        dataMap[key].profit += sale.totalProfit;
      }
    });

    return Object.values(dataMap);
  }, [sales]);

  // 2. Category Distribution
  const categoryData = useMemo(() => {
    const counts: { [key: string]: number } = {};
    products.forEach(p => {
      const cat = p.category || 'Uncategorized';
      counts[cat] = (counts[cat] || 0) + p.currentStock;
    });

    const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(counts).map(([name, stock]) => ({
      name,
      stock,
      percentage: Math.round((stock / total) * 100),
    })).sort((a, b) => b.stock - a.stock);
  }, [products]);

  // 3. Top Products sold
  const topProducts = useMemo(() => {
    const soldCounts: { [key: string]: { name: string; quantity: number; revenue: number } } = {};
    sales.forEach(sale => {
      sale.items.forEach(item => {
        if (!soldCounts[item.productId]) {
          soldCounts[item.productId] = { name: item.name, quantity: 0, revenue: 0 };
        }
        soldCounts[item.productId].quantity += item.quantity;
        soldCounts[item.productId].revenue += item.quantity * item.sellingPrice;
      });
    });

    return Object.values(soldCounts)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 4);
  }, [sales]);

  // SVG Chart Dimensions
  const height = 180;
  const paddingLeft = 40;
  const paddingRight = 10;
  const paddingTop = 15;
  const paddingBottom = 25;

  // Max value calculation for Daily chart scaling
  const maxVal = useMemo(() => {
    const maxRev = Math.max(...chartData7Days.map(d => d.revenue), 100);
    // Round up to nearest nice interval
    return Math.ceil(maxRev / 100) * 100;
  }, [chartData7Days]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Sales & Profit Trend */}
      <div id="sales-trend-chart-card" className="bg-white p-5 rounded-xl border border-zinc-200 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-1">
            <h3 className="font-semibold text-zinc-800 text-sm">7-Day Performance</h3>
            <div className="flex space-x-3 text-xs font-medium">
              <span className="flex items-center text-zinc-600">
                <span className="w-2.5 h-2.5 rounded-xs bg-zinc-800 mr-1 inline-block" />
                Revenue
              </span>
              <span className="flex items-center text-zinc-600">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 mr-1 inline-block" />
                Net Profit
              </span>
            </div>
          </div>
          <p className="text-xs text-zinc-500 mb-4">Daily checkout amounts and corresponding margin earnings</p>
        </div>

        <div className="relative h-48 w-full mt-2">
          {chartData7Days.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-zinc-400 text-xs">
              No sales recorded yet.
            </div>
          ) : (
            <svg className="w-full h-full" viewBox="0 0 400 200" preserveAspectRatio="none">
              {/* Y Axis Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = paddingTop + (height - paddingTop - paddingBottom) * (1 - ratio);
                const labelVal = Math.round(maxVal * ratio);
                return (
                  <g key={idx}>
                    <line
                      x1={paddingLeft}
                      y1={y}
                      x2={400 - paddingRight}
                      y2={y}
                      stroke="#f4f4f5"
                      strokeWidth="1"
                    />
                    <text
                      x={paddingLeft - 8}
                      y={y + 3}
                      fill="#a1a1aa"
                      fontSize="9"
                      textAnchor="end"
                      fontFamily="sans-serif"
                    >
                      GH₵{labelVal}
                    </text>
                  </g>
                );
              })}

              {/* Bars and Paths */}
              {chartData7Days.map((d, idx) => {
                const numDays = chartData7Days.length;
                const availableWidth = 400 - paddingLeft - paddingRight;
                const colWidth = availableWidth / numDays;
                const x = paddingLeft + (idx * colWidth) + (colWidth / 2);

                const revenueHeight = ((d.revenue / maxVal) * (height - paddingTop - paddingBottom)) || 0;
                const profitHeight = ((d.profit / maxVal) * (height - paddingTop - paddingBottom)) || 0;

                const rY = height - paddingBottom - revenueHeight;
                const pY = height - paddingBottom - profitHeight;

                const barWidth = Math.min(colWidth * 0.4, 16);

                return (
                  <g key={idx} className="group cursor-pointer">
                    {/* Revenue Bar */}
                    <rect
                      x={x - barWidth - 1}
                      y={rY}
                      width={barWidth}
                      height={revenueHeight}
                      fill="#27272a"
                      rx="2"
                      className="transition-all duration-200 group-hover:fill-zinc-700"
                    />
                    {/* Profit Bar */}
                    <rect
                      x={x + 1}
                      y={pY}
                      width={barWidth}
                      height={profitHeight}
                      fill="#10b981"
                      rx="2"
                      className="transition-all duration-200 group-hover:fill-emerald-400"
                    />

                    {/* X Axis Label */}
                    <text
                      x={x}
                      y={height - 8}
                      fill="#71717a"
                      fontSize="9"
                      textAnchor="middle"
                      fontFamily="sans-serif"
                    >
                      {d.dateLabel.split(',')[0]}
                    </text>

                    {/* Hover tooltip hint */}
                    <title>{`${d.dateLabel}\nRevenue: GH₵${d.revenue.toFixed(2)}\nProfit: GH₵${d.profit.toFixed(2)}`}</title>
                  </g>
                );
              })}
              
              {/* Bottom Base Line */}
              <line
                x1={paddingLeft}
                y1={height - paddingBottom}
                x2={400 - paddingRight}
                y2={height - paddingBottom}
                stroke="#e4e4e7"
                strokeWidth="1.5"
              />
            </svg>
          )}
        </div>
      </div>

      {/* 2. Category Share & Top Products */}
      <div id="analytics-breakdown-card" className="bg-white p-5 rounded-xl border border-zinc-200 shadow-xs flex flex-col md:flex-row md:space-x-6">
        {/* Left column: Categories */}
        <div className="flex-1 mb-4 md:mb-0">
          <h3 className="font-semibold text-zinc-800 text-sm mb-1">Stock by Category</h3>
          <p className="text-xs text-zinc-500 mb-4">Total items current share</p>

          <div className="space-y-3 max-h-44 overflow-y-auto pr-1">
            {categoryData.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">No categories registered.</p>
            ) : (
              categoryData.map((cat, idx) => {
                const colorMap = [
                  'bg-zinc-800',
                  'bg-emerald-500',
                  'bg-amber-500',
                  'bg-blue-500',
                  'bg-purple-500',
                  'bg-rose-500',
                ];
                const bgClass = colorMap[idx % colorMap.length];
                return (
                  <div key={cat.name} className="text-xs">
                    <div className="flex justify-between items-center text-zinc-700 font-medium mb-1">
                      <span className="flex items-center">
                        <span className={`w-2 h-2 rounded-full ${bgClass} mr-2`} />
                        {cat.name}
                      </span>
                      <span>
                        {cat.stock} items <span className="text-zinc-400 font-normal">({cat.percentage}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-zinc-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bgClass} transition-all duration-500`}
                        style={{ width: `${cat.percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Divider line on MD screens and above */}
        <div className="hidden md:block w-[1px] bg-zinc-100 self-stretch" />

        {/* Right column: Top Selling Products */}
        <div className="flex-1">
          <h3 className="font-semibold text-zinc-800 text-sm mb-1">Top-Selling Items</h3>
          <p className="text-xs text-zinc-500 mb-4">Top contributors to sales volume</p>

          <div className="space-y-3">
            {topProducts.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">Checkout items to see analytics.</p>
            ) : (
              topProducts.map((p, idx) => {
                const maxSold = Math.max(...topProducts.map(tp => tp.quantity), 1);
                const widthPercent = Math.min(100, Math.round((p.quantity / maxSold) * 100));
                return (
                  <div key={p.name} className="text-xs">
                    <div className="flex justify-between items-center text-zinc-700 mb-1">
                      <span className="font-medium truncate max-w-[120px]" title={p.name}>
                        {idx + 1}. {p.name}
                      </span>
                      <span className="font-semibold text-zinc-800">
                        {p.quantity} sold <span className="text-zinc-400 text-[10px] font-normal">(GH₵{p.revenue.toFixed(2)})</span>
                      </span>
                    </div>
                    <div className="w-full bg-zinc-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
