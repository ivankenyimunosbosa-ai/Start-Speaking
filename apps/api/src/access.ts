import { ForbiddenException } from '@nestjs/common';
import type { CompanyRole, Identity } from '@start/types';

export function requireCompany(identity: Identity, companyId: string, role: CompanyRole) {
  if (!identity.memberships.some((membership) =>
    membership.companyId === companyId && membership.roles.includes(role),
  )) throw new ForbiddenException();
}

export function requirePlatformAdmin(identity: Identity) {
  if (!identity.superAdmin) throw new ForbiddenException();
}
