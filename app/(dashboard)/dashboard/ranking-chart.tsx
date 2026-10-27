'use client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface RankingItem {
  produtoId: string;
  produtoNome: string;
  unidadeBase: string;
  totalVendido: number;
}

const COLORS = ['#D4A537', '#E8B94A', '#C4962E', '#B88725', '#F0C75C', '#A67920', '#D9AF3E', '#E0BC52', '#CDAB45', '#BF9A33'];

export default function RankingChart({ data }: { data: RankingItem[] }) {
  const chartData = (data ?? []).map((item: RankingItem, i: number) => ({
    name: item?.produtoNome?.length > 15 ? (item?.produtoNome?.substring(0, 15) + '...') : (item?.produtoNome ?? ''),
    vendido: item?.totalVendido ?? 0,
    unidade: item?.unidadeBase ?? '',
    color: COLORS[i % COLORS?.length] ?? '#D4A537',
  }));

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
          <XAxis
            type="number"
            tickLine={false}
            tick={{ fontSize: 10, fill: 'hsl(222, 10%, 55%)' }}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={120}
            tickLine={false}
            tick={{ fontSize: 10, fill: 'hsl(40, 20%, 92%)' }}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'hsl(222, 18%, 12%)',
              border: '1px solid hsl(222, 14%, 20%)',
              borderRadius: '8px',
              fontSize: 11,
              color: 'hsl(40, 20%, 92%)',
            }}
            formatter={(value: any, name: any, props: any) => [
              `${value} ${props?.payload?.unidade ?? ''}`,
              'Vendido',
            ]}
          />
          <Bar dataKey="vendido" radius={[0, 4, 4, 0]}>
            {chartData.map((entry: any, index: number) => (
              <Cell key={`cell-${index}`} fill={entry?.color ?? '#D4A537'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
