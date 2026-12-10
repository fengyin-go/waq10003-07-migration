FROM node:20-alpine

WORKDIR /srv/web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# 构建为静态站点：旧站点路径直接部署 dist，可携行副本也来自同一份产物。
RUN npm run build

EXPOSE 5173
# 生产包用静态服务器提供，不再跑 dev server；/ 与 /cpoint 等旧入口继续可用。
# 静态服务器对未登记路径回退到 index.html，保留 history 路由。
CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "5173"]
