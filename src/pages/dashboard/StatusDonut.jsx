import { Cell, Label, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { legendProps, tooltipProps } from './chartTheme';

// data = [{ key, name, color, value }]
// centerLabel = the small word under the total in the middle of the donut
export default function StatusDonut({ data, emptyText = 'Nothing to show yet.', centerLabel = 'Total' }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) return <p className="muted-text">{emptyText}</p>;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={95} paddingAngle={2} stroke="#fff" strokeWidth={2}>
          {data.map((d) => (
            <Cell key={d.key} fill={d.color} />
          ))}
          <Label
            position="center"
            content={({ viewBox }) => (
              <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="central">
                <tspan x={viewBox.cx} dy="-0.45em" className="donut-total">{total}</tspan>
                <tspan x={viewBox.cx} dy="1.7em" className="donut-label">{centerLabel}</tspan>
              </text>
            )}
          />
        </Pie>
        <Tooltip {...tooltipProps} />
        <Legend {...legendProps} />
      </PieChart>
    </ResponsiveContainer>
  );
}
