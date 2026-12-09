import type { McpOAuthTokenType } from '@fastgpt/global/core/app/tool/mcpTool/oauthConfig';
import { decryptSecretValue } from '../../../common/secret/utils';
import { getLogger, LogCategories } from '../../../common/logger';
import { MCPClient, assertMCPUrlNotInternal } from '../mcp';
import { MCP_OAUTH_HTTP_TIMEOUT_MS } from './httpRuntime';
import {
  getMcpToolSetVersionDoc,
  getNodeMcpToolSet,
  resolveMcpOAuthNode,
  updateMcpToolSetToolList
} from './credential';

/**
 * 授权成功后回填工具列表。
 *
 * 背景：oauth 模式的应用在创建时还没授权，`toolList` 只能是空数组；而详情页与 agent
 * 的工具选择都直接读节点里的 `toolList`，不回填就会出现「授权成功但工具列表恒为 0」。
 * 这里在 token 落库后顺手拉一次工具集并写回，让用户无需再手动「刷新→保存→发布」。
 *
 * 约定：
 * - best-effort：失败只记 warn，不影响授权结果（token 已经落库，用户仍可手动刷新）；
 * - 写回带 `credentialSeq` 乐观锁，并发重新授权时不会用旧工具列表覆盖新凭据；
 * - 整体有超时上限，不能把回调重定向卡住。
 */

const logger = getLogger(LogCategories.MODULE.APP.MCP_TOOLS);

export type McpToolListRefreshResult =
  | { refreshed: true; count: number }
  | { refreshed: false; reason: 'no-url' | 'not-oauth' | 'not-array' | 'stale' | 'failed' };

const withTimeout = async <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
        timer.unref?.();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const refreshMcpToolSetToolsAfterAuthorize = async ({
  appId,
  nodeId,
  token,
  timeoutMs = Math.min(MCP_OAUTH_HTTP_TIMEOUT_MS, 5_000)
}: {
  appId: string;
  nodeId: string;
  token: McpOAuthTokenType;
  timeoutMs?: number;
}): Promise<McpToolListRefreshResult> => {
  const logCtx = { appId, nodeId };
  try {
    const version = await getMcpToolSetVersionDoc(appId);
    const node = resolveMcpOAuthNode(version, nodeId);
    const toolSet = getNodeMcpToolSet(node);
    if (!toolSet?.url) return { refreshed: false, reason: 'no-url' };
    if (toolSet.authMode !== 'oauth') return { refreshed: false, reason: 'not-oauth' };

    const accessToken = decryptSecretValue(token.secret?.['access_token']);
    if (typeof accessToken !== 'string' || !accessToken) {
      return { refreshed: false, reason: 'failed' };
    }

    await assertMCPUrlNotInternal(toolSet.url);

    const tools = await withTimeout(
      new MCPClient({
        url: toolSet.url,
        headers: { authorization: `Bearer ${accessToken}` }
      }).getTools(),
      timeoutMs,
      'MCP tools/list after authorize'
    );

    if (!Array.isArray(tools)) return { refreshed: false, reason: 'not-array' };

    const { matched } = await updateMcpToolSetToolList({
      appId,
      nodeId: String(node.nodeId),
      tools,
      expectedCredentialSeq: toolSet.oauth?.credentialSeq ?? 0
    });

    if (!matched) {
      // 期间发生过重新授权 / 节点变更：保留新状态，不回填旧列表。
      logger.info('MCP OAuth tools refresh skipped (credential changed)', logCtx);
      return { refreshed: false, reason: 'stale' };
    }

    logger.info('MCP OAuth tools refreshed after authorize', { ...logCtx, count: tools.length });
    return { refreshed: true, count: tools.length };
  } catch (error) {
    // 授权本身已经成功，工具列表属附赠收益，失败只记日志。
    logger.warn('MCP OAuth tools refresh after authorize failed', { ...logCtx, error });
    return { refreshed: false, reason: 'failed' };
  }
};
