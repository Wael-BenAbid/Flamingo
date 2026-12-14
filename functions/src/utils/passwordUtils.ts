export function generateTemporaryPassword(): string {
  return Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-4);
}