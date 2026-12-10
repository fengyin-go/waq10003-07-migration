import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import RoadbookView from '@/views/RoadbookView.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

// 站点部署继续用原来的 history 路由，已有 /、/cpoint 等入口和书签不用改。
// 可携行副本是 file:// 打开的，没有服务端回退，改用 hash 路由才能离线跳转。
const isLocalFile = typeof window !== 'undefined' && window.location.protocol === 'file:'

const router = createRouter({
  history: isLocalFile ? createWebHashHistory() : createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/roadbook', name: 'roadbook', component: RoadbookView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
