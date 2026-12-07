# คู่มือสคริปต์ — เครื่องนักพัฒนา, ตั้งค่า server และ deploy

| สคริปต์ | ใช้ทำอะไร | รันบน |
|---|---|---|
| `install_dev.sh` / `install_dev.ps1` | ติดตั้งเครื่องมือสำหรับพัฒนา + เตรียมฐานข้อมูลบนเครื่อง | macOS / Windows |
| `Install_server.sh` | ตั้งค่า Ubuntu server ใหม่ | macOS / Linux / WSL |
| `first_deploy.sh` / `deploy.sh` | deploy แบบเว็บไม่ล่ม | macOS / Linux / WSL |

## 0. ติดตั้งเครื่องมือสำหรับพัฒนา (เครื่องนักพัฒนา)

ใช้ครั้งแรกหลัง `git clone` หรือเมื่อเปลี่ยนเครื่อง — รันซ้ำได้ (ของที่ติดตั้งแล้วจะข้าม)

**macOS** (Apple Silicon / Intel):

```bash
bash scripts/install_dev.sh
bash scripts/install_dev.sh --with-apps     # + VS Code และ pgAdmin 4
```

**Windows 10/11** (PowerShell — สคริปต์จะขอสิทธิ์ Administrator เอง):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install_dev.ps1
powershell -ExecutionPolicy Bypass -File scripts\install_dev.ps1 -WithApps -WithWsl
```

ถ้ามี Git Bash อยู่แล้ว ใช้ `bash scripts/install_dev.sh` ได้เช่นกัน (จะส่งต่อไปที่ `install_dev.ps1` ให้)

**สิ่งที่ติดตั้ง / ทำให้**

| ขั้น | macOS | Windows |
|---|---|---|
| ตัวจัดการแพ็กเกจ | Xcode Command Line Tools + Homebrew | winget (มีใน Windows 10/11) |
| Git | Homebrew (ถ้ายังไม่มี) | `Git.Git` (มี Git Bash + OpenSSH) และตั้ง `core.autocrlf input` |
| Node.js ตาม `.nvmrc` (24) | ใช้ nvm ถ้ามีอยู่แล้ว ไม่งั้นใช้ `node@24` ของ Homebrew | nvm-windows → `nvm install 24` |
| PostgreSQL 18 | `postgresql@18` (brew services, port 5432) | `PostgreSQL.PostgreSQL.18` (Windows service, port 5432) |
| role + database | สร้างตาม `DATABASE_URL` ใน `.env.dev` (ค่าเริ่มต้น `postgres` / `postgres` / `absolute_dev`) | เหมือนกัน — รหัส superuser `postgres` ใช้ค่าจาก `.env.dev` |
| โปรเจกต์ | สร้าง `.env.dev` (ถ้ายังไม่มี) → `npm ci` → `prisma migrate deploy` → `npm run db:seed` | เหมือนกัน |
| ทางเลือก | `--with-apps`: VS Code, pgAdmin 4 | `-WithApps`: VS Code, pgAdmin 4 · `-WithWsl`: WSL + Ubuntu |

ตัวเลือกอื่น: `--skip-db` / `-SkipDb` (ไม่ติดตั้ง PostgreSQL), `--skip-project` / `-SkipProject` (ติดตั้งแค่เครื่องมือ),
`-y` / `-Yes` (ไม่ถามก่อนติดตั้ง)

หลังติดตั้งเสร็จ **เปิด terminal ใหม่** (ให้ PATH ใหม่มีผล) แล้ว:

```bash
npm run dev          # http://localhost:3000
npm run db:studio    # ดูข้อมูลในฐานข้อมูล
```

หลังบ้าน: `http://localhost:3000/admin-login` ด้วย `ADMIN_EMAIL` / `ADMIN_PASSWORD` ใน `.env.dev`

**หมายเหตุ**

- ถ้ามี PostgreSQL รันอยู่ที่ port 5432 แล้ว (เช่น Postgres.app, Docker) สคริปต์จะใช้ตัวนั้น ไม่ติดตั้งซ้ำ
- ถ้า `.env.dev` ชี้ไปฐานข้อมูลบนคลาวด์ (เช่น Neon) สคริปต์จะข้ามการติดตั้ง PostgreSQL บนเครื่อง **และไม่รัน migrate / seed**
  (ฐานข้อมูลนอกเครื่องไม่ถูกแตะเด็ดขาด) ถ้าเป็นฐานข้อมูล dev ของคุณเอง ให้รัน `npm run db:migrate` และ `npm run db:seed` เอง
- ไม่แก้ `.env.dev` ที่มีอยู่แล้ว และไม่เปลี่ยนรหัสผ่านของ role ที่มีอยู่แล้ว
- role ที่สร้างให้เป็น superuser เพื่อให้ `prisma migrate dev` สร้าง shadow database ได้ — ใช้กับเครื่อง dev เท่านั้น
- **Windows:** สคริปต์ server/deploy (`Install_server.sh`, `deploy.sh`) ใช้ SSH multiplexing ซึ่ง Git Bash ไม่รองรับ
  ให้รันใน WSL (ติดตั้งด้วย `-WithWsl`) หรือบน macOS
  — ใน WSL ให้ clone โปรเจกต์ไว้ในฝั่ง Linux (`~/...` ไม่ใช่ `/mnt/c/...`) และติดตั้ง Node.js 24 ด้วย nvm
  เพราะ deploy จะ build บนเครื่องและ `node_modules` ของ Windows ใช้ใน Linux ไม่ได้

---

# ขึ้นเว็บจริง — ตั้งค่า server และ deploy

ทำตามลำดับ 1 → 2 → 3 รายละเอียดของแต่ละสคริปต์อยู่ในหัวข้อถัดไปของไฟล์นี้

| ขั้น | ทำที่ไหน | ใช้เวลา |
|---|---|---|
| 1. ตั้งค่า server ครั้งแรก + ติดตั้ง service | เครื่อง local → `scripts/Install_server.sh` | ~10–15 นาที |
| 2. Domain / DNS / SSL | ผู้ให้บริการโดเมน / DNS + server | DNS อาจรอ 5 นาที – 24 ชม. |
| 3. Deploy ครั้งแรก + อัปเกรด | เครื่อง local → `scripts/first_deploy.sh` / `scripts/deploy.sh` | ~3–5 นาที ต่อครั้ง |

ทุกสคริปต์รันจาก **เครื่อง local** (macOS / Linux) แล้ว SSH ไปทำงานบน server ให้เอง
ค่าในคู่มือนี้เป็นค่าเริ่มต้นของโปรเจกต์: ชื่อแอป `absolute` (อ่านจาก `package.json`), โฟลเดอร์แอป `/var/www/absolute`,
alias SSH `absolute-server` ส่วน `example.com` ให้แทนด้วยโดเมนจริง

## 1. ตั้งค่า server ครั้งแรก

**เตรียม server** — เช่น Droplet ของ DigitalOcean: Ubuntu 24.04 LTS, RAM 2 GB ขึ้นไป
(1 GB ใช้ได้ สคริปต์เพิ่ม swap ให้) ตั้ง root password ไว้ (หรือใช้ SSH key เดิม) แล้วจด IP

**รันบนเครื่อง local** (ที่ root ของโปรเจกต์):

```bash
bash scripts/Install_server.sh
```

สคริปต์จะถาม: IP, root password, ชื่อ user ใหม่ + รหัสผ่าน (ใช้กับ sudo), email GitHub,
domain และ email ของ admin คนแรก ตอบ `n` ที่คำถาม "Issue SSL now?" ถ้า DNS ยังไม่ชี้มาที่ server (ไปทำในขั้นที่ 2)

**Service ที่ติดตั้งให้**

| Service | ใช้ทำอะไร | หมายเหตุ |
|---|---|---|
| OpenSSH (ล็อกแล้ว) | เข้า server | ห้าม root, ห้าม password, เข้าได้เฉพาะ user ใหม่ด้วย SSH key |
| Nginx | reverse proxy → Next.js | site config: `/etc/nginx/sites-available/absolute` |
| PostgreSQL 18 | database | ฟังเฉพาะ localhost, สร้าง DB + user ให้ |
| pgAdmin 4 (Docker) | จัดการ database ผ่านเว็บ | เข้าผ่าน SSH tunnel เท่านั้น → `http://localhost:5050` |
| Node.js 24 + PM2 | รัน Next.js, start เองตอน reboot | process ชื่อ `absolute-3000` / `absolute-3001` |
| Certbot | SSL Let's Encrypt | ต่ออายุอัตโนมัติ (`certbot.timer`) |
| UFW | firewall | เปิดเฉพาะ port SSH, 80, 443 |
| Fail2ban | กันเดารหัส SSH | แบน 1 ชม. เมื่อผิด 5 ครั้ง |
| unattended-upgrades, swap, timezone | ความปลอดภัย / เสถียร | Asia/Bangkok |

**ผลลัพธ์** อยู่ที่ `scripts/servers/<ip>-<เวลา>/` (อยู่ใน `.gitignore` — สคริปต์เพิ่มให้เองถ้ายังไม่มี):
`SERVER_INFO.md` (รหัสผ่าน + วิธีใช้ทั้งหมด), `server.conf` (ให้ deploy ใช้), `env.production`, `install.log`
และ SSH key `~/.ssh/id_ed25519_<ip>_<user>` + alias `ssh absolute-server`

**ทางเลือก (ไม่จำเป็นสำหรับ deploy):** นำ `github_key_on_server.pub` ไปใส่ GitHub ถ้าต้องการ `git clone` บน server
(การ deploy ปกติ build บน local แล้วอัปโหลด ไม่ต้องใช้ GitHub)

## 2. Domain, DNS และ SSL

1. **ที่จดโดเมน (Registrar)** — จะใช้ DNS ของที่จดโดเมนเลย หรือเปลี่ยน Nameserver ไปที่ผู้ให้บริการ DNS อื่น
   (เช่น `ns1/ns2/ns3.digitalocean.com` หรือ Cloudflare) ก็ได้ แต่ให้ใช้ที่ใดที่หนึ่งเท่านั้น
2. **สร้าง DNS record**

   | Type | Hostname | Value |
   |---|---|---|
   | A | `@` | `<IP ของ server>` |
   | A | `www` | `<IP ของ server>` |

3. **ตรวจว่า DNS ใช้ได้แล้ว** (บนเครื่อง local) — ต้องได้ IP ของ server ทั้งสองบรรทัด

   ```bash
   dig +short example.com
   dig +short www.example.com
   dig NS example.com +short
   ```
4. **ให้ nginx รู้จักโดเมน** — ใน `scripts/servers/<server>/server.conf` ต้องมี `DOMAIN=example.com`
   แล้ว deploy (ขั้นที่ 3) สคริปต์จะแก้ `server_name` ของ nginx ให้อัตโนมัติ
   หรือแก้เองบน server:
   `sudo sed -i 's/server_name .*;/server_name example.com www.example.com;/' /etc/nginx/sites-available/absolute && sudo nginx -t && sudo systemctl reload nginx`
5. **ออก SSL** (บน server: `ssh absolute-server`)

   ```bash
   sudo certbot --nginx -d example.com -d www.example.com --redirect -m <email> --agree-tos
   sudo certbot renew --dry-run        # ตรวจว่าต่ออายุอัตโนมัติได้
   ```
6. แก้ `ENABLE_SSL=y` ใน `server.conf` (มีผลแค่ลิงก์ https ที่แสดง — ตอน deploy สคริปต์ตรวจจาก nginx เองว่ามี SSL หรือไม่)
7. URL หลักของเว็บ (canonical / Open Graph / sitemap) คือ `SITE_URL` ใน `.env` บน server — ตรวจว่าเป็น `https://example.com`

**ถ้าออก SSL ไม่ผ่าน:** `NXDOMAIN` = DNS ยังไม่มี record หรือ Nameserver ยังไม่เปลี่ยน → กลับไปข้อ 1–3 แล้วรอ

## 3. Deploy เว็บแอป และอัปเกรด

### 3.1 Deploy ครั้งแรก

1. ตรวจไฟล์ `scripts/servers/<server>/env.production` — ไฟล์นี้จะถูกส่งขึ้นเป็น `/var/www/absolute/shared/.env` ครั้งแรกครั้งเดียว
   มี `DATABASE_URL`, `DIRECT_URL`, `SITE_URL`, `ADMIN_EMAIL` และ `ADMIN_PASSWORD` (สุ่มให้) อยู่แล้ว
   (seed ใช้สองค่าหลังสร้างบัญชี admin คนแรก) ถ้าแอปต้องใช้ค่าอื่นเพิ่ม ให้ใส่ก่อน deploy
2. Deploy

   ```bash
   bash scripts/first_deploy.sh
   ```

   สคริปต์จะ backup ทุก database → migrate → seed (เฉพาะ database ว่าง) → build บน local → อัปโหลด →
   รันเวอร์ชันใหม่คู่ขนาน → health check → สลับแบบเว็บไม่ล่ม
   ถ้าขั้นไหนล้มจะ rollback ให้เอง (เว็บยังเป็นเวอร์ชันเดิม)
3. เปิด `https://example.com` และหลังบ้านที่ `https://example.com/admin-login`
   แล้วเปลี่ยนรหัสผ่าน admin และแก้ข้อมูลตัวอย่างที่ seed สร้างไว้

### 3.2 อัปเกรด เมื่อพัฒนาระบบเพิ่ม

ใช้สคริปต์เดิมได้ทุกครั้ง — `scripts/deploy.sh` คือชื่อสั้นของ `first_deploy.sh` (ทำงานเหมือนกันทุกอย่าง)

```bash
# 1) พัฒนาและทดสอบบนเครื่อง
npm run dev
npm run build                       # ตรวจว่า build ผ่านก่อนขึ้นจริง

# 2) ถ้าแก้ schema → สร้าง migration บนเครื่อง (ห้ามแก้ DB บน server ตรง ๆ)
npm run db:migrate -- --name <ชื่อการเปลี่ยนแปลง>

# 3) commit
git add -A && git commit -m "..."

# 4) ขึ้นเว็บจริง
bash scripts/deploy.sh
```

สคริปต์จะ backup ทุก database ก่อน → รัน migration ใหม่ → build → สลับแบบเว็บไม่ล่ม →
ถ้าพังจะ rollback ทั้งโค้ดและ database ให้เอง

**กรณีพิเศษ**

| เปลี่ยนอะไร | ต้องทำเพิ่ม |
|---|---|
| เพิ่ม/เปลี่ยน env (API key, SMTP ฯลฯ) | **ใส่ค่าจริงบน server ก่อน deploy**: `ssh absolute-server` → `nano /var/www/absolute/shared/.env` (build ใช้ค่าจากไฟล์นี้) |
| แก้ schema แบบเพิ่ม (ตาราง/คอลัมน์ใหม่) | ไม่มี — deploy ได้เลย |
| ลบ/เปลี่ยนชื่อคอลัมน์ | แยก 2 รอบ: รอบแรก deploy โค้ดที่เลิกใช้คอลัมน์นั้น, รอบสองค่อย migration ลบ (ช่วงสลับ เวอร์ชันเก่ากับใหม่ใช้ DB เดียวกันไม่กี่วินาที) |
| เพิ่ม npm package | ไม่มี — `npm ci` บน server ติดตั้งตาม `package-lock.json` (อย่าลืม commit lock file) |
| เวอร์ชันใหม่มีปัญหาหลังขึ้นแล้ว | `bash scripts/deploy.sh --rollback` (ย้อนโค้ด ไม่ย้อน database) |
| ต้องย้อน database ด้วย | ดูหัวข้อ "Restore database เอง" ด้านล่าง |
| เปลี่ยนเฉพาะค่าใน `.env` | แก้ `shared/.env` แล้วรัน `bash scripts/deploy.sh` (เว็บไม่ล่ม) |
| อัปเดต OS / security | อัตโนมัติ (unattended-upgrades) — reboot เป็นครั้งคราว: `sudo reboot` (PM2 start เว็บให้เอง) |

| คำสั่ง | ใช้เมื่อ |
|---|---|
| `bash scripts/deploy.sh` | deploy / อัปเกรด |
| `bash scripts/deploy.sh --status` | ดู release ที่รันอยู่, release, backup |
| `bash scripts/deploy.sh --rollback` | ย้อนกลับเวอร์ชันก่อนหน้า |
| `ssh absolute-server` แล้ว `pm2 logs` | ดู log ของเว็บ |

**เช็กลิสต์ว่าครบแล้ว**

- [ ] `ssh absolute-server` เข้าได้, `ssh root@<ip>` เข้าไม่ได้
- [ ] `dig +short example.com` ได้ IP ของ server
- [ ] `https://example.com` มีกุญแจ และ `http://` redirect ไป https
- [ ] หน้าเว็บมี CSS ครบ, `/admin-login` ใช้ได้
- [ ] `bash scripts/deploy.sh --status` แสดง "Website: OK"
- [ ] สำรอง `scripts/servers/` (รหัสผ่าน + key) ไว้ในที่ปลอดภัย

---

# scripts/Install_server.sh — คู่มือใช้งาน

ตั้งค่า **Ubuntu server ใหม่** ให้พร้อมรันแอป Next.js นี้แบบ production
รันจาก **เครื่อง local** (macOS / Linux) แล้วสคริปต์จะ SSH ไปทำงานบน server ให้เอง

## สิ่งที่ต้องมี

- Server ใหม่ Ubuntu 22.04 / 24.04 / 26.04 ที่ login ด้วย `root` + password ได้ (หรือ user ที่ sudo ได้ / key file เดิม)
- เครื่อง local มี `ssh`, `ssh-keygen`, `openssl` (macOS มีให้แล้ว) และ OpenSSH 8.4+ เพื่อส่ง password อัตโนมัติ
- ถ้าจะออก SSL ตอนติดตั้ง: DNS ต้องชี้มาที่ server แล้ว

## วิธีรัน

```bash
bash scripts/Install_server.sh
```

ติดตั้ง/อัปเดตเฉพาะโปรแกรมซ้ำ (หลังล็อก SSH แล้ว ใช้ user ใหม่ + key):

```bash
bash scripts/Install_server.sh --stack-only
```

## สคริปต์จะถามอะไรบ้าง

| คำถาม | ตัวอย่าง / ค่าเริ่มต้น |
|---|---|
| IP ของ server | `203.0.113.10` |
| SSH port | `22` |
| user เริ่มต้น + วิธี login | `root` + password |
| user ใหม่ + รหัสผ่าน (ใช้กับ sudo) | `deploy` |
| Email GitHub | ใช้สร้าง SSH key สำหรับ GitHub บน server |
| Domain (เว้นว่างได้) | `example.com` |
| ชื่อแอป / port / โฟลเดอร์ | `absolute` / `3000` / `/var/www/absolute` |
| Health-check paths | `/th /admin-login` (เพราะ `/` แค่ redirect ไป `/th` หรือ `/en`) |
| Node.js / PostgreSQL version | `24` / `18` |
| ชื่อ database / db user | `absolute` |
| Email ของ admin คนแรก | `admin@<domain>` |
| Email pgAdmin | email GitHub |
| ออก SSL ตอนนี้ไหม | `n` |

รหัสผ่าน database, pgAdmin และ `ADMIN_PASSWORD` สุ่มให้อัตโนมัติ
ค่าเริ่มต้นของโปรเจกต์ (health paths, Node version, timezone) แก้ได้ที่ส่วนบนของสคริปต์

## สคริปต์ทำอะไร (ตามลำดับ)

1. **สร้าง SSH key บน local** แบบ ed25519 ชื่อ `~/.ssh/id_ed25519_<ip>_<user>`
   ถ้ามีไฟล์ชื่อนี้อยู่แล้วจะต่อท้ายด้วยเวลา — **ไม่ทับ key เดิมเด็ดขาด**
2. **SSH ด้วย root/password** → สร้าง user ใหม่ (กลุ่ม `sudo`), ตั้งรหัสผ่าน,
   ใส่ public key ลง `authorized_keys`, สร้าง **GitHub key** `~/.ssh/id_ed25519_github` บน server
   พร้อม `~/.ssh/config` สำหรับ github.com และ `git config` email/name
3. **ทดสอบก่อนล็อก**: login user ใหม่ด้วย key และทดสอบ sudo — ถ้าไม่ผ่านจะหยุด **โดยยังไม่ล็อก** จึงไม่โดนล็อกตัวเองออก
4. **ล็อก SSH** (`/etc/ssh/sshd_config.d/00-server-hardening.conf`)
   - `PermitRootLogin no` — ห้าม SSH ด้วย root
   - `PasswordAuthentication no` — ใช้ได้เฉพาะ SSH key
   - `AllowUsers <user ใหม่>` — อนุญาตเฉพาะ user ใหม่
   - ตรวจ `sshd -t` ก่อน reload (ถ้าผิดจะย้อนกลับเอง) แล้วทดสอบซ้ำว่า key เข้าได้และ password ถูกปฏิเสธ
5. **ติดตั้งโปรแกรม**
   - Nginx (reverse proxy → `127.0.0.1:3000`, gzip, cache `/_next/static`)
   - PostgreSQL 18 จาก repo ทางการ (PGDG) + สร้าง database/user (ฟังเฉพาะ localhost)
   - pgAdmin 4 (Docker, `127.0.0.1:5050` — เข้าผ่าน SSH tunnel เท่านั้น)
   - Node.js (NodeSource) + PM2 (auto start ตอน reboot)
   - Certbot, UFW (เปิดเฉพาะ port SSH ที่กรอก, 80, 443), Fail2ban
   - swap 2 GB (ถ้า RAM < 4 GB), unattended-upgrades, timezone
   - โฟลเดอร์แอป `/var/www/<app>` เป็นของ user ใหม่
6. **บันทึกค่าทุกอย่างบน local** และแสดงผลบนจอ

## ไฟล์ที่ได้หลังรัน (บน local)

```
scripts/servers/<ip>-<วันเวลา>/
├── SERVER_INFO.md            ← ค่าทั้งหมด + วิธีใช้งาน (รหัสผ่านจริง!)
├── server.conf               ← ให้ first_deploy.sh / deploy.sh อ่าน
├── env.production            ← .env ของ production (DATABASE_URL, SITE_URL, ADMIN_*)
├── github_key_on_server.pub  ← public key ของ server สำหรับใส่ใน GitHub
└── install.log
~/.ssh/id_ed25519_<ip>_<user>(.pub)   ← key สำหรับ SSH เข้า server
~/.ssh/config                          ← (ถ้าตอบ Y) เพิ่ม Host <app>-server, backup เดิมเป็น config.bak.<เวลา>
```

> `scripts/servers/` อยู่ใน `.gitignore` — **ห้าม commit** และควรสำรองไว้ในที่ปลอดภัย (เช่น password manager)

## หมายเหตุ / ข้อควรระวัง

- หลังรันเสร็จ **root และการ login ด้วย password จะใช้ไม่ได้อีก** — เก็บ private key ให้ดี
  ถ้าทำ key หาย ต้องเข้าผ่าน Web/VNC console ของผู้ให้บริการ แล้ว login ด้วย user ใหม่ + รหัสผ่าน แล้วเพิ่ม key ใหม่
- รันซ้ำแบบเต็มได้ก็ต่อเมื่อ server ยังเข้าด้วย root/password ได้ หลังล็อกแล้วให้ใช้ `--stack-only`
- ทุกขั้นบน server รันซ้ำได้ (ไม่สร้าง user/DB/key ซ้ำ)
- รหัสผ่าน pgAdmin ใช้ค่าจากการรันครั้งแรกเท่านั้น (container เดิมจะไม่ถูกสร้างใหม่)
- กฎของ UFW ใช้ port SSH ที่กรอก จึงไม่โดนล็อกออกถ้าใช้ port อื่นที่ไม่ใช่ 22

---

# scripts/first_deploy.sh — Deploy แบบเว็บไม่ล่ม + Rollback อัตโนมัติ

ใช้หลังจากรัน `Install_server.sh` แล้ว (อ่านค่าจาก `scripts/servers/<server>/server.conf` อัตโนมัติ)
รันจากเครื่อง local:

```bash
bash scripts/first_deploy.sh              # deploy (ใช้ได้ทั้งครั้งแรกและครั้งต่อไป)
bash scripts/first_deploy.sh --status     # ดู release ปัจจุบัน / ก่อนหน้า / backup
bash scripts/first_deploy.sh --rollback   # ย้อนกลับไป release ก่อนหน้า (เว็บไม่ล่ม)
bash scripts/first_deploy.sh --conf scripts/servers/<server>/server.conf   # ถ้ามีหลาย server
```

สคริปต์จะถามรหัส sudo ของ user บน server ครั้งเดียว (หรือตั้ง `DEPLOY_SUDO_PASS=...` ไว้ล่วงหน้า)

## ลำดับการทำงาน

| ขั้น | ทำอะไร | ถ้าล้ม |
|---|---|---|
| 1. ตรวจ local | node/npm, เตือนถ้ามีไฟล์ยังไม่ commit, ล็อกไม่ให้ deploy ซ้อน | หยุด — server ไม่ถูกแตะ |
| 2. Backup | `pg_dumpall` (ทุก DB) + `pg_dump` ราย DB + `.env` + nginx config + pgAdmin data + รายการ pm2 แล้ว **ตรวจว่า backup เปิดได้จริง** | หยุด — ไม่ deploy ต่อ |
| 3. Migrate + Build | เปิด SSH tunnel ไป PostgreSQL → `prisma migrate deploy` → `prisma db seed` (เฉพาะ DB ว่าง) → `npm run build` **บน local** ด้วย database จริง | restore database จาก backup ข้อ 2 |
| 4. อัปโหลด | แพ็กไฟล์ (ไม่รวม `.env*`, `.next/cache`) → ส่งขึ้น → ตรวจ sha256 → แตกเป็น `releases/<เวลา>` → `npm ci` บน server (รัน `prisma generate` ให้) | ลบ release ใหม่ + restore DB (ถ้า migrate ไปแล้ว) |
| 5. Start คู่ขนาน | รันเวอร์ชันใหม่ที่ port สำรอง (3000 ↔ 3001) โดย **เวอร์ชันเก่ายังให้บริการอยู่** → `/th` และ `/admin-login` ต้องได้ 200 | ถอดเวอร์ชันใหม่ เว็บยังเป็นเวอร์ชันเก่า |
| 6. สลับ | แก้ upstream ใน nginx ไป port ใหม่ → `nginx -t` → reload แบบ graceful → ตรวจผ่าน nginx อีกครั้ง | คืน nginx config เดิม + ถอดเวอร์ชันใหม่ |
| 7. ปิดงาน | ชี้ `current` → release ใหม่, รอ request ค้าง 15 วิ แล้วหยุดเวอร์ชันเก่า, `pm2 save`, เก็บ release 5 ชุด / backup 10 ชุด | — |

**เว็บไม่ล่มเพราะ** ไม่เคยหยุดเวอร์ชันเก่าก่อนที่เวอร์ชันใหม่จะผ่าน health check และ nginx ถูกสลับแล้ว

**URL ของ database ตอน build:** ทุกตัวแปรใน `DB_URL_VARS` (ค่าเริ่มต้น `DATABASE_URL DIRECT_URL`) จะถูกเปลี่ยนให้วิ่งผ่าน SSH tunnel
สำคัญมาก เพราะ `prisma.config.ts` ใช้ `DIRECT_URL` ก่อน — ถ้ายังเป็น `127.0.0.1:5432`
migration จะไปรันกับ database บนเครื่องตัวเองแทน server

## โครงสร้างบน server

```
/var/www/absolute/
├── current -> releases/20261207-160000     ← เวอร์ชันที่ให้บริการ
├── releases/<เวลา>/                        ← แต่ละเวอร์ชัน (เก็บ 5 ชุดล่าสุด)
├── shared/.env                             ← ค่าลับของ production (ใช้ร่วมทุก release)
├── backups/<เวลา>/                         ← backup ก่อน deploy แต่ละครั้ง (เก็บ 10 ชุด)
│   ├── all-databases.sql.gz                ← pg_dumpall ทุก database
│   ├── db-<ชื่อ>.dump                      ← pg_dump แบบ custom ราย database
│   └── env, nginx-site.conf, pgadmin-data.tgz, pm2.json, deploy.state
├── deploy.state                            ← CURRENT / PREVIOUS / PORT
└── bin/deploy-remote.sh                    ← สคริปต์ฝั่ง server (อัปโหลดใหม่ทุกครั้ง)
```

PM2 process ชื่อ `absolute-3000` หรือ `absolute-3001` (สลับกันแต่ละ deploy)
Log ของการ deploy แต่ละครั้งอยู่ที่ `scripts/servers/<server>/deploys/` บนเครื่อง local

## ครั้งแรก

- ถ้า server ยังไม่มี `shared/.env` สคริปต์จะส่ง `scripts/servers/<server>/env.production` ขึ้นไปให้
  (server ที่เคยตั้งด้วย `deploy.sh` ตัวเก่าที่ root ของโปรเจกต์จะมี `shared/.env.prod` — สคริปต์คัดลอกเป็น `shared/.env` ให้เอง)
- ถ้า database ยังว่าง (ยังไม่มี migration) สคริปต์จะรัน `prisma db seed` ซึ่งสร้าง admin จาก
  `ADMIN_EMAIL` / `ADMIN_PASSWORD` และข้อมูลตัวอย่าง ควบคุมได้ด้วย `SEED=auto|always|never`
- เปลี่ยนค่าใน `.env` ภายหลัง: แก้ที่ server `/var/www/absolute/shared/.env` แล้ว deploy ใหม่

## Restore database เอง (ถ้าจำเป็น)

`--rollback` ย้อนเฉพาะ **โค้ด** (เพื่อไม่ให้ข้อมูลที่เพิ่มหลัง deploy หาย) ถ้าต้องการย้อน database ด้วย:

```bash
ssh absolute-server
ls /var/www/absolute/backups/                  # เลือกเวลา backup
echo '<รหัส sudo>' | bash /var/www/absolute/bin/deploy-remote.sh restore-db <เวลา backup>

# หรือ restore ทุก database จาก pg_dumpall
gunzip -c /var/www/absolute/backups/<เวลา>/all-databases.sql.gz | sudo -u postgres psql
```

## ปรับค่าได้ด้วย environment variable

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `HEALTH_PATHS` | จาก `server.conf` (`/th /admin-login`) | path ที่ต้องตอบ 200 ก่อนสลับ (path แรกต้องเป็น HTML) |
| `HEALTH_TIMEOUT` | `120` | วินาทีที่รอเวอร์ชันใหม่พร้อม |
| `DRAIN_SECONDS` | `15` | รอ request ค้างก่อนหยุดเวอร์ชันเก่า |
| `KEEP_RELEASES` / `KEEP_BACKUPS` | `5` / `10` | จำนวนที่เก็บไว้ |
| `SEED` | `auto` | `auto` = เฉพาะ DB ว่าง, `always`, `never` |
| `DB_URL_VARS` | `DATABASE_URL DIRECT_URL` | ตัวแปรที่ให้วิ่งผ่าน tunnel ตอน migrate/build |
| `SKIP_BUILD` | `0` | `1` = ใช้ `.next` ที่ build ไว้แล้ว (สำหรับทดสอบ) |
| `DEPLOY_SUDO_PASS` | (ถาม) | รหัส sudo บน server |

## ข้อควรรู้

- Migration ควรเป็นแบบ **เพิ่ม** (ตาราง/คอลัมน์ใหม่) เพราะช่วงสลับ เวอร์ชันเก่าและใหม่ใช้ database เดียวกันไม่กี่วินาที
  ถ้าต้องลบ/เปลี่ยนชื่อคอลัมน์ ให้แยกเป็น 2 deploy
- Build บน local (macOS) แต่ `npm ci` บน server ติดตั้ง dependency ของ Linux และสร้าง Prisma client ใหม่ (`generated/` อยู่ใน `.gitignore`) จึงรันบน Linux ได้
- Build ใช้ database production ผ่าน SSH tunnel เพราะหน้าเว็บใช้ `cacheComponents` / ข้อมูลที่ cache ไว้ตอน build
- เปลี่ยนโดเมน: แก้ `DOMAIN=` ใน `server.conf` แล้ว deploy — สคริปต์แก้ `server_name` ของ nginx ให้เอง (ถ้ายังไม่มี SSL) จากนั้นออก SSL ด้วย certbot
- `deploy.sh`, `install-pm2.sh` และ `ecosystem.config.js` ที่ root ของโปรเจกต์เป็นวิธี deploy อีกแบบ (git clone + PM2 cluster)
  สคริปต์ใน `scripts/` ไม่ได้ใช้ไฟล์เหล่านั้น และตอน deploy ครั้งแรกจะหยุด PM2 process เก่าชื่อ `absolute` ให้ถ้ามีอยู่
