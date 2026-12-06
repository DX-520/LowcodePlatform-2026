#!/usr/bin/env bash
# 在本地跑：打出可以整个传到服务器的压缩包
#   bash deploy/make-bundle.sh
# 产物：项目根目录下的 resume-deploy.tar.gz

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== 构建前端 =="
pnpm --filter @lowcode/resume-template build

echo "== 编译后端 =="
pnpm --filter @lowcode/resume-server build

OUT="$(mktemp -d)"
mkdir -p "$OUT/packages"

# 只带运行需要的东西：编译后的 JS + package.json，不带源码和 node_modules
cp -r packages/server "$OUT/packages/server"
rm -rf "$OUT/packages/server/node_modules" "$OUT/packages/server/src" "$OUT/packages/server/.env"

# 前端产物
cp -r packages/resumeTemplate/dist "$OUT/web"

# 部署用的配置和脚本
cp -r deploy "$OUT/deploy"

rm -f resume-deploy.tar.gz
tar -czf resume-deploy.tar.gz -C "$OUT" .
rm -rf "$OUT"

echo
echo "打包完成：$ROOT/resume-deploy.tar.gz"
ls -lh resume-deploy.tar.gz
