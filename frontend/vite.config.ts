import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

// 现场路线图册与工作台要能用两种方式发布：
// 1. 旧站点部署：dist 直接放到原站点路径，/、/cpoint、/desk.html 等旧入口和书签保持可用；
// 2. 可携行本地副本：dist 拷到 U 盘或外业电脑，直接双击 index.html / desk.html，在断网、
//    没有本地服务的情况下也能打开。
//
// 第 2 条要求构建产物不能依赖站点根路径，也不能是经过 CORS 校验的 ES module：
// Chrome 会把 file:// 页面的 origin 视为 null，type="module" 的脚本会被直接拦下。
// 所以这里把工作台打成单个 classic 脚本（IIFE），再把 Vite 生成的 module 标记去掉。
function classicPortableBundle(): Plugin {
  return {
    name: 'classic-portable-bundle',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.html')) continue
        let html = String(file.source)
        // file:// 下没有 MIME/模块加载器，改成普通脚本，defer 保证 DOM 就绪后执行。
        html = html.replace(/<script([^>]*) type="module"([^>]*)><\/script>/g, '<script$1 defer$2></script>')
        // crossorigin 会让 file:// 的样式与脚本走 CORS 预检，本地副本直接去掉。
        html = html.replace(/ crossorigin/g, '')
        // modulepreload 只在 ES module 构建里存在，classic 包里不需要也不应请求。
        html = html.replace(/<link[^>]* rel="modulepreload"[^>]*>\s*/g, '')
        file.source = html
      }
    },
  }
}

// 各页面从本地数据服务读取记录，入口位于 src/api/local-service.ts。
export default defineConfig({
  // 相对路径：站点根目录部署与 file:// 本地副本都能解析资源。
  base: './',
  plugins: [vue(), classicPortableBundle()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    // 关掉自动打开页面：起服务时只打印地址，不拉起浏览器
    open: false,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    // 不生成 modulepreload 提示，classic 包没有模块依赖链。
    modulePreload: false,
    // 单个 classic 包：没有 import/export，file:// 打开不会被 CORS 拦截。
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
    // 现场路线图册放在 public/ 下：desk.html、desk.js、profile.js 原样拷贝，
    // 不经过打包器；剖面模块在用户点击后才由 desk.js 挂载脚本按需加载。
    copyPublicDir: true,
    sourcemap: false,
  },
})
