// PM2 配置：让后端在后台常驻、崩了自动拉起、内存超了自动重启。
//
// 用法（在 /opt/resume 下）：
//   pm2 start deploy/ecosystem.config.cjs
//   pm2 save && pm2 startup    # 开机自启
//   pm2 logs resume-api        # 看日志

module.exports = {
  apps: [
    {
      name: 'resume-api',
      // 用编译后的 JS 跑，不经过 tsx —— 启动更快、内存更省
      script: 'packages/server/dist/index.js',
      cwd: __dirname + '/..',
      node_args: '--max-old-space-size=192',
      // 1G 机器上这道保险很重要：真漏内存了就重启，而不是把整机拖死
      max_memory_restart: '300M',
      autorestart: true,
      env: {
        NODE_ENV: 'production',
      },
      out_file: 'logs/api-out.log',
      error_file: 'logs/api-err.log',
      time: true,
    },
  ],
}
