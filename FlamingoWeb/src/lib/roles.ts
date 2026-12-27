import { USER_ROLES, type StaffRole } from '../../shared/constants';

export const ROLE_LABEL: Record<StaffRole, string> = {
  admin: 'Administrateur',
  responsable: 'Responsable',
  cuisinier: 'Cuisinier',
  barman: 'Barman',
  serveur: 'Serveur',
  none: 'Aucun rôle',
};

/** Names written by earlier versions, and the role each one stands for today. */
const OLD_NAMES = new Map<string, StaffRole>(Object.entries({
  administrator: 'admin', administrateur: 'admin',
  manager: 'responsable', gerant: 'responsable',
  cuisine: 'cuisinier', chef_cuisinier: 'cuisinier', chef_cuisiner: 'cuisinier', chef_cuisine: 'cuisinier',
  chef_de_cuisine: 'cuisinier', cook: 'cuisinier', kitchen: 'cuisinier', cuisiners: 'cuisinier',
  bar: 'barman', barmaid: 'barman', bartender: 'barman',
  server: 'serveur', waiter: 'serveur', garcon: 'serveur', chef_serveur: 'serveur', chef_serveurs: 'serveur',
  securite: 'serveur', security: 'serveur', garde: 'serveur', nettoyage: 'serveur', cleaning: 'serveur',
  menage: 'serveur', employee: 'serveur', employe: 'serveur', staff: 'serveur',
} as const));

/** One of the known roles, or null when the value is not a role. */
export function normalizeRole(value: unknown): StaffRole | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s-]+/g, '_');
  return (Object.values(USER_ROLES) as StaffRole[]).find((role) => role === name) ?? OLD_NAMES.get(name) ?? null;
}
