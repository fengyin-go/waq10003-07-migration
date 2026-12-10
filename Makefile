.PHONY: install frontend build preview package

install:
	cd frontend && npm ci

frontend:
	cd frontend && npm run dev

# 生产包：dist/ 既可放回原站点路径，也可以整包拷走作为 local/ 本地副本。
build:
	cd frontend && npm run build

# 在本机按站点方式检查生产包（保留 history 入口与书签）。
preview:
	cd frontend && npm run preview

# 可携行副本：把 dist 收成一个压缩包，解包后双击 index.html / desk.html 即可离线打开。
package: build
	cd frontend && tar -czf survey-roadbook-portable.tar.gz -C dist .
	@echo "可携行副本：frontend/survey-roadbook-portable.tar.gz"
