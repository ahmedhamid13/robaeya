export interface CountryOption {
  code: string; // ISO-3166-1 alpha-2 uppercase
  nameAr: string;
  dialCode: string; // digits without leading '+'
  mobileExample: string; // national format example (without dial code)
  mobileRegex: RegExp; // validates national significant number (without leading 0 or dial code)
  center: { lat: number; lng: number };
}

export const DEFAULT_COUNTRY_CODE = "EG";

export const COUNTRIES: CountryOption[] = [
  {
    code: "EG",
    nameAr: "مصر",
    dialCode: "20",
    mobileExample: "01012345678",
    mobileRegex: /^1[0125]\d{8}$/,
    center: { lat: 31.2016, lng: 29.9032 },
  },
  {
    code: "SA",
    nameAr: "السعودية",
    dialCode: "966",
    mobileExample: "0501234567",
    mobileRegex: /^5\d{8}$/,
    center: { lat: 24.7136, lng: 46.6753 },
  },
  {
    code: "AE",
    nameAr: "الإمارات",
    dialCode: "971",
    mobileExample: "0501234567",
    mobileRegex: /^5[024568]\d{7}$/,
    center: { lat: 25.2048, lng: 55.2708 },
  },
  {
    code: "KW",
    nameAr: "الكويت",
    dialCode: "965",
    mobileExample: "50123456",
    mobileRegex: /^[569]\d{7}$/,
    center: { lat: 29.3759, lng: 47.9774 },
  },
  {
    code: "QA",
    nameAr: "قطر",
    dialCode: "974",
    mobileExample: "50123456",
    mobileRegex: /^[3567]\d{7}$/,
    center: { lat: 25.2854, lng: 51.531 },
  },
  {
    code: "BH",
    nameAr: "البحرين",
    dialCode: "973",
    mobileExample: "36123456",
    mobileRegex: /^[36]\d{7}$/,
    center: { lat: 26.2285, lng: 50.586 },
  },
  {
    code: "OM",
    nameAr: "عُمان",
    dialCode: "968",
    mobileExample: "91234567",
    mobileRegex: /^[79]\d{7}$/,
    center: { lat: 23.588, lng: 58.3829 },
  },
  {
    code: "JO",
    nameAr: "الأردن",
    dialCode: "962",
    mobileExample: "0791234567",
    mobileRegex: /^7[789]\d{7}$/,
    center: { lat: 31.9539, lng: 35.9106 },
  },
  {
    code: "PS",
    nameAr: "فلسطين",
    dialCode: "970",
    mobileExample: "0591234567",
    mobileRegex: /^5[69]\d{7}$/,
    center: { lat: 31.7683, lng: 35.2137 },
  },
  {
    code: "LB",
    nameAr: "لبنان",
    dialCode: "961",
    mobileExample: "71123456",
    mobileRegex: /^(?:3\d{6}|7[01689]\d{6}|81\d{6})$/,
    center: { lat: 33.8938, lng: 35.5018 },
  },
  {
    code: "SY",
    nameAr: "سوريا",
    dialCode: "963",
    mobileExample: "0931234567",
    mobileRegex: /^9\d{8}$/,
    center: { lat: 33.5138, lng: 36.2765 },
  },
  {
    code: "IQ",
    nameAr: "العراق",
    dialCode: "964",
    mobileExample: "07701234567",
    mobileRegex: /^7[3-9]\d{8}$/,
    center: { lat: 33.3152, lng: 44.3661 },
  },
  {
    code: "YE",
    nameAr: "اليمن",
    dialCode: "967",
    mobileExample: "771234567",
    mobileRegex: /^7[01378]\d{7}$/,
    center: { lat: 15.3694, lng: 44.191 },
  },
  {
    code: "SD",
    nameAr: "السودان",
    dialCode: "249",
    mobileExample: "0912345678",
    mobileRegex: /^[19]\d{8}$/,
    center: { lat: 15.5007, lng: 32.5599 },
  },
  {
    code: "LY",
    nameAr: "ليبيا",
    dialCode: "218",
    mobileExample: "0912345678",
    mobileRegex: /^9[1-6]\d{7}$/,
    center: { lat: 32.8872, lng: 13.1913 },
  },
  {
    code: "TN",
    nameAr: "تونس",
    dialCode: "216",
    mobileExample: "20123456",
    mobileRegex: /^[2459]\d{7}$/,
    center: { lat: 36.8065, lng: 10.1815 },
  },
  {
    code: "DZ",
    nameAr: "الجزائر",
    dialCode: "213",
    mobileExample: "0551234567",
    mobileRegex: /^[567]\d{8}$/,
    center: { lat: 36.7538, lng: 3.0588 },
  },
  {
    code: "MA",
    nameAr: "المغرب",
    dialCode: "212",
    mobileExample: "0612345678",
    mobileRegex: /^[67]\d{8}$/,
    center: { lat: 34.0209, lng: -6.8416 },
  },
  {
    code: "MR",
    nameAr: "موريتانيا",
    dialCode: "222",
    mobileExample: "22123456",
    mobileRegex: /^[234]\d{7}$/,
    center: { lat: 18.0735, lng: -15.9582 },
  },
  {
    code: "SO",
    nameAr: "الصومال",
    dialCode: "252",
    mobileExample: "612345678",
    mobileRegex: /^[67][1-9]\d{7}$/,
    center: { lat: 2.0469, lng: 45.3182 },
  },
  {
    code: "DJ",
    nameAr: "جيبوتي",
    dialCode: "253",
    mobileExample: "77123456",
    mobileRegex: /^77\d{6}$/,
    center: { lat: 11.5721, lng: 43.1456 },
  },
  {
    code: "KM",
    nameAr: "جزر القمر",
    dialCode: "269",
    mobileExample: "3212345",
    mobileRegex: /^3\d{6}$/,
    center: { lat: -11.7172, lng: 43.2473 },
  },
];

export function getCountryByCode(code?: string | null): CountryOption {
  const upper = (code ?? DEFAULT_COUNTRY_CODE).trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === upper) ?? COUNTRIES[0];
}

function normalizePhoneDigits(raw: string): string {
  // Strip invisible Unicode bidi/LTR/RTL formatting marks (often copied from WhatsApp/iOS Contacts)
  // and convert Arabic-Indic (٠-٩) / Persian (۰-۹) digits to ASCII digits
  return raw
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\u00A0]/g, "")
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .trim();
}

/**
 * Validates and formats an optional mobile phone number strictly according to
 * the user's selected Arab country. Returns canonical E.164 (e.g. "+201012345678")
 * or null when empty.
 */
export function validateAndFormatMobilePhone(
  rawInput: string | null | undefined,
  countryCode?: string | null
): { ok: true; e164: string | null } | { ok: false; error: string } {
  const normalized = normalizePhoneDigits(rawInput ?? "");
  if (!normalized) {
    return { ok: true, e164: null };
  }

  const country = getCountryByCode(countryCode);
  // Strip spaces, dashes, dots, parentheses
  let cleaned = normalized.replace(/[\s\-().]/g, "");

  // Reject any remaining non-digit characters (except leading '+')
  if (!/^\+?\d+$/.test(cleaned)) {
    return {
      ok: false,
      error: `يرجى إدخال أرقام فقط لرقم المحمول في ${country.nameAr} (+${country.dialCode}). مثال: ${country.mobileExample}`,
    };
  }

  // Strip leading '+' or '00' international prefix
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
    if (!cleaned.startsWith(country.dialCode)) {
      return {
        ok: false,
        error: `كود الدولة في الرقم لا يطابق البلد المختار (${country.nameAr} +${country.dialCode}).`,
      };
    }
    cleaned = cleaned.slice(country.dialCode.length);
  } else if (cleaned.startsWith("00")) {
    cleaned = cleaned.slice(2);
    if (!cleaned.startsWith(country.dialCode)) {
      return {
        ok: false,
        error: `كود الدولة في الرقم لا يطابق البلد المختار (${country.nameAr} +${country.dialCode}).`,
      };
    }
    cleaned = cleaned.slice(country.dialCode.length);
  } else if (cleaned.startsWith(country.dialCode)) {
    const rest = cleaned.slice(country.dialCode.length);
    const restNoZero = rest.startsWith("0") ? rest.slice(1) : rest;
    if (country.mobileRegex.test(restNoZero)) {
      cleaned = restNoZero;
    }
  }

  // Strip single national trunk '0' (e.g. 010... -> 10..., 050... -> 50...)
  if (cleaned.startsWith("0")) {
    cleaned = cleaned.slice(1);
  }

  if (!country.mobileRegex.test(cleaned)) {
    return {
      ok: false,
      error: `رقم المحمول غير صحيح لـ ${country.nameAr} (+${country.dialCode}). مثال صحيح: ${country.mobileExample}`,
    };
  }

  return { ok: true, e164: `+${country.dialCode}${cleaned}` };
}

/**
 * Extracts the national display value from an E.164 phone for editing next to the +dialCode pill.
 */
export function extractLocalPhoneInput(
  e164: string | null | undefined,
  countryCode?: string | null
): string {
  if (!e164) return "";
  const country = getCountryByCode(countryCode);
  const prefix = `+${country.dialCode}`;
  if (e164.startsWith(prefix)) {
    return e164.slice(prefix.length);
  }
  return e164;
}
