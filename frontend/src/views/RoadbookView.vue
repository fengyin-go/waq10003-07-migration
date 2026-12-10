<template>
  <section class="page" data-module="roadbook">
    <header class="page-head">
      <div>
        <h2>现场路线图册</h2>
        <p class="page-desc">
          登记实收副本、现场意见与复核接管。当前收到的最高版本：<strong data-testid="latest-version">{{ latestLabel }}</strong>
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" data-testid="reload" type="button" @click="reload">刷新台账</button>
        <button class="btn ghost" data-testid="reset" type="button" @click="reset">回到初始示例</button>
      </div>
    </header>

    <div class="stat-row">
      <article v-for="card in cards" :key="card.label" class="stat-card">
        <span class="stat-label">{{ card.label }}</span>
        <strong class="stat-value">{{ card.value }}</strong>
      </article>
    </div>

    <form class="filter-bar" data-testid="receive-form" @submit.prevent="receive">
      <label class="filter-item">
        <span>副本编号</span>
        <input v-model="receiveForm.copyId" data-testid="receive-copy-id" placeholder="如 FIELD-V3" />
      </label>
      <label class="filter-item">
        <span>路线版本</span>
        <select v-model="receiveForm.version" data-testid="receive-version">
          <option value="v1">v1 原版</option>
          <option value="v2">v2 更正版</option>
        </select>
      </label>
      <label class="filter-item">
        <span>来源</span>
        <input v-model="receiveForm.source" data-testid="receive-source" placeholder="主站补发 / 外业组领取" />
      </label>
      <label class="filter-item">
        <span>收件日期</span>
        <input v-model="receiveForm.receivedAt" data-testid="receive-date" placeholder="YYYY-MM-DD" />
      </label>
      <button class="btn primary" data-testid="receive-submit" type="submit">登记收件回执</button>
    </form>

    <h3>收件回执</h3>
    <table class="data-table" data-testid="receipt-table">
      <thead><tr><th>编号</th><th>副本</th><th>版本</th><th>来源</th><th>收件日期</th><th>台账关联</th><th>说明</th></tr></thead>
      <tbody>
        <tr v-for="row in receiptRows" :key="row.id" :data-testid="`receipt-${row.id}`">
          <td>{{ row.id }}</td>
          <td>{{ row.copyId }}</td>
          <td data-version>{{ row.version }}</td>
          <td>{{ row.source }}</td>
          <td>{{ row.receivedAt }}</td>
          <td>{{ row.ledgerRef || '—' }}</td>
          <td>{{ row.note || '—' }}</td>
        </tr>
        <tr v-if="!receiptRows.length"><td colspan="7" class="empty-state">暂无收件记录</td></tr>
      </tbody>
    </table>

    <h3>现场意见</h3>
    <table class="data-table" data-testid="opinion-table">
      <thead><tr><th>编号</th><th>段名</th><th>版本</th><th>实测值</th><th>提交人</th><th>状态</th><th>送达时间</th><th>操作</th></tr></thead>
      <tbody>
        <tr v-for="row in opinionRows" :key="row.id" :data-testid="`opinion-${row.id}`" :data-state="row.state">
          <td>{{ row.id }}</td>
          <td>{{ row.segment }}</td>
          <td>{{ row.version }}</td>
          <td>{{ row.measuredValue }}</td>
          <td>{{ row.author }}</td>
          <td>{{ row.state }}</td>
          <td>{{ row.deliveredAt || '—' }}</td>
          <td>
            <button class="link" :data-testid="`deliver-${row.id}`" type="button" @click="deliver(row.id)">确认交回</button>
          </td>
        </tr>
        <tr v-if="!opinionRows.length"><td colspan="8" class="empty-state">暂无现场意见</td></tr>
      </tbody>
    </table>

    <h3>东谷终点高程复核</h3>
    <form class="filter-bar" @submit.prevent="assign">
      <label class="filter-item">
        <span>交付单编号</span>
        <input v-model="assignForm.datapackId" data-testid="assign-datapack" />
      </label>
      <label class="filter-item">
        <span>段名</span>
        <input v-model="assignForm.segment" data-testid="assign-segment" />
      </label>
      <button class="btn" data-testid="assign-submit" type="submit">派发复核</button>
    </form>
    <table class="data-table" data-testid="review-table">
      <thead><tr><th>编号</th><th>交付单</th><th>段名</th><th>要求版本</th><th>状态</th><th>接管人</th><th>实际核对版本</th><th>实测值</th><th>操作</th></tr></thead>
      <tbody>
        <tr v-for="row in reviewRows" :key="row.id" :data-testid="`review-${row.id}`" :data-status="row.status">
          <td>{{ row.id }}</td>
          <td>{{ row.datapackId }}</td>
          <td>{{ row.segment }}</td>
          <td>{{ row.requiredVersion }}</td>
          <td>{{ row.status }}</td>
          <td>{{ row.assignedTo || '—' }}</td>
          <td>{{ row.checkedVersion || '—' }}</td>
          <td>{{ row.measuredValue || '—' }}</td>
          <td class="row-actions">
            <button class="link" :data-testid="`takeover-${row.id}`" type="button" @click="takeOver(row.id)">接管</button>
            <button class="link" :data-testid="`complete-${row.id}`" type="button" @click="complete(row.id)">办结核对</button>
          </td>
        </tr>
        <tr v-if="!reviewRows.length"><td colspan="9" class="empty-state">暂无复核记录</td></tr>
      </tbody>
    </table>

    <h3>待按新版重新核对</h3>
    <ul data-testid="recheck-list">
      <li v-for="item in recheck" :key="`${item.reviewId}-${item.version}`" :data-testid="`recheck-${item.reviewId}`" :data-version="item.version">
        {{ item.segment }} · {{ item.version }}：{{ item.reason }}，新版高程 {{ item.expectedValue }}
        <span v-if="item.measuredValue">（原实测值 {{ item.measuredValue }} 米保留）</span>
      </li>
      <li v-if="!recheck.length" data-testid="recheck-empty">没有需要按新版重新核对的内容</li>
    </ul>

    <footer class="page-foot">
      <span>台账与现场记录均保留实际核对过的路线版本</span>
      <span v-if="message" data-testid="roadbook-message" class="error-text">{{ message }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  assignReview,
  completeReview,
  deliverOpinion,
  receiveCopy,
  resetRoadbook,
  roadbookSnapshot,
  takeOverReview,
} from '@/api/roadbook-service'
import { ROADBOOK_VERSIONS } from '@/domain/roadbook'
import type { FieldOpinion, ReceiptRecord, ReviewTask } from '@/data/roadbook-types'

const receipts = ref<ReceiptRecord[]>([])
const opinions = ref<FieldOpinion[]>([])
const reviews = ref<ReviewTask[]>([])
const recheck = ref<ReturnType<typeof roadbookSnapshot>['recheck']>([])
const latest = ref<'v1' | 'v2'>('v1')
const message = ref('')

const receiveForm = ref({ copyId: '', version: 'v1', source: '', receivedAt: '' })
const assignForm = ref({ datapackId: '4', segment: '东谷' })

const receiptRows = computed(() => receipts.value)
const opinionRows = computed(() => opinions.value)
const reviewRows = computed(() => reviews.value)
const latestLabel = computed(() => ROADBOOK_VERSIONS[latest.value].label)
const cards = computed(() => [
  { label: '收件回执', value: receipts.value.length },
  { label: '现场意见', value: opinions.value.length },
  { label: '已见送达', value: opinions.value.filter((row) => row.state === '已送达').length },
  { label: '复核单', value: reviews.value.length },
])

function refresh(payload = roadbookSnapshot()) {
  receipts.value = payload.ledger.receipts
  opinions.value = payload.ledger.opinions
  reviews.value = payload.ledger.reviews
  recheck.value = payload.recheck
  latest.value = payload.latest
}

function reload() {
  message.value = ''
  refresh()
}

function reset() {
  message.value = ''
  refresh(resetRoadbook())
}

function receive() {
  const result = receiveCopy(receiveForm.value)
  message.value = result.message
  receiveForm.value.copyId = ''
  refresh()
}

function deliver(id: number) {
  message.value = deliverOpinion(id).message
  refresh()
}

function assign() {
  const result = assignReview({
    datapackId: Number(assignForm.value.datapackId) || 4,
    segment: assignForm.value.segment,
  })
  message.value = result.message
  refresh()
}

function takeOver(id: number) {
  message.value = takeOverReview(id).message
  refresh()
}

function complete(id: number) {
  const result = completeReview(id)
  message.value = result.message
  refresh()
}

onMounted(() => refresh())
</script>
