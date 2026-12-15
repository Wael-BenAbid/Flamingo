import * as admin from 'firebase-admin';

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult<T> {
  valid: boolean;
  errors: ValidationError[];
  data?: T;
}

export function validateRequiredFields(data: Record<string, any>, requiredFields: string[]): ValidationError[] {
  const errors: ValidationError[] = [];
  
  for (const field of requiredFields) {
    if (!data[field] || (typeof data[field] === 'string' && data[field].trim() === '')) {
      errors.push({ field, message: `Le champ ${field} est requis` });
    }
  }
  
  return errors;
}

export function validateEmail(email: string): ValidationError | null {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { field: 'email', message: 'Format d\'email invalide' };
  }
  return null;
}

export function validatePhone(phone: string): ValidationError | null {
  const phoneRegex = /^\+?[0-9\s-]{8,20}$/;
  if (!phoneRegex.test(phone)) {
    return { field: 'phone', message: 'Format de téléphone invalide' };
  }
  return null;
}

export function validatePositiveNumber(value: number, fieldName: string): ValidationError | null {
  if (typeof value !== 'number' || value <= 0) {
    return { field: fieldName, message: `${fieldName} doit être un nombre positif` };
  }
  return null;
}

export function validateNonNegativeNumber(value: number, fieldName: string): ValidationError | null {
  if (typeof value !== 'number' || value < 0) {
    return { field: fieldName, message: `${fieldName} doit être un nombre positif ou nul` };
  }
  return null;
}

export function validateEnum<T extends string>(value: string, allowedValues: T[], fieldName: string): ValidationError | null {
  if (!allowedValues.includes(value as T)) {
    return { field: fieldName, message: `${fieldName} doit être l'une des valeurs: ${allowedValues.join(', ')}` };
  }
  return null;
}

export function validateStringLength(value: string, min: number, max: number, fieldName: string): ValidationError | null {
  if (value.length < min || value.length > max) {
    return { field: fieldName, message: `${fieldName} doit contenir entre ${min} et ${max} caractères` };
  }
  return null;
}

export function validateDateString(dateString: string, fieldName: string): ValidationError | null {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) {
    return { field: fieldName, message: `Format de date invalide pour ${fieldName} (attendu: YYYY-MM-DD)` };
  }
  
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    return { field: fieldName, message: `Date invalide pour ${fieldName}` };
  }
  
  return null;
}

export function validateTimestamp(timestamp: admin.firestore.Timestamp | null, fieldName: string): ValidationError | null {
  if (!timestamp) {
    return { field: fieldName, message: `${fieldName} est requis` };
  }
  
  if (!(timestamp instanceof admin.firestore.Timestamp)) {
    return { field: fieldName, message: `${fieldName} doit être un Timestamp Firestore` };
  }
  
  return null;
}

export function validateArray<T>(array: T[] | null, fieldName: string, minLength: number = 0, maxLength: number = Infinity): ValidationError | null {
  if (!Array.isArray(array)) {
    return { field: fieldName, message: `${fieldName} doit être un tableau` };
  }
  
  if (array.length < minLength) {
    return { field: fieldName, message: `${fieldName} doit contenir au moins ${minLength} élément(s)` };
  }
  
  if (array.length > maxLength) {
    return { field: fieldName, message: `${fieldName} ne doit pas dépasser ${maxLength} élément(s)` };
  }
  
  return null;
}

export function combineValidationResults(results: ValidationError[][]): ValidationError[] {
  return results.flat().filter(Boolean);
}

export function validateDiscount(discountPercent: number): string | null {
  const allowedDiscounts = [0, 5, 10, 15, 20];
  if (!allowedDiscounts.includes(discountPercent)) {
    return `Remise non autorisée: ${discountPercent}% (valeurs permises: ${[0, 5, 10, 15, 20].join(', ')}%)`;
  }
  return null;
}