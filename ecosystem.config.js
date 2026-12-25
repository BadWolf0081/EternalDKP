/**
 * PM2 Ecosystem Configuration
 * 
 * This file configures how PM2 runs EternalDKP in production.
 * 
 * Usage:
 *   pm2 start ecosystem.config.js      # Start all apps
 *   pm2 restart ecosystem.config.js    # Restart all apps
 *   pm2 stop ecosystem.config.js       # Stop all apps
 *   pm2 delete ecosystem.config.js     # Delete all apps from PM2
 *   pm2 logs                           # View all logs
 *   pm2 monit                          # Monitor in real-time
 * 
 * Auto-start on reboot:
 *   pm2 startup
 *   pm2 save
 */

module.exports = {
  apps: [
    {
      // Backend Express server
      name: "backend",
      cwd: "./backend",
      script: "npm",
      args: "start",
      
      // Process management
      instances: 1,
      exec_mode: "fork",
      
      // Environment
      env: {
        NODE_ENV: "production",
        PORT: 5000,
      },
      
      // Restart policy
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      max_memory_restart: "500M",
      
      // Logging
      out_file: "./logs/backend.log",
      error_file: "./logs/backend-error.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: false,
      
      // Graceful shutdown
      kill_timeout: 5000,
      wait_ready: false,
    },
    {
      // Frontend Vite preview server
      name: "frontend",
      cwd: "./frontend",
      script: "npm",
      args: "run preview",
      
      // Process management
      instances: 1,
      exec_mode: "fork",
      
      // Environment
      env: {
        NODE_ENV: "production",
        PREVIEW_PORT: 4173,
      },
      
      // Restart policy
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      max_memory_restart: "300M",
      
      // Logging
      out_file: "./logs/frontend.log",
      error_file: "./logs/frontend-error.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: false,
      
      // Graceful shutdown
      kill_timeout: 5000,
      wait_ready: false,
    },
  ],
  
  // Deploy configuration (optional, for future use)
  deploy: {
    production: {
      user: "node",
      host: "your-server.com",
      repo: "https://github.com/BadWolf0081/EternalDKP.git",
      path: "/var/www/eternaldkp",
      "post-deploy": "npm install && npm run build --workspaces && pm2 restart ecosystem.config.js",
    },
  },
};
