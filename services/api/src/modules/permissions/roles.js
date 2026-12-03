/**
 * Central role -> permission evaluation (system-architecture.md section 7).
 * Patterns: '*' (all), 'quotations.*' (prefix), '*.view' (suffix), or an exact name.
 * Unknown roles have no permissions (deny by default).
 */
export const ROLES = ['owner', 'admin', 'manager', 'staff', 'viewer'];

const ROLE_RULES = {
  owner: { allow: ['*'], deny: [] },
  admin: { allow: ['*'], deny: ['billing.manage'] },
  manager: {
    allow: ['tenant.view', 'members.view', 'customers.*', 'catalogue.*', 'quotations.*', 'invoices.*',
      'payments.record', 'payments.view', 'billing.view', 'inventory.*', 'reports.view'],
    deny: [],
  },
  staff: {
    allow: ['tenant.view', 'customers.view', 'customers.create', 'customers.edit', 'catalogue.view',
      'quotations.view', 'quotations.create', 'quotations.edit', 'invoices.view', 'inventory.view',
      'inventory.receive', 'inventory.issue'],
    deny: [],
  },
  viewer: { allow: ['*.view'], deny: [] },
};

function matches(pattern, permission) {
  if (pattern === '*') return true;
  if (pattern.startsWith('*.')) return permission.endsWith(pattern.slice(1));
  if (pattern.endsWith('.*')) return permission.startsWith(pattern.slice(0, -1));
  return pattern === permission;
}

export function hasPermission(role, permission) {
  const rules = ROLE_RULES[role];
  if (!rules) return false;
  if (rules.deny.some((p) => matches(p, permission))) return false;
  return rules.allow.some((p) => matches(p, permission));
}

export function permissionsForRole(role) {
  return ROLE_RULES[role] ?? { allow: [], deny: [] };
}
