# 部署手册（Ubuntu 22.04 · 单机）

目标：一台服务器同时托管前端和后端，浏览器打开 `http://服务器IP` 就能用。

```
浏览器 ──► Nginx :80 ──┬── /       静态文件 /var/www/resume
                       └── /api/   反代到 Node 127.0.0.1:3001 ──► MySQL
```

> 同源部署是刻意的选择：登录 Cookie 不用跨域，前端代码一行都不用改。

---

## 0. 本地：打包

在**自己的电脑**上，进到 `项目` 目录：

```bash
bash deploy/make-bundle.sh
```

得到 `resume-deploy.tar.gz`（约 400KB）。里面是：编译好的后端 JS、前端 dist、这份部署配置。

---

## 1. 连上服务器

```bash
ssh root@服务器IP
```

第一次会问 `yes/no`，输入 `yes`，然后输密码（输入时不显示，正常）。

---

## 2. 装环境（只做一次）

把 `setup.sh` 传上去再跑：

```bash
# 在自己电脑上另开一个窗口执行
scp deploy/setup.sh root@服务器IP:/root/setup.sh

# 回到服务器的 ssh 窗口
bash /root/setup.sh
```

脚本会：装 Node 22（走国内镜像）、MySQL、Nginx；内存不足 2G 自动加 2G swap；把 MySQL 缓存调小；建 `resume_maker` 库和 `resume` 账号。

**它会问你 MySQL 密码**，直接回车就自动生成一个随机密码，稍后脚本会打印出来——记下来。

---

## 3. 传代码

```bash
# 在自己电脑上
scp resume-deploy.tar.gz root@服务器IP:/root/

# 在服务器上
mkdir -p /opt/resume
tar -xzf /root/resume-deploy.tar.gz -C /opt/resume
cp -r /opt/resume/web/* /var/www/resume/
```

---

## 4. 写 `.env`（服务器上的唯一一处秘密）

```bash
cd /opt/resume/packages/server
cat > .env <<EOF
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=resume
DB_PASSWORD=第2步拿到的密码
DB_NAME=resume_maker
JWT_SECRET=$(openssl rand -hex 32)
PORT=3001
EOF
```

> `JWT_SECRET` 是登录令牌的签名密钥，服务器和本地**必须是不同的值**——否则本地签发的令牌在线上也能用。

---

## 5. 装依赖、起后端

```bash
cd /opt/resume/packages/server
npm config set registry https://registry.npmmirror.com
pnpm install --prod
mkdir -p /opt/resume/logs

cd /opt/resume
npm i -g pm2
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup    # 按它最后打印的那行命令再执行一次，实现开机自启
```

验证：

```bash
curl http://127.0.0.1:3001/api/health
# 期望：{"ok":true,"db":"127.0.0.1:3306/resume_maker"}
```

**这一步通了，说明 Node 和 MySQL 都活了**，再往下走才有意义。

---

## 6. 配 Nginx

```bash
cp /opt/resume/deploy/nginx.conf /etc/nginx/sites-available/resume
ln -sf /etc/nginx/sites-available/resume /etc/nginx/sites-enabled/resume
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

浏览器打开 `http://服务器IP`，应该能看到简历页面。

---

## 7. 把本地数据搬上去（你那份李思琪的简历）

**如果你要的是"线上能登录、内容和本地一样"**，把本地库整份导出再导入：

```bash
# 自己电脑上（会提示输入 MySQL 密码）
mysqldump -u root -p --default-character-set=utf8mb4 resume_maker > resume-data.sql

scp resume-data.sql root@服务器IP:/root/

# 服务器上
mysql -uroot resume_maker < /root/resume-data.sql
```

导出的数据里包含账号（邮箱 + scrypt 密码哈希），**线上用同一个邮箱、同一个密码就能登录**。

---

## 8. 验收清单

| 检查 | 怎么做 | 期望 |
| --- | --- | --- |
| 后端活着 | `curl 127.0.0.1:3001/api/health` | `{"ok":true,...}` |
| 前端能开 | 浏览器访问 `http://IP` | 看到简历页面 |
| 登录能用 | 用原账号登录 | 进入后右上角显示「云端」 |
| 保存能落库 | 改一个字 → 保存 → 刷新 | 改动还在 |
| 内存够用 | `free -m` | available 不为 0，swap 使用量很低 |
| 进程守护 | `pm2 status` | 状态 online，重启次数不涨 |

---

## 9. 常见问题

**`pnpm: command not found`**
`npm i -g pnpm` 没生效，用 `/usr/local/lib/nodejs/node-v22.20.0-linux-x64/bin/npm i -g pnpm` 绝对路径再装一次。

**页面能开，但登录后刷新又变回未登录**
Cookie 没带上。检查是不是用 `IP` 访问、而不是 `localhost`；再确认 Nginx 的 `proxy_set_header Host $host;` 没漏。

**后端起不来，看日志报 `ECONNREFUSED 127.0.0.1:3306`**
MySQL 没起：`systemctl status mysql`。刚装完有时要 `systemctl restart mysql` 一次。

**内存吃紧 / 被 OOM 杀掉**
`free -m` 看 available；`dmesg | grep -i oom` 看有没有被杀记录。swap 没生效就手动 `swapon /swapfile`。

**改了代码怎么更新**
本地重新 `bash deploy/make-bundle.sh` → scp 上去 → 解压覆盖 → `pm2 restart resume-api`。

---

## 10. 上 HTTPS 之后必改的一行

现在 Cookie 的 `secure: false`，因为我们走的是 http。**等以后绑了域名、上了证书，要把 `packages/server/src/auth.ts` 里这一行改成 `true`**，否则浏览器会拒收登录 Cookie，表现为"登录成功但一刷新就退出"。
