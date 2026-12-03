import { describe, it, expect } from 'vitest';
import { hasPermission } from '../../src/modules/permissions/roles.js';

describe('role permissions', () => {
  it('owner can do everything', () => {
    expect(hasPermission('owner', 'billing.manage')).toBe(true);
    expect(hasPermission('owner', 'inventory.adjust')).toBe(true);
  });
  it('admin is denied billing.manage but can manage members', () => {
    expect(hasPermission('admin', 'billing.manage')).toBe(false);
    expect(hasPermission('admin', 'members.manage')).toBe(true);
  });
  it('manager can issue invoices but not manage members', () => {
    expect(hasPermission('manager', 'invoices.issue')).toBe(true);
    expect(hasPermission('manager', 'members.manage')).toBe(false);
  });
  it('staff can create quotations but not issue invoices or adjust stock', () => {
    expect(hasPermission('staff', 'quotations.create')).toBe(true);
    expect(hasPermission('staff', 'invoices.issue')).toBe(false);
    expect(hasPermission('staff', 'inventory.adjust')).toBe(false);
  });
  it('viewer is read-only', () => {
    expect(hasPermission('viewer', 'quotations.view')).toBe(true);
    expect(hasPermission('viewer', 'quotations.create')).toBe(false);
    expect(hasPermission('viewer', 'tenant.manage')).toBe(false);
  });
  it('unknown roles are denied everything', () => {
    expect(hasPermission('hacker', 'tenant.view')).toBe(false);
    expect(hasPermission(undefined, 'tenant.view')).toBe(false);
  });
});
