import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** "1 table", "3 tables". */
export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
