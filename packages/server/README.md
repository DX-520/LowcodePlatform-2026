# @lowcode/resume-server

简历系统的服务端：Express + MySQL。前端 `packages/resumeTemplate` 通过 `/api` 调它。

## 第一次启动

1. 把 `.env.example` 复制成 `.env`，把 `DB_PASSWORD` 改成你自己 MySQL 的 root 密码。
   `.env` 已在 `.gitignore` 里，不会进仓库。

2. 建库建表 + 把前端那份 `resume.json` 灌进库（可以重复跑，每次都是整份覆盖）：

   ```bash
   pnpm --filter @lowcode/resume-server db:init
   ```

3. 起服务：

   ```bash
   pnpm --filter @lowcode/resume-server dev
   ```

   看到 `简历服务端已启动：http://127.0.0.1:3001` 就对了。

4. 另开一个终端起前端：

   ```bash
   pnpm --filter @lowcode/resume-template dev
   ```

## 接口

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/api/health` | 数据库通不通 |
| POST | `/api/auth/register` | 注册并登录（下发 httpOnly Cookie） |
| POST | `/api/auth/login` | 登录 |
| POST | `/api/auth/logout` | 退出 |
| GET | `/api/auth/me` | 当前登录的是谁 |
| GET | `/api/resume` | 读自己的简历（需登录） |
| PUT | `/api/resume` | 整份覆盖写入（需登录，事务内，要么全成要么全回滚） |

## 表

| 表 | 存什么 |
| --- | --- |
| `users` | 邮箱 + scrypt 密码哈希 |
| `resumes` | 谁的（`user_id`，每人一份）、姓名、求职意向、电话、邮箱、照片路径、学校、专业、届别 |
| `skills` | 专业技能，`sort` 决定顺序 |
| `jobs` | 实习经历（时间、公司、岗位、技术栈） |
| `job_highlights` | 实习里的每一条要点，靠 `job_id` 挂到某段实习 |
| `projects` | 项目经历（时间、名称、角色、技术栈、链接） |
| `project_highlights` | 项目里的每一条要点，靠 `project_id` 挂到某个项目 |

教育背景没有单独建表：一个人只有一段本科经历，单独一张永远只有一行的表意义不大。

子表都带 `ON DELETE CASCADE`：删一份简历，挂在它下面的技能、经历、要点会跟着一起删干净。

归属关系只有一层：`resumes.user_id`。子表不冗余存 `user_id`，顺着 `resume_id` 走就够了。

## 把旧数据认领到账号

多用户改造之前，库里那份简历没有主人（`user_id` 为空）。先注册一个账号，再执行：

```bash
pnpm --filter @lowcode/resume-server db:adopt 你的邮箱
```
