#!/usr/bin/env bash
# 在全新的 Ubuntu 22.04 上装齐运行环境：Node 22 + MySQL 8 + Nginx
#
# 用法（在服务器上，root 身份）：
#   bash setup.sh
#
# 脚本会问你两件事：MySQL 要用的密码、前端放哪个目录。
# 密码只留在服务器的 .env 里，不写进本文件，也不会回显。

set -euo pipefail

NODE_VERSION="22.20.0"
APP_DIR="/opt/resume"
WEB_DIR="/var/www/resume"

echo "== 1/6 基础软件 =="
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl xz-utils nginx mysql-server openssl ca-certificates > /dev/null

echo "== 2/6 内存检查与 swap =="
MEM_MB=$(free -m | awk '/^Mem:/{print $2}')
echo "物理内存：${MEM_MB} MB"
if [ "$MEM_MB" -lt 2000 ] && [ ! -f /swapfile ]; then
  echo "内存不足 2G，创建 2G swap（保命用，防止 MySQL 被 OOM 杀掉）"
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile > /dev/null
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== 3/6 Node ${NODE_VERSION}（走国内镜像）=="
if ! command -v node > /dev/null || [ "$(node -v)" != "v${NODE_VERSION}" ]; then
  curl -fsSL "https://npmmirror.com/mirrors/node/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" -o /tmp/node.tar.xz
  mkdir -p /usr/local/lib/nodejs
  tar -xJf /tmp/node.tar.xz -C /usr/local/lib/nodejs
  ln -sf "/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-x64/bin/node" /usr/local/bin/node
  ln -sf "/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-x64/bin/npm" /usr/local/bin/npm
  ln -sf "/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-x64/bin/npx" /usr/local/bin/npx
  rm -f /tmp/node.tar.xz
fi

# Node 是手动解压的，npm 全局装的东西落在它自己的 bin 目录里，
# 不在系统 PATH 上——显式加进去，并给 pnpm 建软链
NODE_BIN="/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-x64/bin"
export PATH="$NODE_BIN:$PATH"
node -v
npm config set registry https://registry.npmmirror.com
npm install -g pnpm@10 > /dev/null
ln -sf "$NODE_BIN/pnpm" /usr/local/bin/pnpm
pnpm -v

echo "== 4/6 MySQL 调优（低内存配置）=="
# 1G~2G 的机器用默认配置会吃掉三四百兆；把缓存压小、关掉性能采集
cat > /etc/mysql/mysql.conf.d/zz-resume.cnf <<'EOF'
[mysqld]
innodb_buffer_pool_size = 96M
performance_schema = OFF
skip-name-resolve = 1
max_connections = 50
EOF
systemctl restart mysql

echo "== 5/6 建库建账号 =="
# 支持两种跑法：交互式（问一句）或非交互式（直接用环境变量）
if [ -n "${DB_PASSWORD:-}" ]; then
  :
elif [ -t 0 ]; then
  read -r -p "给 MySQL 用的密码（回车自动生成一个）：" DB_PASSWORD
else
  DB_PASSWORD=""
fi
if [ -z "${DB_PASSWORD:-}" ]; then
  DB_PASSWORD=$(openssl rand -hex 16)
  echo "已自动生成数据库密码（不显示，只写进 .env）"
fi

mysql -uroot <<SQL
CREATE DATABASE IF NOT EXISTS resume_maker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'resume'@'127.0.0.1' IDENTIFIED BY '${DB_PASSWORD}';
GRANT ALL PRIVILEGES ON resume_maker.* TO 'resume'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

echo "== 6/6 目录与配置 =="
mkdir -p "$APP_DIR/packages/server" "$WEB_DIR"

# 直接把 .env 写好，密码不回显、不打印，只存在这台服务器上
ENV_FILE="$APP_DIR/packages/server/.env"
if [ -f "$ENV_FILE" ]; then
  echo ".env 已存在，保留不覆盖"
else
  cat > "$ENV_FILE" <<EOF
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=resume
DB_PASSWORD=${DB_PASSWORD}
DB_NAME=resume_maker
JWT_SECRET=$(openssl rand -hex 32)
PORT=3001
EOF
  chmod 600 "$ENV_FILE"
  echo "已写入 ${ENV_FILE}（权限 600，内容不打印）"
fi

cat <<EOF

环境装好了。

下一步：
  1. 把 resume-deploy.tar.gz 解压到 ${APP_DIR}
  2. 客户端：pnpm install --prod  → pm2 start
  3. 前端 dist 复制到 ${WEB_DIR}
EOF
