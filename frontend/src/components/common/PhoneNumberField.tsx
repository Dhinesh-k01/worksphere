import {
  Box,
  FormControl,
  FormHelperText,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from '@mui/material';
import { Clear as ClearIcon } from '@mui/icons-material';
import { Controller, Control, FieldErrors, FieldValues, Path } from 'react-hook-form';

export interface CountryCodeOption {
  code: string;
  label: string;
  country: string;
}

export const COUNTRY_CODE_OPTIONS: CountryCodeOption[] = [
  { code: '+91', label: 'India (+91)', country: 'IN' },
  { code: '+1', label: 'US / Canada (+1)', country: 'US' },
  { code: '+44', label: 'UK (+44)', country: 'GB' },
  { code: '+61', label: 'Australia (+61)', country: 'AU' },
  { code: '+65', label: 'Singapore (+65)', country: 'SG' },
  { code: '+971', label: 'UAE (+971)', country: 'AE' },
  { code: '+49', label: 'Germany (+49)', country: 'DE' },
  { code: '+33', label: 'France (+33)', country: 'FR' },
  { code: '+81', label: 'Japan (+81)', country: 'JP' },
];

interface PhoneNumberFieldProps<T extends FieldValues> {
  control: Control<T>;
  errors: FieldErrors<T>;
  countryCodeName?: Path<T>;
  mobileNumberName?: Path<T>;
  label?: string;
  required?: boolean;
  disabled?: boolean;
}

export const PhoneNumberField = <T extends FieldValues>({
  control,
  errors,
  countryCodeName = 'countryCode' as Path<T>,
  mobileNumberName = 'mobileNumber' as Path<T>,
  label = 'Mobile Number',
  required = true,
  disabled = false,
}: PhoneNumberFieldProps<T>) => {
  const countryCodeError = errors[countryCodeName]?.message as string | undefined;
  const mobileError = errors[mobileNumberName]?.message as string | undefined;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '170px 1fr' },
        gap: 1.5,
        alignItems: 'flex-start',
      }}
    >
      <Controller
        name={countryCodeName}
        control={control}
        render={({ field }) => (
          <FormControl fullWidth size="small" error={Boolean(countryCodeError)} disabled={disabled}>
            <InputLabel id={`${countryCodeName}-label`}>Country Code</InputLabel>
            <Select
              {...field}
              labelId={`${countryCodeName}-label`}
              label="Country Code"
              value={field.value || '+91'}
            >
              {COUNTRY_CODE_OPTIONS.map((opt) => (
                <MenuItem key={opt.code} value={opt.code}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
            {countryCodeError && <FormHelperText>{countryCodeError}</FormHelperText>}
          </FormControl>
        )}
      />

      <Controller
        name={mobileNumberName}
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            value={field.value ?? ''}
            onChange={(e) => {
              // Strip non-digits and prevent entering a second country code
              const digitsOnly = e.target.value.replace(/\D/g, '');
              field.onChange(digitsOnly);
            }}
            label={required ? `${label} *` : label}
            placeholder="9876543210"
            size="small"
            fullWidth
            disabled={disabled}
            error={Boolean(fieldState.error || mobileError)}
            helperText={
              fieldState.error?.message ||
              mobileError ||
              'Enter digits only without country code'
            }
            inputProps={{
              inputMode: 'numeric',
              pattern: '[0-9]*',
              maxLength: 15,
              'aria-label': label,
            }}
            InputProps={{
              endAdornment: field.value ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Clear mobile number"
                    onClick={() => field.onChange('')}
                    edge="end"
                    disabled={disabled}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            }}
          />
        )}
      />
    </Box>
  );
};
