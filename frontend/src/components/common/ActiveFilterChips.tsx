import { Chip, Stack } from '@mui/material';

export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Removable chips summarising the filters currently applied. */
export const ActiveFilterChips = ({ filters }: { filters: ActiveFilter[] }) => {
  if (filters.length === 0) return null;
  return (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap aria-label="Active filters">
      {filters.map((f) => (
        <Chip
          key={f.key}
          size="small"
          label={f.label}
          onDelete={f.onRemove}
          color="primary"
          variant="outlined"
          sx={{ fontWeight: 500 }}
        />
      ))}
    </Stack>
  );
};
