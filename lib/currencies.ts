export type OficioCurrency = "USD" | "BOB" | "MXN" | "COP" | "CLP" | "PEN" | "BRL" | "UYU" | "ARS";

export interface CountryCurrencyOption {
  countryCode: string;
  countryName: string;
  currency: OficioCurrency;
  symbol: string;
  decimals: number;
}

export const LATAM_COUNTRIES: CountryCurrencyOption[] = [
  { countryCode: "BO", countryName: "Bolivia", currency: "BOB", symbol: "Bs ", decimals: 2 },
  { countryCode: "MX", countryName: "México", currency: "MXN", symbol: "MX$ ", decimals: 2 },
  { countryCode: "CO", countryName: "Colombia", currency: "COP", symbol: "COP$ ", decimals: 0 },
  { countryCode: "CL", countryName: "Chile", currency: "CLP", symbol: "CLP$ ", decimals: 0 },
  { countryCode: "PE", countryName: "Perú", currency: "PEN", symbol: "S/ ", decimals: 2 },
  { countryCode: "BR", countryName: "Brasil", currency: "BRL", symbol: "R$ ", decimals: 2 },
  { countryCode: "UY", countryName: "Uruguay", currency: "UYU", symbol: "$U ", decimals: 2 },
  { countryCode: "AR", countryName: "Argentina", currency: "ARS", symbol: "ARS$ ", decimals: 0 },
];

export const CURRENCY_META: Record<OficioCurrency, { symbol: string; decimals: number; label: string }> = {
  USD: { symbol: "US$ ", decimals: 2, label: "Dólar estadounidense (USD)" },
  BOB: { symbol: "Bs ", decimals: 2, label: "Boliviano (BOB)" },
  MXN: { symbol: "MX$ ", decimals: 2, label: "Peso mexicano (MXN)" },
  COP: { symbol: "COP$ ", decimals: 0, label: "Peso colombiano (COP)" },
  CLP: { symbol: "CLP$ ", decimals: 0, label: "Peso chileno (CLP)" },
  PEN: { symbol: "S/ ", decimals: 2, label: "Sol peruano (PEN)" },
  BRL: { symbol: "R$ ", decimals: 2, label: "Real brasileño (BRL)" },
  UYU: { symbol: "$U ", decimals: 2, label: "Peso uruguayo (UYU)" },
  ARS: { symbol: "ARS$ ", decimals: 0, label: "Peso argentino (ARS)" },
};

export function getCurrencyForCountry(countryCode: string): OficioCurrency {
  const found = LATAM_COUNTRIES.find((c) => c.countryCode === countryCode.toUpperCase());
  return found ? found.currency : "USD";
}

/**
 * Regla de Oficio:
 * - Si cliente y especialista son del mismo país -> SOLO moneda local.
 * - Si son de países distintos -> USD.
 */
export function resolveContractCurrency(clientCountry: string, specialistCountry: string): OficioCurrency {
  if (clientCountry.toUpperCase() === specialistCountry.toUpperCase()) {
    return getCurrencyForCountry(clientCountry);
  }
  return "USD";
}

/**
 * Comisión fija de Oficio: 0% cliente / 6% (600 bps) descontado al especialista al liberar el hito.
 */
export const SPECIALIST_FEE_BPS = 600;

export function calculateMilestoneBreakdownMinor(grossMinor: number) {
  const feeMinor = Math.round((grossMinor * SPECIALIST_FEE_BPS) / 10000);
  const specialistNetMinor = grossMinor - feeMinor;
  return {
    clientDepositMinor: grossMinor,
    platformFeeMinor: feeMinor,
    specialistNetMinor,
  };
}

export function formatMinorMoney(amountMinor: number, currency: OficioCurrency): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const major = amountMinor / 100;
  return (
    meta.symbol +
    major.toLocaleString("es-BO", {
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    })
  );
}
