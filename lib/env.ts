export const PAPER_URL = "https://paper-api.alpaca.markets";

export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing env var ${name}`);
  return v;
}

/** Hard safety rail: the app only ever talks to the paper endpoint. */
export function alpacaBase(): string {
  const base = (process.env.ALPACA_BASE_URL || PAPER_URL).replace(/\/+$/, "");
  if (base !== PAPER_URL) {
    throw new Error("Refusing to run: ALPACA_BASE_URL must be the paper endpoint.");
  }
  return base;
}

export const REPORT_TO = () => process.env.REPORT_TO || "squad_1@pg27.mesaschool.co";
export const ALLOWED_SENDER = () =>
  (process.env.ALLOWED_SENDER || "squad_1@pg27.mesaschool.co").toLowerCase();
