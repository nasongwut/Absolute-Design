// ecosystem.config.js — ตั้งค่า PM2 สำหรับ production (ใช้คู่กับ deploy.sh)
/* eslint-disable @typescript-eslint/no-require-imports -- PM2 อ่านไฟล์นี้เป็น CommonJS */
//
// - exec_mode "cluster" + instances >= 2 ทำให้ `pm2 reload` restart ทีละตัว → เว็บไม่ล่ม
// - cwd ชี้ไปที่ symlink "current" เสมอ deploy.sh จะสลับ symlink ไปยัง release ใหม่
// - อ่านค่าจาก .env.prod ทุกครั้งที่ deploy (deploy.sh ใช้ startOrReload)
//
// รันเองได้จากโฟลเดอร์โปรเจกต์ใดก็ได้ (ต้อง npm ci และ npm run build:prod ก่อน):
//   pm2 start ecosystem.config.js --env production

const fs = require("fs");
const path = require("path");

// เลือกโฟลเดอร์ที่จะรันแอป:
//  1) ถ้าตั้ง APP_DIR ไว้ ใช้ค่านั้น
//  2) ถ้าไฟล์นี้อยู่ใน <BASE>/releases/<ts>/ (deploy ผ่าน deploy.sh) ใช้ <BASE>/current
//  3) ไม่งั้นใช้โฟลเดอร์ที่ไฟล์นี้อยู่ (รันจาก git clone ปกติ)
function resolveAppDir() {
  if (process.env.APP_DIR) return process.env.APP_DIR;
  const releasesDir = path.dirname(__dirname);
  const currentLink = path.join(path.dirname(releasesDir), "current");
  if (path.basename(releasesDir) === "releases" && fs.existsSync(currentLink)) {
    return currentLink;
  }
  return __dirname;
}

const APP_DIR = resolveAppDir();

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
      // ฟังเฉพาะ 127.0.0.1 — เข้าได้ผ่าน nginx เท่านั้น (กันยิง port 3000 ตรง ๆ แล้วปลอม X-Real-IP)
      args: "start -H 127.0.0.1",
      exec_mode: "cluster",
      instances: 2,                             // หรือ "max"
      listen_timeout: 15000,
      kill_timeout: 5000,
      max_memory_restart: "700M",
      env_production: {
        ...loadEnv(path.join(APP_DIR, ".env.prod")),
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "127.0.0.1",
      },
    },
  ],
};
