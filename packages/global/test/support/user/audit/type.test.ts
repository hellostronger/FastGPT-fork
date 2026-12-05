import { describe, expect, it } from 'vitest';
import {
  AuditResourceSchema,
  AuditResourceTypeEnum,
  buildEntityAuditResource
} from '@fastgpt/global/support/user/audit/type';

const OID = '68ad85a7463006c963799a05';

describe('support/user/audit/type resource schema', () => {
  it('accepts legacy single-id resources', () => {
    expect(AuditResourceSchema.safeParse({ appId: OID }).success).toBe(true);
    expect(AuditResourceSchema.safeParse({ datasetId: OID }).success).toBe(true);
    expect(AuditResourceSchema.safeParse({ skillId: OID }).success).toBe(true);
    expect(AuditResourceSchema.safeParse({ collectionId: OID }).success).toBe(true);
  });

  it('accepts generic entity resources', () => {
    expect(
      AuditResourceSchema.safeParse({
        type: AuditResourceTypeEnum.member,
        id: OID,
        name: '张三'
      }).success
    ).toBe(true);
    // name-only is allowed (text-only snapshot)
    expect(
      AuditResourceSchema.safeParse({ type: AuditResourceTypeEnum.department, name: '研发部' })
        .success
    ).toBe(true);
  });

  it('rejects mixed legacy/entity fields and empty identity', () => {
    expect(
      AuditResourceSchema.safeParse({ type: AuditResourceTypeEnum.member, appId: OID }).success
    ).toBe(false);
    expect(AuditResourceSchema.safeParse({ type: AuditResourceTypeEnum.member }).success).toBe(
      false
    );
    expect(AuditResourceSchema.safeParse({ appId: OID, datasetId: OID }).success).toBe(false);
  });

  it('builds entity resources and drops empty identity', () => {
    expect(
      buildEntityAuditResource({
        type: AuditResourceTypeEnum.member,
        id: '77000136',
        name: '泛微账号'
      })
    ).toEqual({ type: 'member', id: '77000136', name: '泛微账号' });
    expect(buildEntityAuditResource({ type: AuditResourceTypeEnum.member })).toBeUndefined();
  });
});
