// ecosystem.config.js — ตั้งค่า PM2 สำหรับ production (ใช้คู่กับ deploy.sh)
//
// - exec_mode "cluster" + instances >= 2 ทำให้ `pm2 reload` restart ทีละตัว → เว็บไม่ล่ม
// - cwd ชี้ไปที่ symlink "current" เสมอ deploy.sh จะสลับ symlink ไปยัง release ใหม่
// - อ่านค่าจาก .env.prod ทุกครั้งที่ deploy (deploy.sh ใช้ startOrReload)
//
// เริ่มครั้งแรกด้วยมือ:  cd /var/www/absolute/current && pm2 start ecosystem.config.js --env production

const fs = require("fs");
const path = require("path");

const APP_DIR = process.env.APP_DIR || "/var/www/absolute/current";

// อ่าน .env.prod แบบง่าย (KEY=VALUE, รองรับ "..." / '...', ข้ามคอมเมนต์)
function loadEnv(file) {
  const env = {};
  if (!fs.existsSync(file)) return env;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    env[m[1]] = value;
  }
  return env;
}

module.exports = {
  apps: [
    {
      name: "absolute",                         // ต้องตรงกับ APP_NAME ใน deploy.sh
      cwd: APP_DIR,
      script: "node_modules/next/dist/bin/next",
      args: "start",
      exec_mode: "cluster",
      instances: 2,                             // หรือ "max"
      listen_timeout: 15000,
      kill_timeout: 5000,
      max_memory_restart: "700M",
      env_production: {
        ...loadEnv(path.join(APP_DIR, ".env.prod")),
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
