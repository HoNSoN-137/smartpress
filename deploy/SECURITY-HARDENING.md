# 安全加固与部署步骤

## 本次改了什么

### 1. 任务按会话隔离（修复越权）

**问题**：`/api/jobs` 无需登录即可列出全部任务，含原文件名与下载直链。任何人拿到网址都能看到并下载他人上传的文件。

**改法**：

- 首次访问下发 `sp_sid` cookie（`HttpOnly`、`SameSite=Lax`、7 天有效）
- 创建任务时记录 `ownerSession`
- 任务列表只返回当前会话自己的任务
- 单笔任务、原片、预览、下载、取消一律校验归属
- 无权访问与不存在返回**同一个** 404，避免用状态码探测任务是否存在
- 可选管理员令牌 `ADMIN_TOKEN`（请求头 `x-admin-token`），未配置时完全不生效

**注意**：改之前创建的旧任务没有归属，会全部变成不可见。这是预期行为——它们正是泄露源。

### 2. 防目录扫描

| 措施 | 位置 | 说明 |
|---|---|---|
| 扫描路径识别 | 应用 `src/guard.mjs` | 点文件、WordPress、phpMyAdmin、源码目录、备份文件等约 40 种探测 |
| 目录穿越拦截 | 同上 | 路径含 `..` 直接拒绝 |
| 来源限速 | 同上 | 全局 240 次/分；上传单独 12 次/分 |
| 临时封禁 | 同上 | 5 分钟内 30 次探测 → 封禁 10 分钟 |
| 边缘过滤 | Nginx | 扫描路径在 Nginx 层直接 404，不进应用 |
| 连接数限制 | Nginx | 每来源 20 并发、10 请求/秒 |

**只有扫描路径计分。**正常的 404（会话过期、链接分享、任务被清理）不会导致封禁。

### 3. 安全响应头

应用与 Nginx 双重设置：`Content-Security-Policy`、`X-Content-Type-Options`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy`、`Cross-Origin-Opener-Policy`。

CSP 收紧到 `script-src 'self'`——页面没有任何内联脚本，已验证 6 张策略卡正常渲染、控制台零报错。

## 部署

```bash
# 1. 拉取代码
cd /opt/smartpress && git pull

# 2. 安装 Nginx 限流区（新增文件）
sudo install -m 0644 deploy/nginx-smartpress-limits.conf \
  /etc/nginx/conf.d/smartpress-limits.conf

# 3. 更新站点配置
sudo install -m 0644 deploy/nginx-smartpress.conf \
  /etc/nginx/sites-available/smartpress

# 4. 校验并重载
sudo nginx -t && sudo systemctl reload nginx

# 5. 重启应用
sudo systemctl restart smartpress
sudo systemctl is-active smartpress nginx
```

## 验证

```bash
# 越权已修复：不带 cookie 应为空列表
curl -s http://127.0.0.1/api/jobs

# 扫描路径应全部 404
for p in /.env /.git/config /wp-login.php /admin /src/store.mjs /backup.zip; do
  printf '%-20s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1$p)"
done

# 安全响应头
curl -sI http://127.0.0.1/ | grep -iE 'content-security|x-frame|permissions'
```

## 回滚

```bash
git revert <commit>
sudo rm /etc/nginx/conf.d/smartpress-limits.conf
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl restart smartpress
```
