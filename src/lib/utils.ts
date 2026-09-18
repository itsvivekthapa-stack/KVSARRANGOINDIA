import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Parse a Postgres `date` value ("YYYY-MM-DD") as a LOCAL date.
 * `new Date("2026-06-17")` is parsed as UTC midnight, which renders as the
 * previous day in any timezone behind UTC. Use this for date-only columns.
 */
export function parseDateOnly(value: string | Date): Date {
  if (value instanceof Date) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}
