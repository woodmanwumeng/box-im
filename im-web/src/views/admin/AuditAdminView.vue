<template>
  <div class="audit-admin">
    <section class="section">
      <div class="section-header">
        <h4 class="section-title">{{ '对话审计' }}</h4>
      </div>
      <el-form :inline="true" class="filters" @submit.prevent>
        <el-form-item :label="'空间'">
          <el-select v-model="filters.tenantId" clearable filterable :placeholder="'全部'" style="width: 160px">
            <el-option v-for="space in spaces" :key="space.tenantId" :label="space.displayName" :value="space.tenantId" />
          </el-select>
        </el-form-item>
        <el-form-item :label="'用户 ID'">
          <el-input v-model="filters.boximUserId" clearable :placeholder="'box-im 用户 ID'" style="width: 140px" />
        </el-form-item>
        <el-form-item :label="'话题'">
          <el-input v-model="filters.sessionId" clearable :placeholder="'话题 ID'" style="width: 200px" />
        </el-form-item>
        <el-form-item :label="'处理'">
          <el-select v-model="filters.action" clearable :placeholder="'全部'" style="width: 110px">
            <el-option v-for="(label, value) in ACTION_LABELS" :key="value" :label="label" :value="Number(value)" />
          </el-select>
        </el-form-item>
        <el-form-item :label="'时间'">
          <el-date-picker
            v-model="filters.range"
            type="datetimerange"
            :start-placeholder="'开始'"
            :end-placeholder="'结束'"
            value-format="x"
            style="width: 340px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="search(1)">{{ '查询' }}</el-button>
          <el-button @click="reset">{{ '重置' }}</el-button>
          <el-button @click="openExport">{{ '导出' }}</el-button>
        </el-form-item>
      </el-form>
      <el-table v-loading="loading" :data="records" row-key="id">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="detail">
              <div class="detail-content">{{ row.content || '（空）' }}</div>
              <div v-if="row.delegations?.length" class="detail-block">
                <div class="detail-label">{{ '委派' }}</div>
                <div v-for="(d, i) in row.delegations" :key="i" class="detail-row">
                  {{ d.agentName || d.agentId }}（{{ d.taskName }}，{{ taskStatus(d.status) }}）：{{ d.task }}
                  <span v-if="d.summary" class="muted"> → {{ d.summary }}</span>
                </div>
              </div>
              <div v-if="row.toolCalls?.length" class="detail-block">
                <div class="detail-label">{{ '工具调用' }}</div>
                <div v-for="(t, i) in row.toolCalls" :key="i" class="detail-row">
                  {{ t.name }} {{ t.success === false ? '（失败）' : '' }}<span class="muted"> {{ t.arguments }}</span>
                </div>
              </div>
              <div v-if="row.references?.length" class="detail-block">
                <div class="detail-label">{{ '引用' }}</div>
                <div v-for="(r, i) in row.references" :key="i" class="detail-row">{{ r.knowledgeTitle || r.knowledgeId }}</div>
              </div>
              <div v-if="row.attachments?.length" class="detail-block">
                <div class="detail-label">{{ '附件' }}</div>
                <div v-for="(a, i) in row.attachments" :key="i" class="detail-row muted">{{ JSON.stringify(a) }}</div>
              </div>
              <div v-if="row.sensitiveHits?.length" class="detail-block">
                <div class="detail-label">{{ '敏感词命中' }}</div>
                <div class="detail-row">{{ hitsText(row) }}</div>
              </div>
              <div class="detail-block muted">
                请求 {{ row.requestId }} · WeKnora 消息 {{ row.weknoraMessageId || '-' }} · IP {{ row.clientIp || '-' }} · 耗时
                {{ row.durationMs != null ? row.durationMs + ' ms' : '-' }}
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column :label="'时间'" width="170">
          <template #default="{ row }">{{ formatTime(row.createdTime) }}</template>
        </el-table-column>
        <el-table-column :label="'用户'" width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ row.boximUserName || row.boximUserId }}</template>
        </el-table-column>
        <el-table-column :label="'空间'" width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ spaceName(row.tenantId) }}</template>
        </el-table-column>
        <el-table-column :label="'方向'" width="90">
          <template #default="{ row }">{{ DIRECTION_LABELS[row.direction] || row.direction }}</template>
        </el-table-column>
        <el-table-column :label="'内容'" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">{{ row.content }}</template>
        </el-table-column>
        <el-table-column :label="'处理'" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="row.action === 2 ? 'danger' : row.action === 1 ? 'warning' : 'success'">
              {{ ACTION_LABELS[row.action] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="'状态'" width="90">
          <template #default="{ row }">{{ row.direction === 2 ? STATUS_LABELS[row.status] : '' }}</template>
        </el-table-column>
        <el-table-column :label="'操作'" width="100">
          <template #default="{ row }">
            <el-button v-if="row.sessionId" link type="primary" @click="showTopic(row)">{{ '整个话题' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pager">
        <el-pagination layout="total, prev, pager, next" :total="total" :page-size="PAGE_SIZE" :current-page="page" @current-change="search" />
      </div>
    </section>

    <section class="section">
      <div class="section-header">
        <h4 class="section-title">{{ '导出记录' }}</h4>
        <el-button link type="primary" @click="loadExports">{{ '刷新' }}</el-button>
      </div>
      <el-table v-loading="exportsLoading" :data="exportRecords" row-key="id">
        <el-table-column :label="'发起时间'" width="170">
          <template #default="{ row }">{{ formatTime(row.createdTime) }}</template>
        </el-table-column>
        <el-table-column :label="'时间范围'" min-width="220">
          <template #default="{ row }">{{ exportRange(row) }}</template>
        </el-table-column>
        <el-table-column prop="reason" :label="'原因'" min-width="140" show-overflow-tooltip />
        <el-table-column :label="'格式'" width="110">
          <template #default="{ row }">{{ row.format.toUpperCase() }}{{ row.masked ? '（替换）' : '' }}</template>
        </el-table-column>
        <el-table-column :label="'状态'" width="90">
          <template #default="{ row }">
            <el-tooltip v-if="row.error" :content="row.error" placement="top">
              <el-tag size="small" :type="EXPORT_STATUS[row.status].type">{{ EXPORT_STATUS[row.status].label }}</el-tag>
            </el-tooltip>
            <el-tag v-else size="small" :type="EXPORT_STATUS[row.status].type">{{ EXPORT_STATUS[row.status].label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="'行数'" width="90">
          <template #default="{ row }">{{ row.rowCount ?? '-' }}</template>
        </el-table-column>
        <el-table-column :label="'下载'" width="70">
          <template #default="{ row }">{{ row.downloadCount }}</template>
        </el-table-column>
        <el-table-column :label="'到期时间'" width="170">
          <template #default="{ row }">{{ row.expireTime ? formatTime(row.expireTime) : '-' }}</template>
        </el-table-column>
        <el-table-column :label="'操作'" width="80">
          <template #default="{ row }">
            <el-button v-if="row.status === 2" link type="primary" :loading="downloadingId === row.id" @click="onDownload(row)">
              {{ '下载' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <el-dialog v-model="exportVisible" :title="'导出审计数据'" width="480px" :close-on-click-modal="false">
      <el-form label-width="90px" @submit.prevent>
        <el-form-item :label="'条件'">
          <span class="muted">{{ '使用当前筛选条件；时间范围必填，最长 92 天' }}</span>
        </el-form-item>
        <el-form-item :label="'时间'">
          <span>{{ exportRangeText }}</span>
        </el-form-item>
        <el-form-item :label="'格式'">
          <el-radio-group v-model="exportForm.format">
            <el-radio value="csv">{{ 'CSV（Excel 可直接打开）' }}</el-radio>
            <el-radio value="jsonl">{{ 'JSONL' }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="'内容'">
          <el-checkbox v-model="exportForm.masked">{{ '按敏感词替换后导出' }}</el-checkbox>
        </el-form-item>
        <el-form-item :label="'导出原因'" required>
          <el-input v-model="exportForm.reason" type="textarea" :rows="3" maxlength="255" show-word-limit :placeholder="'必填，将记录在导出记录中'" />
        </el-form-item>
        <el-form-item>
          <span class="muted">{{ '文件生成后 24 小时内可下载，只有发起人能下载' }}</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="exportVisible = false">{{ '取消' }}</el-button>
        <el-button type="primary" :loading="exportSubmitting" @click="onCreateExport">{{ '开始导出' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { listSpaces } from '@/api/bot';
import {
  createAuditExport,
  downloadAuditExport,
  listAuditExports,
  type AuditExportConditions,
  type AuditExportFormat,
  type AuditExportVO
} from '@/api/bot/audit';
import eventBus from '@/utils/eventBus';
import { queryAudit } from '@/api/bot/chat';
import type { AuditQuery, AuditRecord } from '@/api/bot/chatTypes';
import type { SpaceVO } from '@/api/bot/types';
import { TASK_STATUS_LABELS } from '@/utils/botTurn';

const PAGE_SIZE = 20;
const DIRECTION_LABELS: Record<number, string> = { 1: '用户提问', 2: 'Bot 回答', 3: '审批/回答' };
const ACTION_LABELS: Record<number, string> = { 0: '通过', 1: '替换', 2: '拦截' };
const STATUS_LABELS: Record<number, string> = { 0: '完成', 1: '中断', 2: '出错', 3: '等待审批' };
const EXPORT_STATUS: Record<number, { label: string; type: 'info' | 'primary' | 'success' | 'danger' | 'warning' }> = {
  0: { label: '排队', type: 'info' },
  1: { label: '执行中', type: 'primary' },
  2: { label: '完成', type: 'success' },
  3: { label: '失败', type: 'danger' },
  4: { label: '已过期', type: 'info' }
};
const MAX_EXPORT_SPAN_MS = 92 * 24 * 3600 * 1000;

const spaces = ref<SpaceVO[]>([]);
const records = ref<AuditRecord[]>([]);
const total = ref(0);
const page = ref(1);
const loading = ref(false);
const filters = reactive<{ tenantId?: number; boximUserId: string; sessionId: string; action?: number; range: string[] | null }>({
  boximUserId: '',
  sessionId: '',
  range: null
});

const spaceName = (tenantId: number) => spaces.value.find((s) => s.tenantId === tenantId)?.displayName || String(tenantId);
const formatTime = (value: string) => (value ? new Date(value).toLocaleString() : '');
const taskStatus = (status: string) => TASK_STATUS_LABELS[status] || status;
const hitsText = (row: AuditRecord) => (row.sensitiveHits || []).map((h) => `${h.word} × ${h.count}`).join('，');

const buildQuery = (): AuditQuery => {
  const query: AuditQuery = { page: page.value, size: PAGE_SIZE };
  if (filters.tenantId) query.tenantId = filters.tenantId;
  const uid = Number(filters.boximUserId.trim());
  if (filters.boximUserId.trim() && Number.isFinite(uid)) query.boximUserId = uid;
  if (filters.sessionId.trim()) query.sessionId = filters.sessionId.trim();
  if (filters.action !== undefined && filters.action !== null) query.action = filters.action;
  if (filters.range?.length === 2) {
    query.from = Number(filters.range[0]);
    query.to = Number(filters.range[1]);
  }
  return query;
};

const search = async (target = page.value) => {
  page.value = target;
  loading.value = true;
  try {
    const result = await queryAudit(buildQuery());
    records.value = result.records;
    total.value = result.total;
  } catch {
    records.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
};

const reset = () => {
  filters.tenantId = undefined;
  filters.boximUserId = '';
  filters.sessionId = '';
  filters.action = undefined;
  filters.range = null;
  void search(1);
};

const showTopic = (row: AuditRecord) => {
  filters.sessionId = row.sessionId;
  filters.tenantId = row.tenantId;
  void search(1);
};

const exportRecords = ref<AuditExportVO[]>([]);
const exportsLoading = ref(false);
const exportVisible = ref(false);
const exportSubmitting = ref(false);
const downloadingId = ref<number>();
const exportForm = reactive<{ format: AuditExportFormat; masked: boolean; reason: string }>({
  format: 'csv',
  masked: false,
  reason: ''
});

const formatDay = (ms?: number) => (ms ? new Date(ms).toLocaleString() : '');
const exportRange = (row: AuditExportVO) => (row.conditions ? `${formatDay(row.conditions.from)} ~ ${formatDay(row.conditions.to)}` : '-');
const exportRangeText = computed(() =>
  filters.range?.length === 2 ? `${formatDay(Number(filters.range[0]))} ~ ${formatDay(Number(filters.range[1]))}` : '未选择'
);

const loadExports = async () => {
  exportsLoading.value = true;
  try {
    exportRecords.value = await listAuditExports();
  } catch {
    exportRecords.value = [];
  } finally {
    exportsLoading.value = false;
  }
};

const openExport = () => {
  if (filters.range?.length !== 2) {
    ElMessage.warning('请先在筛选条件中选择时间范围');
    return;
  }
  if (Number(filters.range[1]) - Number(filters.range[0]) > MAX_EXPORT_SPAN_MS) {
    ElMessage.warning('单次导出的时间跨度不能超过 92 天');
    return;
  }
  exportForm.reason = '';
  exportVisible.value = true;
};

const onCreateExport = async () => {
  if (!exportForm.reason.trim()) {
    ElMessage.warning('请填写导出原因');
    return;
  }
  const query = buildQuery();
  delete query.page;
  delete query.size;
  const conditions = query as AuditExportConditions;
  exportSubmitting.value = true;
  try {
    await createAuditExport({ conditions, format: exportForm.format, masked: exportForm.masked, reason: exportForm.reason.trim() });
    ElMessage.success('导出任务已创建，完成后会通知你');
    exportVisible.value = false;
    await loadExports();
  } catch {
    // 错误提示由请求拦截器显示
  } finally {
    exportSubmitting.value = false;
  }
};

const onDownload = async (row: AuditExportVO) => {
  downloadingId.value = row.id;
  try {
    await downloadAuditExport(row);
    await loadExports();
  } catch (e) {
    ElMessage.error((e as Error).message);
  } finally {
    downloadingId.value = undefined;
  }
};

const onExportReady = () => void loadExports();

onMounted(async () => {
  eventBus.on('auditExportReady', onExportReady);
  spaces.value = await listSpaces().catch(() => []);
  await Promise.all([search(1), loadExports()]);
});

onUnmounted(() => {
  eventBus.off('auditExportReady', onExportReady);
});
</script>

<style lang="scss" scoped>
.audit-admin {
  padding: 20px;

  .section {
    margin-bottom: 16px;
    padding: 16px 20px;
    border-radius: 10px;
    background: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;

    .section-title {
      margin: 0;
      font-size: var(--im-font-size-large);
      font-weight: 600;
      color: #333;
    }
  }

  .detail {
    padding: 4px 48px;

    .detail-content {
      white-space: pre-wrap;
      word-break: break-word;
    }

    .detail-block {
      margin-top: 8px;
    }

    .detail-label {
      color: var(--im-text-color-light);
      font-size: var(--im-font-size-small);
    }

    .detail-row {
      word-break: break-word;
    }
  }

  .muted {
    color: var(--im-text-color-light);
    font-size: var(--im-font-size-small);
  }

  .pager {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>
