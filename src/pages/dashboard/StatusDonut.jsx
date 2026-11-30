import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

// data = [{ key, name, color, value }]
export default function StatusDonut({ data, emptyText = 'Nothing to show yet.' }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) return <p className="muted-text">{emptyText}</p>;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={3}>
          {data.map((d) => (
            <Cell key={d.key} fill={d.color} />
          ))}
        </Pie>
        <Tooltip />
        <Legend formatter={(value) => <span style={{ color: '#475569' }}>{value}</span>} />
      </PieChart>
    </ResponsiveContainer>
  );
}