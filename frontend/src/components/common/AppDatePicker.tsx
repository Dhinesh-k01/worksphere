import { format, isValid, parseISO } from 'date-fns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

interface AppDatePickerProps {
  label: string;
  value?: string | null;
  onChange: (isoDate: string) => void;
  minDate?: string;
  maxDate?: string;
  error?: boolean;
  helperText?: string;
  disabled?: boolean;
  required?: boolean;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
  /** Shows an inline clear (x) button inside the field. */
  clearable?: boolean;
}

const toDateObj = (value?: string | null): Date | null => {
  if (!value) return null;
  const parsed = parseISO(value.slice(0, 10));
  return isValid(parsed) ? parsed : null;
};

export const AppDatePicker = ({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  error = false,
  helperText,
  disabled = false,
  required = false,
  fullWidth = true,
  size = 'medium',
  clearable = false,
}: AppDatePickerProps) => {
  return (
    <DatePicker
      label={label}
      value={toDateObj(value)}
      onChange={(nextDate) => {
        if (nextDate && isValid(nextDate)) {
          onChange(format(nextDate, 'yyyy-MM-dd'));
        } else {
          onChange('');
        }
      }}
      format="dd MMM yyyy"
      minDate={toDateObj(minDate) ?? undefined}
      maxDate={toDateObj(maxDate) ?? undefined}
      disabled={disabled}
      slotProps={{
        actionBar: {
          actions: ['today', 'clear'],
        },
        field: {
          clearable,
          onClear: () => onChange(''),
        },
        textField: {
          fullWidth,
          size,
          required,
          error,
          helperText,
        },
      }}
    />
  );
};
