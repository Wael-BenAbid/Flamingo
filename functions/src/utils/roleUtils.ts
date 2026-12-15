export function normalizeStaffRole(value: string | null | undefined): string | null {
  if (!value || typeof value !== 'string') {
    return null;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '_')
    .replace(/-/g, '_');

  // Système 5 rôles — correspondance directe
  if (['admin', 'administrator', 'administrateur'].includes(normalized)) return 'admin';
  if (['responsable', 'manager', 'gerant'].includes(normalized)) return 'responsable';
  // cuisinier (inclut anciens aliases cuisine)
  if (['cuisinier', 'cuisine', 'cook', 'kitchen',
       'chef_cuisine', 'chef_cuisinier', 'chef_cuisiner',
       'chef_de_cuisine'].includes(normalized)) return 'cuisinier';
  // barman
  if (['barman', 'bar', 'barmaid', 'bartender'].includes(normalized)) return 'barman';
  // serveur (inclut anciens rôles migrés)
  if (['serveur', 'server', 'waiter',
       'chef_serveur', 'chef_serveurs',
       'securite', 'security', 'garde',
       'nettoyage', 'cleaning', 'menage',
       'employee', 'employe', 'staff'].includes(normalized)) return 'serveur';

  return normalized;
}

export function resolveStaffRole(data: { role?: string; category?: string }, fallbackRole: string): string {
  return normalizeStaffRole(data && (data.role || data.category)) || normalizeStaffRole(fallbackRole) || 'none';
}