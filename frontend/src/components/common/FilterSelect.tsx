import { IconButton, InputAdornment, MenuItem, TextField, Tooltip } from '@mui/material';
import ClearIcon from '@mui/icons-material/Clear';

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** Label of the "no filter" option. */
  allLabel?: string;
  disabled?: boolean;
}

/**
 * Small, full-width, clearable select used in filter bars. Shares height and
 * styling with AppDatePicker size="small" so filter rows line up exactly.
 */
export const FilterSelect = ({
  label,
  value,
  options,
  onChange,
  allLabel = 'All',
  disabled,
}: FilterSelectProps) => (
  <TextField
    select
    size="small"
    fullWidth
    label={label}
    value={value}
    disabled={disabled}
    onChange={(e) => onChange(e.target.value)}
    InputLabelProps={{ shrink: true }}
    sx={{ minWidth: 160 }}
    SelectProps={{
      displayEmpty: true,
      renderValue: (selected) => {
        if (!selected) return allLabel;
        const found = options.find((o) => o.value === selected);
        return found ? found.label : String(selected);
      },
      endAdornment: value ? (
        <InputAdornment position="end" sx={{ mr: 3 }}>
          <Tooltip title={`Clear ${label.toLowerCase()}`}>
            <IconButton
              size="small"
              aria-label={`Clear ${label}`}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
            >
              <ClearIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </InputAdornment>
      ) : undefined,
    }}
  >
    <MenuItem value="">{allLabel}</MenuItem>
    {options.map((o) => (
      <MenuItem key={o.value} value={o.value}>
        {o.label}
      </MenuItem>
    ))}
  </TextField>
);
