import { describe, expect, it } from 'vitest';
import { requireCompany, requirePlatformAdmin } from './access';
import type { Identity } from '@start/types';

const identity: Identity = {
  id: 'employee', name: 'Example', superAdmin: false,
  memberships: [
    { companyId: 'company-a', roles: ['EMPLOYEE', 'COMPANY_ADMIN'] },
    { companyId: 'company-b', roles: ['EMPLOYEE'] },
  ],
};

describe('tenant access', () => {
  it('allows both roles in one company', () => {
    expect(() => requireCompany(identity, 'company-a', 'COMPANY_ADMIN')).not.toThrow();
    expect(() => requireCompany(identity, 'company-a', 'EMPLOYEE')).not.toThrow();
  });
  it('does not transfer privileges across company boundaries', () => {
    expect(() => requireCompany(identity, 'company-b', 'COMPANY_ADMIN')).toThrow();
    expect(() => requireCompany(identity, 'company-c', 'EMPLOYEE')).toThrow();
  });
  it('keeps global administration separate', () => {
    expect(() => requirePlatformAdmin(identity)).toThrow();
    expect(() => requirePlatformAdmin({ ...identity, superAdmin: true })).not.toThrow();
  });
});
