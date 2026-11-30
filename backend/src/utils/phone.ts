import { ApiError } from './ApiError.js';

export interface CountryOption {
  code: string;
  iso: string;
  name: string;
}

export const SUPPORTED_COUNTRY_CODES: CountryOption[] = [
  { code: '+91', iso: 'IN', name: 'India' },
  { code: '+1', iso: 'US', name: 'United States / Canada' },
  { code: '+44', iso: 'UK', name: 'United Kingdom' },
  { code: '+61', iso: 'AU', name: 'Australia' },
  { code: '+971', iso: 'AE', name: 'United Arab Emirates' },
  { code: '+65', iso: 'SG', name: 'Singapore' },
  { code: '+49', iso: 'DE', name: 'Germany' },
  { code: '+33', iso: 'FR', name: 'France' },
  { code: '+81', iso: 'JP', name: 'Japan' },
];

const VALID_CODES = new Set(SUPPORTED_COUNTRY_CODES.map((c) => c.code));

export interface NormalizedPhone {
  countryCode: string;
  mobileNumber: string;
  phoneE164: string;
}

export const normalizeAndValidatePhone = (
  rawCountryCode: string | undefined,
  rawMobileNumber: string
): NormalizedPhone => {
  const countryCode = (rawCountryCode || '+91').trim();
  if (!VALID_CODES.has(countryCode)) {
    throw new ApiError(400, `Unsupported country code: ${countryCode}`);
  }

  const trimmedMobile = rawMobileNumber.trim();
  if (trimmedMobile.startsWith('+')) {
    throw new ApiError(
      400,
      'Do not include the country code inside the mobile number field'
    );
  }

  if (/[a-zA-Z]/.test(trimmedMobile)) {
    throw new ApiError(400, 'Mobile number must contain only numeric digits');
  }

  const digits = trimmedMobile.replace(/[\s\-()]/g, '');

  if (countryCode === '+91') {
    if (!/^\d{10}$/.test(digits)) {
      throw new ApiError(
        400,
        'Indian mobile number must be exactly 10 digits'
      );
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      throw new ApiError(
        400,
        'Invalid Indian mobile number. Must start with 6, 7, 8, or 9'
      );
    }
  } else if (!/^\d{6,15}$/.test(digits)) {
    throw new ApiError(
      400,
      'Mobile number must contain between 6 and 15 numeric digits'
    );
  }

  return {
    countryCode,
    mobileNumber: digits,
    phoneE164: `${countryCode}${digits}`,
  };
};
