import request from '@/utils/request';
import type { AuditQuery } from './chatTypes';

const baseURL = import.meta.env.VITE_APP_BOT_API;

export type AuditExportFormat = 'csv' | 'jsonl';

/** 导出条件：审计查询条件去掉分页，起止时间必填 */
export type AuditExportConditions = Omit<AuditQuery, 'page' | 'size'> & { from: number; to: number };

export interface CreateAuditExportDTO {
  conditions: AuditExportConditions;
  format: AuditExportFormat;
  masked: boolean;
  reason: string;
}

/** 0 排队 1 执行中 2 完成 3 失败 4 已过期 */
export type AuditExportStatus = 0 | 1 | 2 | 3 | 4;

export interface AuditExportVO {
  id: number;
  reason: string;
  conditions: AuditExportConditions | null;
  format: AuditExportFormat;
  masked: boolean;
  status: AuditExportStatus;
  rowCount?: number;
  fileName?: string;
  fileSize?: number;
  fileSha256?: string;
  error?: string;
  downloadCount: number;
  lastDownload?: string;
  createdTime: string;
  finishedTime?: string;
  expireTime?: string;
}

export const createAuditExport = (data: CreateAuditExportDTO) => {
  return request<AuditExportVO>({ baseURL, url: '/audit/exports', method: 'post', data });
};

/** 本人的导出记录（最近 50 条） */
export const listAuditExports = () => {
  return request<AuditExportVO[]>({ baseURL, url: '/audit/exports', method: 'get' });
};

const fetchExportFile = (id: number) =>
  fetch(`${baseURL}/audit/exports/${id}/file`, {
    headers: { accessToken: encodeURIComponent(sessionStorage.getItem('accessToken') || '') }
  });

/**
 * 经 bot-platform 下载导出文件并交给浏览器保存。失败时 bot-platform 返回 JSON 错误；
 * accessToken 过期时先用普通请求触发刷新再重试一次。
 */
export const downloadAuditExport = async (item: AuditExportVO) => {
  let response = await fetchExportFile(item.id);
  let error = await jsonError(response);
  if (error?.code === 401) {
    await listAuditExports();
    response = await fetchExportFile(item.id);
    error = await jsonError(response);
  }
  if (error || !response.ok) {
    throw new Error(error?.message || `下载失败（HTTP ${response.status}）`);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = item.fileName || `audit-export-${item.id}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const jsonError = async (response: Response): Promise<{ code: number; message: string } | null> => {
  if (!(response.headers.get('content-type') || '').includes('application/json')) {
    return null;
  }
  const body = (await response.clone().json()) as { code: number; message: string };
  return body.code === 200 ? null : body;
};
