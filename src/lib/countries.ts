export interface CountryOption {
  code: string; // ISO-3166-1 alpha-2 uppercase
  nameAr: string;
  center: { lat: number; lng: number };
}

export const DEFAULT_COUNTRY_CODE = "EG";

export const COUNTRIES: CountryOption[] = [
  { code: "EG", nameAr: "مصر", center: { lat: 31.2016, lng: 29.9032 } },
  { code: "SA", nameAr: "السعودية", center: { lat: 24.7136, lng: 46.6753 } },
  { code: "AE", nameAr: "الإمارات", center: { lat: 25.2048, lng: 55.2708 } },
  { code: "KW", nameAr: "الكويت", center: { lat: 29.3759, lng: 47.9774 } },
  { code: "QA", nameAr: "قطر", center: { lat: 25.2854, lng: 51.531 } },
  { code: "BH", nameAr: "البحرين", center: { lat: 26.2285, lng: 50.586 } },
  { code: "OM", nameAr: "عُمان", center: { lat: 23.588, lng: 58.3829 } },
  { code: "JO", nameAr: "الأردن", center: { lat: 31.9539, lng: 35.9106 } },
  { code: "PS", nameAr: "فلسطين", center: { lat: 31.7683, lng: 35.2137 } },
  { code: "LB", nameAr: "لبنان", center: { lat: 33.8938, lng: 35.5018 } },
  { code: "SY", nameAr: "سوريا", center: { lat: 33.5138, lng: 36.2765 } },
  { code: "IQ", nameAr: "العراق", center: { lat: 33.3152, lng: 44.3661 } },
  { code: "YE", nameAr: "اليمن", center: { lat: 15.3694, lng: 44.191 } },
  { code: "SD", nameAr: "السودان", center: { lat: 15.5007, lng: 32.5599 } },
  { code: "LY", nameAr: "ليبيا", center: { lat: 32.8872, lng: 13.1913 } },
  { code: "TN", nameAr: "تونس", center: { lat: 36.8065, lng: 10.1815 } },
  { code: "DZ", nameAr: "الجزائر", center: { lat: 36.7538, lng: 3.0588 } },
  { code: "MA", nameAr: "المغرب", center: { lat: 34.0209, lng: -6.8416 } },
  { code: "MR", nameAr: "موريتانيا", center: { lat: 18.0735, lng: -15.9582 } },
  { code: "SO", nameAr: "الصومال", center: { lat: 2.0469, lng: 45.3182 } },
  { code: "DJ", nameAr: "جيبوتي", center: { lat: 11.5721, lng: 43.1456 } },
  { code: "KM", nameAr: "جزر القمر", center: { lat: -11.7172, lng: 43.2473 } },
];

export function getCountryByCode(code?: string | null): CountryOption {
  const upper = (code ?? DEFAULT_COUNTRY_CODE).trim().toUpperCase();
  return COUNTRIES.find((c) => c.code === upper) ?? COUNTRIES[0];
}
