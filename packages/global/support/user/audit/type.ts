import type { SourceMemberType } from '../type';
import type { TeamAuditEvent } from './constants';
import z from 'zod';
import { ObjectIdSchema } from '../../../common/type/mongo';

/**
 * 通用审计资源类型（与 main 对齐）：以 type 判别的实体资源快照。
 * 1.6.x 既有记录仍只存 `{ appId | datasetId | skillId | collectionId }`，两种形态共存。
 */
export enum AuditResourceTypeEnum {
  app = 'app',
  tool = 'tool',
  appFolder = 'appFolder',
  toolFolder = 'toolFolder',
  dataset = 'dataset',
  datasetFolder = 'datasetFolder',
  collection = 'collection',
  collectionFolder = 'collectionFolder',
  skill = 'skill',
  skillFolder = 'skillFolder',
  member = 'member',
  department = 'department',
  group = 'group',
  team = 'team',
  apiKey = 'apiKey',
  enterprise = 'enterprise'
}

// 其他 ID 显式为 never，防止 TypeScript 的普通对象 union 接受同时包含多个分支字段的对象。
const excludedResourceIds = {
  appId: z.never().optional(),
  datasetId: z.never().optional(),
  skillId: z.never().optional(),
  collectionId: z.never().optional()
};

const hasAuditResourceIdentity = (item: { id?: string; name?: string }) =>
  Boolean(item.id || item.name?.trim());

/** 通用实体资源快照：type 判别 + 可选 id/name/avatar/deleted，至少提供 id 或 name。 */
const EntityAuditResourceSchema = z
  .strictObject({
    type: z.enum(AuditResourceTypeEnum).meta({ description: '操作时的资源类型快照' }),
    id: z.string().trim().min(1).optional().meta({ description: '关联资源 ID' }),
    name: z.string().optional().meta({ description: '操作时的资源名称快照' }),
    avatar: z.string().optional().meta({ description: '资源头像或内置图标' }),
    deleted: z.boolean().optional().meta({
      description: '资源是否已删除或不存在；已删除资源仅展示文本不跳转'
    })
  })
  .refine(hasAuditResourceIdentity, {
    message: 'Each audit resource must provide an id or a non-empty name'
  });

/** 每个审计关联项恰好标识一个业务资源；多个资源通过数组分别记录。 */
export const AuditResourceSchema = z.union([
  z.strictObject({
    ...excludedResourceIds,
    appId: ObjectIdSchema.meta({ description: '关联应用 ID' })
  }),
  z.strictObject({
    ...excludedResourceIds,
    datasetId: ObjectIdSchema.meta({ description: '关联知识库 ID' })
  }),
  z.strictObject({
    ...excludedResourceIds,
    skillId: ObjectIdSchema.meta({ description: '关联技能 ID' })
  }),
  z.strictObject({
    ...excludedResourceIds,
    collectionId: ObjectIdSchema.meta({ description: '关联集合 ID' })
  }),
  EntityAuditResourceSchema
]);
export type AuditResourceType = z.infer<typeof AuditResourceSchema>;
export const AuditResourcesSchema = z.array(AuditResourceSchema);

const toOptionalIdString = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const str = String(value).trim();
  if (!str) return undefined;
  return ObjectIdSchema.safeParse(str).success ? str.toLowerCase() : str;
};

const toOptionalText = (value?: string | null): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

/** 构造单条通用审计资源快照；id 与 name 均缺失时返回 undefined（调用方 filter 掉）。 */
export const buildEntityAuditResource = ({
  type,
  id,
  name,
  avatar,
  deleted
}: {
  type: AuditResourceTypeEnum;
  id?: unknown;
  name?: string | null;
  avatar?: string | null;
  deleted?: boolean;
}): AuditResourceType | undefined => {
  const normalizedId = toOptionalIdString(id);
  const normalizedName = toOptionalText(name);
  if (!normalizedId && !normalizedName) return undefined;
  return {
    type,
    ...(normalizedId ? { id: normalizedId } : {}),
    ...(normalizedName ? { name: normalizedName } : {}),
    ...(toOptionalText(avatar) ? { avatar: toOptionalText(avatar) } : {}),
    ...(deleted ? { deleted: true } : {})
  };
};

export type TeamAuditSchemaType = {
  _id: string;
  teamId: string;
  timestamp: Date;
  event: TeamAuditEvent;
  resources?: AuditResourceType[];
  metadata?: Record<string, string>;
} & (
  | {
      tmbId: string;
      scope?: 'member';
    }
  | {
      tmbId?: never;
      scope: 'system';
    }
);
export type TeamAuditListItemType = {
  _id: string;
  sourceMember: SourceMemberType;
  event: TeamAuditEvent;
  timestamp: Date;
  metadata: Record<string, string>;
};
