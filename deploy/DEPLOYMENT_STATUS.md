# SmartPress 部署状态

最后更新：2026-11-29

## 当前线上状态

| 项目 | 值 |
|---|---|
| 公网地址 | `http://159.138.31.197` |
| 版本 | `0.10.1` |
| 主机名 | `smartpress-ecs` |
| OS | Ubuntu 22.04.5 LTS |
| 配置 | 2 vCPU / 4 GiB / 40 GiB |
| 区域 | `ap-southeast-1` |
| Node.js | v22.23.5 |
| FFmpeg | n8.1.3（libx264 / libx265 / libsvtav1 / libvmaf） |
| 部署路径 | `/opt/smartpress` |
| 进程管理 | systemd `smartpress.service` + Nginx 反向代理 |
| 监听绑定 | `127.0.0.1:3000`（仅回环，公网一律经 Nginx） |
| 测试 | 129 pass / 0 fail（ECS 上实跑） |

## 关键设计

- Nginx 监听 80，反代到 `127.0.0.1:3000`，请求与响应不缓冲。
- Node 默认只绑定回环地址；需要局域网直连时显式设置 `HOST=0.0.0.0`。
- systemd 使用专用用户 `smartpress`，`ProtectSystem=strict`、`NoNewPrivileges=true`。
- 凭据只存在于 `/opt/smartpress/.env`（0600），不进仓库、不进日志、不进前端。

## 已知缺口

### ModelArts 在线服务处于 STOPPED

`v4-modelarts` / `modelarts-only` / `modelarts-edu` 策略当前会失败：

```
ModelArts.4203: Service 009f4a31-... is unavailable with status: STOPPED
```

演示前必须在控制台确认服务状态为「运行中」。`configured=true` 只代表环境变量存在，不代表服务可用。

`features` 与 `ai-led` 策略不依赖该服务，可正常使用。

### 尚未完成

- HTTPS 证书与账号体系
- 任务队列与并发上限（当前 `MAX_CONCURRENT_JOBS=1` 串行）
- 编码任务由同步请求改为后台作业 + 轮询
- 多 ECS + 负载均衡

## 部署与回滚

部署包不包含 `.env`、`.ssh`、`data/`、`node_modules`：

```bash
tar -czf /tmp/sp.tgz server.mjs package.json LICENSE README.md src public deploy docs \
    scripts benchmark.mjs target-size-benchmark.mjs test modelarts/*.py modelarts/config.json
scp /tmp/sp.tgz root@159.138.31.197:/tmp/
ssh root@159.138.31.197 'cd /opt/smartpress && tar -xzf /tmp/sp.tgz && \
    chown -R smartpress:smartpress /opt/smartpress && systemctl restart smartpress'
```

回滚备份位于 `/root/sp-backup-0.10.0.tgz`。

## 验证命令

```bash
curl -s http://159.138.31.197/api/health | python3 -m json.tool
systemctl is-active smartpress nginx
ss -tlnp | grep 3000          # 应只显示 127.0.0.1:3000
cd /opt/smartpress && node --test
```
