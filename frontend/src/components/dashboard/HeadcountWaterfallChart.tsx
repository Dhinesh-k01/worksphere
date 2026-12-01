import { Box, Paper, Stack, Typography } from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WaterfallPoint } from '../../services/dashboardService';

export const HeadcountWaterfallChart = ({
  data,
  onStepClick,
}: {
  data: WaterfallPoint[];
  onStepClick?: (step: WaterfallPoint) => void;
}) => {
  let running = 0;
  const chartData = data.map((item) => {
    if (item.type === 'total') {
      running = item.value;
      return {
        step: item.step,
        base: 0,
        delta: item.value,
        rawValue: item.value,
        type: item.type,
      };
    }
    if (item.value >= 0) {
      const base = running;
      running += item.value;
      return {
        step: item.step,
        base,
        delta: item.value,
        rawValue: item.value,
        type: item.type,
      };
    }
    const absVal = Math.abs(item.value);
    const base = Math.max(0, running - absVal);
    running = base;
    return {
      step: item.step,
      base,
      delta: absVal,
      rawValue: item.value,
      type: item.type,
    };
  });

  const colorOf = (type: WaterfallPoint['type']) =>
    type === 'positive' ? '#16A34A' : type === 'negative' ? '#DC2626' : '#1E40AF';

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="h6">Employee Headcount Movement</Typography>
          <Typography variant="caption" color="text.secondary">
            Opening strength + joiners − exits = closing strength
          </Typography>
        </Box>
      </Stack>
      <Box sx={{ width: '100%', height: 240 }}>
        <ResponsiveContainer>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="step" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip
              formatter={(_val, _name, props) => {
                const raw = (props?.payload as { rawValue?: number })?.rawValue ?? 0;
                const prefix = raw > 0 && (props?.payload as { type?: string })?.type === 'positive' ? '+' : '';
                return [`${prefix}${raw} employees`, 'Headcount'];
              }}
            />
            <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
            <Bar
              dataKey="delta"
              stackId="wf"
              radius={[6, 6, 0, 0]}
              maxBarSize={52}
              onClick={(entry) => {
                const payload = entry as unknown as { step?: string; rawValue?: number; type?: WaterfallPoint['type'] };
                if (onStepClick && payload?.step && payload.type !== 'total') {
                  onStepClick({
                    step: payload.step,
                    value: payload.rawValue ?? 0,
                    type: payload.type ?? 'total',
                  });
                }
              }}
            >
              {chartData.map((entry, idx) => (
                <Cell
                  key={idx}
                  fill={colorOf(entry.type)}
                  style={{ cursor: onStepClick && entry.type !== 'total' ? 'pointer' : 'default' }}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Paper>
  );
};
