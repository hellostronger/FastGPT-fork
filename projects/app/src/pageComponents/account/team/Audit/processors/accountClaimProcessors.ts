import { AuditEventEnum } from '@fastgpt/global/support/user/audit/constants';
import type { CommonMetadataFields } from './commonProcessor';

const MATCHED_BY_I18N: Record<string, string> = {
  contact: 'account_team:audit_detail_claim_by_contact',
  username: 'account_team:audit_detail_claim_by_username'
};

/**
 * Account claim processors keep raw metadata (names/ids are user data) and only
 * translate matchedBy, so the shared content template renders the hit level.
 */
export const processSyncAccountClaim = (
  metadata: CommonMetadataFields,
  t: (key: string) => string
) => ({
  ...metadata,
  claimedUsername: metadata.claimedUsername || '-',
  syncId: metadata.syncId || '-',
  matchedBy: metadata.matchedBy
    ? t(MATCHED_BY_I18N[metadata.matchedBy] ?? MATCHED_BY_I18N.username)
    : '-'
});

export const processSsoAccountClaim = (metadata: CommonMetadataFields) => ({
  ...metadata,
  claimedUsername: metadata.claimedUsername || '-',
  ssoSource: metadata.ssoSource || '-',
  ssoId: metadata.ssoId || '-'
});

export const processSyncAccountConflict = (metadata: CommonMetadataFields) => ({
  ...metadata,
  username: metadata.username || '-',
  syncId: metadata.syncId || '-',
  detail: metadata.detail || '-'
});

export const createAccountClaimProcessors = {
  [AuditEventEnum.SYNC_ACCOUNT_CLAIM]: processSyncAccountClaim,
  [AuditEventEnum.SSO_ACCOUNT_CLAIM]: processSsoAccountClaim,
  [AuditEventEnum.SYNC_ACCOUNT_CONFLICT]: processSyncAccountConflict
};
