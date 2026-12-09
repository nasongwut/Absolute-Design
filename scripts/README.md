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
| โปรเจกต์ | สร้าง `.env.dev` (ถ้ายังไม่มี — สุ่ม `SECRET_BOX_KEY` ให้) → `npm ci --ignore-scripts` → `npm rebuild` เฉพาะแพ็กเกจที่อนุญาต → `prisma generate` → `prisma migrate deploy` → `npm run db:seed` | เหมือนกัน |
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
- ไม่แก้ `.env.dev` ที่มีอยู่แล้ว (ยกเว้นเติม `SECRET_BOX_KEY` ถ้ายังไม่มี) และไม่เปลี่ยนรหัสผ่านของ role ที่มีอยู่แล้ว
- ตัวแปรทั้งหมดดูที่ `.env.example` (ที่ root ของโปรเจกต์)
- `npm install` ปกติจะรัน `postinstall` ใน `package.json` (`prisma generate` + `prisma skills sync` ซึ่งเขียนไฟล์คู่มือของ agent — ไม่จำเป็น)
  สคริปต์ติดตั้ง / deploy ใช้ `npm ci --ignore-scripts` แล้วรันเฉพาะขั้นที่ต้องใช้เอง: `npm rebuild @prisma/engines prisma esbuild puppeteer` + `npx prisma generate`
- `npm run db:seed:control` (ข้อมูลตัวอย่างระบบควบคุมบริษัท) **ลบงานและสมุดรายวันทั้งหมด** — ใช้ได้เฉพาะฐานข้อมูลที่ชื่อลงท้าย `_dev` / `_test`
  (สคริปต์ npm ส่ง `--allow-destructive` ให้ และใช้ `.env.dev` เท่านั้น · ถ้ารันเองต้องตั้ง `ALLOW_DESTRUCTIVE_SEED=1`)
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
domain, email ของ admin คนแรก และการ backup (age public key, จำนวนวัน, rclone remote) ตอบ `n` ที่คำถาม "Issue SSL now?" ถ้า DNS ยังไม่ชี้มาที่ server (ไปทำในขั้นที่ 2)

**ครั้งแรกที่เชื่อมต่อ** สคริปต์อ่านเฉพาะ host key แบบ **ed25519** ของ server แล้วแสดง fingerprint `SHA256:...` —
**เทียบกับหน้า console ของผู้ให้บริการ** (บน server: `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`) ก่อนตอบ `y`
(กันคนดักกลางทางขโมยรหัส root) หรือระบุล่วงหน้า: `SSH_HOST_FINGERPRINT=SHA256:xxxx bash scripts/Install_server.sh`
(ต้องตรงทั้งข้อความ — ไม่ใช่แค่บางส่วน) บันทึกลง `known_hosts` เฉพาะ key ed25519 ตัวนั้น และทุกการเชื่อมต่อใช้
`HostKeyAlgorithms=ssh-ed25519` + `StrictHostKeyChecking=yes`

**Service ที่ติดตั้งให้**

| Service | ใช้ทำอะไร | หมายเหตุ |
|---|---|---|
| OpenSSH (ล็อกแล้ว) | เข้า server | ห้าม root, ห้าม password, เข้าได้เฉพาะ user ใหม่ด้วย SSH key |
| Nginx | reverse proxy → Next.js | site config: `/etc/nginx/sites-available/absolute` |
| PostgreSQL 18 | database | ฟังเฉพาะ localhost, สร้าง DB + user ให้ |
| pgAdmin 4 (Docker, pin เวอร์ชัน `PGADMIN_IMAGE`) | จัดการ database ผ่านเว็บ | เข้าผ่าน SSH tunnel เท่านั้น → `http://localhost:5050` · ใช้ `sudo docker ...` (user ไม่อยู่กลุ่ม docker) |
| Node.js 24 (apt repo NodeSource + ตรวจ signing key) + PM2 (pin `PM2_VERSION`) | รัน Next.js (ฟัง 127.0.0.1 เท่านั้น), start เองตอน reboot | process ชื่อ `absolute-3000` / `absolute-3001` |
| Backup รายคืน (`absolute-db-backup.timer`) | `pg_dump` ทุกคืน 02:30 → เข้ารหัสด้วย age/gpg → เก็บ N วัน → (ถ้าตั้ง) copy นอกเครื่องด้วย rclone | ดูหัวข้อ "Backup และกุญแจ" ด้านล่าง |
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
   มี `DATABASE_URL`, `DIRECT_URL`, `SITE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (สุ่มให้) และ `SECRET_BOX_KEY` (สุ่มให้) อยู่แล้ว
   (seed ใช้ `ADMIN_*` สร้างบัญชีเจ้าของระบบคนแรก) ถ้าแอปต้องใช้ค่าอื่นเพิ่ม (ดู `.env.example`) ให้ใส่ก่อน deploy
   **คัดลอก `SECRET_BOX_KEY` ไปเก็บใน password manager — นอกเซิร์ฟเวอร์และนอกชุด backup**
2. Deploy

   ```bash
   bash scripts/first_deploy.sh
   ```

   สคริปต์จะ backup ทุก database → migrate → seed แบบ production (เฉพาะ database ว่าง: สร้างเฉพาะบัญชีเจ้าของระบบ
   ไม่มีข้อมูลตัวอย่าง) → ลบ `ADMIN_PASSWORD` ออกจาก `.env` บน server → build บน local → อัปโหลด →
   รันเวอร์ชันใหม่คู่ขนาน → health check → สลับแบบเว็บไม่ล่ม
   ถ้าขั้นไหนล้มจะถอดเวอร์ชันใหม่ให้เอง (เว็บยังเป็นเวอร์ชันเดิม) — **ไม่กู้ database อัตโนมัติ** ดู "Restore database เอง"
3. เปิด `https://example.com` และหลังบ้านที่ `https://example.com/admin-login`
   login ด้วย `ADMIN_EMAIL` + `ADMIN_PASSWORD` จาก `env.production` บนเครื่อง local → เปลี่ยนรหัสผ่าน →
   ลบบรรทัด `ADMIN_PASSWORD` ออกจาก `env.production`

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
ถ้าพังจะถอดเวอร์ชันใหม่ (เว็บยังเป็นเวอร์ชันเดิม) แต่ **ไม่ย้อน database ให้อัตโนมัติ** เพราะจะทำให้คำสั่งซื้อ / ข้อความ /
เอกสารที่เข้ามาระหว่าง deploy หาย — สคริปต์จะพิมพ์รหัส backup และคำสั่ง `--restore-db` ให้ผู้ดูแลตัดสินใจเอง

> **Backup ฐานข้อมูลก่อน deploy migration ที่แก้ข้อมูล** เช่น `20261208160000_unify_products` (รวมสินค้าบนเว็บกับ Part No.
> และเขียนทับสต็อกบนเว็บ) — `first_deploy.sh` ทำ backup ให้ในขั้นที่ 2 ทุกครั้ง; ถ้า deploy วิธีอื่น ให้ `pg_dump` เองก่อน
> และเก็บไฟล์ไว้จนตรวจข้อมูลแล้ว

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
| `bash scripts/deploy.sh --restore-db <เวลา backup>` | กู้ database จาก backup ตอน deploy (ต้องพิมพ์รหัส backup ยืนยัน · backup ข้อมูลปัจจุบันให้ก่อน) |
| `ssh absolute-server` แล้ว `pm2 logs` | ดู log ของเว็บ |

**เช็กลิสต์ว่าครบแล้ว**

- [ ] `ssh absolute-server` เข้าได้, `ssh root@<ip>` เข้าไม่ได้
- [ ] `dig +short example.com` ได้ IP ของ server
- [ ] `https://example.com` มีกุญแจ และ `http://` redirect ไป https
- [ ] หน้าเว็บมี CSS ครบ, `/admin-login` ใช้ได้
- [ ] `bash scripts/deploy.sh --status` แสดง "Website: OK"
- [ ] สำรอง `scripts/servers/` (รหัสผ่าน + key) ไว้ในที่ปลอดภัย
- [ ] เก็บ `SECRET_BOX_KEY` ไว้ใน password manager (นอก server และนอกชุด backup)
- [ ] backup รายคืนเข้ารหัส (`BACKUP_AGE_RECIPIENT`) และทดลองกู้คืนแล้วอย่างน้อยหนึ่งครั้ง
- [ ] ลบ `ADMIN_PASSWORD` ออกจาก `env.production` หลังเปลี่ยนรหัสผ่าน admin แล้ว

## Backup และกุญแจ (SECRET_BOX_KEY)

**SECRET_BOX_KEY** — กุญแจ 32 ไบต์ (`openssl rand -base64 32`) ใน `shared/.env` ใช้เข้ารหัสค่าลับที่เก็บในฐานข้อมูล
(เช่น Microsoft client secret) แยกจากรหัสผ่านฐานข้อมูล
- **เก็บสำเนาไว้นอก server และนอกชุด backup ของ server** (password manager / vault) — backup ฐานข้อมูลอย่างเดียวจึงถอดรหัสค่าลับไม่ได้
- **ทำหาย = ต้องกรอก Microsoft client secret ใหม่** ในหลังบ้าน (ตั้งค่า Key ต่างๆ)
- **production ต้องมีเสมอ** (`NODE_ENV=production`): ไม่ตั้ง = แอปไม่ยอมเข้ารหัสค่าลับ (บันทึก Microsoft client secret ไม่ได้ — fail closed)
  ค่าเก่าแบบ v1 ยังอ่านได้เพื่อย้ายข้อมูล (มีคำเตือนใน log) · รหัสผู้เข้าชม (สถิติ) ใช้กุญแจสุ่มชั่วคราวแทน (ไม่คงที่ข้ามการ restart)
- server เดิมที่ยังไม่มี `SECRET_BOX_KEY`: `scripts/first_deploy.sh` **สร้างให้เอง** (`openssl rand -base64 32`) ใน `shared/.env` (600)
  แล้วเตือนให้คัดลอกไปเก็บนอก server · `deploy.sh` ที่ root ของโปรเจกต์**ไม่ยอม deploy** ถ้า `shared/.env.prod` ไม่มี (พิมพ์คำสั่งสร้างให้)
  ค่าที่เข้ารหัสแบบเดิม (v1) ยังอ่านได้ และระบบเข้ารหัสใหม่เป็น v2 ให้อัตโนมัติเมื่อมีการอ่านครั้งแรก
- เครื่อง dev ที่ไม่ตั้ง `SECRET_BOX_KEY` ใช้กุญแจจาก `DATABASE_URL` แบบเดิม (มีคำเตือน) และไม่ยอมทำงานถ้า `DATABASE_URL` ไม่มีรหัสผ่าน
- **เปลี่ยนกุญแจ (rotation):** ย้ายค่าเดิมไปที่ `SECRET_BOX_KEY_PREVIOUS` ใส่ค่าใหม่ใน `SECRET_BOX_KEY` แล้ว deploy —
  กุญแจเดิมใช้ถอดรหัสอย่างเดียว ค่าที่อ่านได้ด้วยกุญแจเดิมจะถูกเข้ารหัสใหม่ด้วยกุญแจใหม่ให้อัตโนมัติ
  (เปิดหน้า ตั้งค่า Key ต่างๆ ในหลังบ้านหนึ่งครั้ง) จากนั้นลบ `SECRET_BOX_KEY_PREVIOUS` ออก

**Backup รายคืน** (ติดตั้งโดย `Install_server.sh`)
- `/usr/local/sbin/absolute-db-backup` + `absolute-db-backup.timer` (02:30) ตั้งค่าใน `/etc/absolute-backup.conf`:
  `BACKUP_AGE_RECIPIENT` (age public key `age1...`) หรือ `BACKUP_GPG_RECIPIENT`, `KEEP_DAYS`, `RCLONE_REMOTE`
- ไม่ตั้ง recipient = ไฟล์ไม่เข้ารหัส (600) และมีคำเตือนใน journal ทุกครั้ง — ตอนติดตั้งต้องพิมพ์ `plaintext` เพื่อยืนยันว่าจะไม่เข้ารหัส
- สร้างกุญแจ age **บนเครื่องของคุณ** (ไม่ใช่บน server): `age-keygen -o backup-key.txt` → ใส่บรรทัด `age1...` (public key) ใน config
  แล้วเก็บ `backup-key.txt` ไว้นอก server
- copy นอกเครื่อง: `sudo apt install rclone && sudo rclone config` แล้วตั้ง `RCLONE_REMOTE=<remote>:<path>`
- ทดสอบ: `sudo systemctl start absolute-db-backup.service && sudo journalctl -u absolute-db-backup -n 20`
- ทดลองกู้คืนเป็นระยะ (บนเครื่องที่มี private key): `age -d -i key.txt <file>.dump.age > /tmp/x.dump && pg_restore -l /tmp/x.dump`
- backup ตอน deploy (`/var/www/absolute/backups/<เวลา>/`) มีเฉพาะ dump ของฐานข้อมูล + roles (ไม่มี hash รหัสผ่าน) + nginx config
  **ไม่มี `.env`, ข้อมูล pgAdmin หรือ env ของ pm2** อีกต่อไป และ**เข้ารหัสด้วย recipient เดียวกับ backup รายคืน**
  (อ่านจาก `/etc/absolute-backup.conf`: `*.dump.age` / `*.sql.age` หรือ `.gpg`) — ไม่มี recipient = ไฟล์ 600 + คำเตือนทุก deploy
- `deploy.sh` ที่ root ของโปรเจกต์: ใช้ `BACKUP_AGE_RECIPIENT` / `BACKUP_GPG_RECIPIENT` ใน `deploy.conf` ก่อน ถ้าไม่ตั้งจะอ่านจาก
  `/etc/<app>-backup.conf` (ถ้า user ที่ deploy อ่านได้)

---

# scripts/Install_server.sh — คู่มือใช้งาน

ตั้งค่า **Ubuntu server ใหม่** ให้พร้อมรันแอป Next.js นี้แบบ production
รันจาก **เครื่อง local** (macOS / Linux) แล้วสคริปต์จะ SSH ไปทำงานบน server ให้เอง

## สิ่งที่ต้องมี

- Server ใหม่ Ubuntu 22.04 / 24.04 / 26.04 ที่ login ด้วย `root` + password ได้ (หรือ user ที่ sudo ได้ / key file เดิม)
- เครื่อง local มี `ssh`, `ssh-keygen`, `ssh-keyscan`, `openssl` (macOS มีให้แล้ว) และ OpenSSH 8.4+ เพื่อส่ง password อัตโนมัติ
- fingerprint ของ SSH host key ของ server จากหน้า console ของผู้ให้บริการ (ใช้ยืนยันตอนเชื่อมต่อครั้งแรก)
- ถ้าจะออก SSL ตอนติดตั้ง: DNS ต้องชี้มาที่ server แล้ว

## วิธีรัน

```bash
bash scripts/Install_server.sh
```

ติดตั้ง/อัปเดตเฉพาะโปรแกรมซ้ำ (หลังล็อก SSH แล้ว ใช้ user ใหม่ + key):

```bash
bash scripts/Install_server.sh --stack-only
```

อัปเดตเฉพาะ nginx config ของ server ที่ติดตั้งไปแล้ว (rate limit, keepalive, ขนาด upload) — **ไม่ทับ SSL ของ certbot**:

```bash
bash scripts/Install_server.sh --nginx-only
```

ดูรายละเอียดในหัวข้อ "nginx: rate limit / keepalive / HSTS" ด้านล่าง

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
| age recipient สำหรับ backup (รายคืน + ตอน deploy) | `age1...` · ไม่เข้ารหัสต้องพิมพ์ `plaintext` (ไม่แนะนำ — backup มีข้อมูลลูกค้าทั้งหมด) · หรือตั้ง `BACKUP_GPG_RECIPIENT=<key>` ก่อนรัน |
| เก็บ backup กี่วัน | `14` |
| rclone remote (copy นอกเครื่อง) | เว้นว่างได้ |

รหัสผ่าน database, pgAdmin, `ADMIN_PASSWORD` และ `SECRET_BOX_KEY` สุ่มให้อัตโนมัติ
เวอร์ชัน / key ที่ pin ไว้ (`PM2_VERSION`, `PGADMIN_IMAGE`, `NODESOURCE_KEY_FPR`, `PGDG_KEY_FPR`, `GITHUB_HOST_KEY`) แก้ได้ที่ส่วนบนของสคริปต์หรือส่งเป็น env
ค่าเริ่มต้นของโปรเจกต์ (health paths, Node version, timezone) แก้ได้ที่ส่วนบนของสคริปต์

## สคริปต์ทำอะไร (ตามลำดับ)

0. **ยืนยัน SSH host key** ของ server — อ่านเฉพาะ key ed25519, fingerprint ต้องตรงกับ `SSH_HOST_FINGERPRINT` ทั้งข้อความ
   (หรือยืนยันเองหลังเทียบกับ console) แล้วบันทึกเฉพาะ key นั้นลง `~/.ssh/known_hosts`
   — การเชื่อมต่อทุกครั้งหลังจากนี้ใช้ `HostKeyAlgorithms=ssh-ed25519` + `StrictHostKeyChecking=yes`
1. **สร้าง SSH key บน local** แบบ ed25519 ชื่อ `~/.ssh/id_ed25519_<ip>_<user>`
   ถ้ามีไฟล์ชื่อนี้อยู่แล้วจะต่อท้ายด้วยเวลา — **ไม่ทับ key เดิมเด็ดขาด**
2. **SSH ด้วย root/password** → สร้าง user ใหม่ (กลุ่ม `sudo` · **ไม่อยู่กลุ่ม `docker`**), ตั้งรหัสผ่าน,
   ใส่ public key ลง `authorized_keys`, สร้าง **GitHub key** `~/.ssh/id_ed25519_github` บน server
   พร้อม `~/.ssh/config` สำหรับ github.com, host key ของ github.com แบบ **pin ไว้** (ed25519 ที่ GitHub ประกาศ
   `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU` — ไม่ใช้ `ssh-keyscan`) และ `git config` email/name
3. **ทดสอบก่อนล็อก**: login user ใหม่ด้วย key และทดสอบ sudo — ถ้าไม่ผ่านจะหยุด **โดยยังไม่ล็อก** จึงไม่โดนล็อกตัวเองออก
4. **ล็อก SSH** (`/etc/ssh/sshd_config.d/00-server-hardening.conf`)
   - `PermitRootLogin no` — ห้าม SSH ด้วย root
   - `PasswordAuthentication no` — ใช้ได้เฉพาะ SSH key
   - `AllowUsers <user ใหม่>` — อนุญาตเฉพาะ user ใหม่
   - ตรวจ `sshd -t` ก่อน reload (ถ้าผิดจะย้อนกลับเอง) แล้วทดสอบซ้ำว่า key เข้าได้และ password ถูกปฏิเสธ
5. **ติดตั้งโปรแกรม**
   - Nginx (reverse proxy → `127.0.0.1:3000`, gzip, cache `/_next/static`, rate limit, keepalive ไป upstream)
   - PostgreSQL 18 จาก repo ทางการ (PGDG — ตรวจ fingerprint ของ signing key `PGDG_KEY_FPR`) + สร้าง database/user (ฟังเฉพาะ localhost)
   - pgAdmin 4 (Docker image เวอร์ชันที่ pin, `127.0.0.1:5050` — เข้าผ่าน SSH tunnel เท่านั้น · รหัสผ่านส่งผ่าน `--env-file` 600 ไม่อยู่บน command line)
   - Node.js จาก apt repo ของ NodeSource (ตรวจ fingerprint ของ signing key + `signed-by` — ไม่ใช้ `curl | bash`) + PM2 เวอร์ชันที่ pin (auto start ตอน reboot)
   - backup ฐานข้อมูลรายคืน (systemd timer) เข้ารหัสด้วย age/gpg
   - Certbot, UFW (เปิดเฉพาะ port SSH ที่กรอก, 80, 443), Fail2ban
   - swap 2 GB (ถ้า RAM < 4 GB), unattended-upgrades, timezone
   - โฟลเดอร์แอป `/var/www/<app>` เป็นของ user ใหม่
6. **บันทึกค่าทุกอย่างบน local** (`SERVER_INFO.md` — ไม่พิมพ์รหัสผ่านลงจอ/`install.log`)

## ไฟล์ที่ได้หลังรัน (บน local)

```
scripts/servers/<ip>-<วันเวลา>/
├── SERVER_INFO.md            ← ค่าทั้งหมด + วิธีใช้งาน (รหัสผ่านจริง!)
├── server.conf               ← ให้ first_deploy.sh / deploy.sh อ่าน
├── env.production            ← .env ของ production (DATABASE_URL, SITE_URL, ADMIN_*, SECRET_BOX_KEY)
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

## nginx: rate limit / keepalive / HSTS

ไฟล์ที่สคริปต์สร้าง (`<app>` = ชื่อแอป เช่น `absolute`):

| ไฟล์ | เนื้อหา |
|---|---|
| `/etc/nginx/conf.d/<app>-ratelimit.conf` | `limit_req_zone` (login 10/นาที, ฟอร์มติดต่อ 6/นาที, track 60/นาที, ทั้งหมด 20/วินาที) + `map $http_upgrade $<app>_connection_upgrade { default upgrade; '' ''; }` |
| `/etc/nginx/snippets/<app>-proxy.conf` | `proxy_pass`, `proxy_http_version 1.1`, `Connection $<app>_connection_upgrade` (ว่างเมื่อไม่ใช่ WebSocket → ใช้ keepalive กับ upstream ได้จริง), `X-Real-IP`, `X-Forwarded-*` |
| `/etc/nginx/sites-available/<app>` | upstream (`keepalive 64`) + server: `client_max_body_size 20m` ทั่วไป, `21m` สำหรับ `/api/contact` (แอปจำกัดขนาดเองอยู่แล้ว) |

ตัวแปร map ตั้งชื่อตามแอป (`$absolute_connection_upgrade`) แทน `$connection_upgrade` เพื่อไม่ชนกับ map ชื่อเดียวกันที่อาจมีใน `nginx.conf` อยู่แล้ว

**HSTS ตั้งที่แอปที่เดียว** (`next.config.ts` ส่ง `Strict-Transport-Security: max-age=63072000; includeSubDomains` ทุก path รวม `/_next/static`)
nginx ไม่ใส่ซ้ำแล้ว (เดิมมี `snippets/<app>-security.conf` ทำให้ header ซ้ำสองบรรทัด) — `--nginx-only` ลบ snippet เดิมให้
ข้อสังเกต: response ที่ nginx ตอบเอง (เช่น 429 / 502) จะไม่มี HSTS ซึ่งไม่เป็นปัญหาเพราะ browser จำค่า HSTS จากหน้าอื่นไว้แล้ว

**Server ที่ติดตั้งไปแล้ว** (ได้ config ใหม่โดยไม่ต้องรันติดตั้งทั้งหมด):

```bash
bash scripts/Install_server.sh --nginx-only     # ถาม IP, port, user, key, รหัส sudo, ชื่อแอป
```

สิ่งที่ทำ: backup ไฟล์เดิมเป็น `*.bak.<เวลา>` → เขียน 3 ไฟล์ด้านบนใหม่ โดย **คง** port ของ upstream ที่ให้บริการอยู่ (blue/green),
`server_name` และบรรทัด SSL ของ certbot (`listen 443 ssl`, `ssl_certificate*`, `include /etc/letsencrypt/...`, `ssl_dhparam`)
แล้วใช้ server block port 80 ที่ redirect ไป https แทน block ของ certbot → `nginx -t` → reload (ถ้า `nginx -t` ไม่ผ่าน คืนไฟล์เดิมทั้งหมด)

ทำเองบน server (ถ้าไม่อยากใช้สคริปต์):

1. `sudo cp -a /etc/nginx/sites-available/absolute /etc/nginx/sites-available/absolute.bak`
2. สร้าง/แก้ `/etc/nginx/conf.d/absolute-ratelimit.conf` ให้มี `limit_req_zone` 4 บรรทัด + `limit_req_status 429;` + `map` ตามตารางด้านบน
3. ใน `/etc/nginx/sites-available/absolute` ทุก `location`: เปลี่ยน `proxy_set_header Connection "upgrade";` เป็น
   `proxy_set_header Connection $absolute_connection_upgrade;` · ใน `location = /api/contact` เพิ่ม `client_max_body_size 21m;`
   · ลบบรรทัด `include /etc/nginx/snippets/absolute-security.conf;` (HSTS มาจากแอปแล้ว) — **อย่าแตะบรรทัดที่มี `# managed by Certbot`**
4. `sudo nginx -t && sudo systemctl reload nginx` (ไม่ผ่าน → `sudo cp -a ...absolute.bak .../absolute`)
5. ตรวจ: `curl -sI https://example.com/th | grep -ci strict-transport` ต้องได้ `1`

## nginx สำหรับ deploy.sh ที่ root

`install-pm2.sh` + `deploy.sh` (root ของโปรเจกต์) ไม่ได้ติดตั้ง nginx — แต่ Next.js ฟังเฉพาะ `127.0.0.1:3000` จึง**ต้องมี** reverse proxy
ใช้ config แบบเดียวกับหัวข้อก่อนหน้า (upstream `server 127.0.0.1:3000;`) โดยต้องส่ง `X-Real-IP $remote_addr` เสมอ
(แอปใช้เป็น IP ของผู้ใช้สำหรับ rate limit / audit log) แล้วออก SSL ด้วย `sudo certbot --nginx -d example.com -d www.example.com --redirect`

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
| 1b. SECRET_BOX_KEY | ถ้า `shared/.env` ไม่มี → สร้างให้ (`openssl rand -base64 32`, ไฟล์ 600) แล้วเตือนให้เก็บสำเนานอก server | หยุด |
| 2. Backup | `pg_dump` ราย DB + roles (`--globals-only --no-role-passwords`) + nginx config แล้ว **ตรวจว่า backup เปิดได้จริง** → เข้ารหัสด้วย recipient ใน `/etc/<app>-backup.conf` (age/gpg) แล้วลบไฟล์ที่ไม่เข้ารหัส — ไม่เก็บ `.env` / pgAdmin / env ของ pm2 | หยุด — ไม่ deploy ต่อ |
| 3. Migrate + Build | อ่าน `.env` ของ server แบบข้อมูล (ไม่ `source`) เอาเฉพาะ `DATABASE_URL DIRECT_URL SITE_URL ADMIN_EMAIL NEXT_PUBLIC_*` (**ไม่ส่ง `SECRET_BOX_KEY` ออกจาก server** — ใช้ตอน runtime เท่านั้น) → SSH tunnel → `prisma migrate deploy` → seed แบบ production (เฉพาะ DB ว่าง) → `npm run build` **บน local** ด้วย database จริง | หยุด — **ไม่ restore DB อัตโนมัติ** พิมพ์รหัส backup + คำสั่ง `--restore-db` |
| 4. อัปโหลด | แพ็กไฟล์ (ไม่รวม `.env*`, `.next/cache`) → ส่งขึ้น → ตรวจ sha256 → แตกเป็น `releases/<เวลา>` → `npm ci --ignore-scripts` + `npm rebuild` เฉพาะแพ็กเกจที่อนุญาต + `prisma generate` บน server | ลบ release ใหม่ (DB ไม่ถูกย้อน — ดูข้อความที่สคริปต์พิมพ์) |
| 5. Start คู่ขนาน | รันเวอร์ชันใหม่ที่ port สำรอง (3000 ↔ 3001) โดย **เวอร์ชันเก่ายังให้บริการอยู่** → `/th` และ `/admin-login` ต้องได้ 200 | ถอดเวอร์ชันใหม่ เว็บยังเป็นเวอร์ชันเก่า |
| 6. สลับ | แก้ upstream ใน nginx ไป port ใหม่ → `nginx -t` → reload แบบ graceful → ตรวจผ่าน nginx อีกครั้ง | คืน nginx config เดิม + ถอดเวอร์ชันใหม่ |
| 7. ปิดงาน | ชี้ `current` → release ใหม่, รอ request ค้าง 15 วิ แล้วหยุดเวอร์ชันเก่า, `pm2 save`, เก็บ release 5 ชุด / backup 10 ชุด | — |

**เว็บไม่ล่มเพราะ** ไม่เคยหยุดเวอร์ชันเก่าก่อนที่เวอร์ชันใหม่จะผ่าน health check และ nginx ถูกสลับแล้ว

**URL ของ database ตอน build:** ทุกตัวแปรใน `DB_URL_VARS` (ค่าเริ่มต้น `DATABASE_URL DIRECT_URL`) จะถูกเปลี่ยนให้วิ่งผ่าน SSH tunnel
สำคัญมาก เพราะ `prisma.config.ts` ใช้ `DIRECT_URL` ก่อน — ถ้ายังเป็น `127.0.0.1:5432`
migration จะไปรันกับ database บนเครื่องตัวเองแทน server (ถ้า server ไม่มี `DIRECT_URL` สคริปต์ใช้ `DATABASE_URL` แทน ไม่ใช้ค่าจาก `.env` บนเครื่อง)

**ทำไม build ต้องใช้ database:** `generateStaticParams` ของหน้าเว็บสาธารณะ (สินค้า ผลงาน ข่าว บริการ) และข้อมูล `"use cache"`
ใน `lib/site/*` ถูก prerender ตอน `next build` จึงต้องมี `DATABASE_URL` · ส่วน `SECRET_BOX_KEY` ใช้เฉพาะตอนแอปรัน
(`lib/secret-box.ts` ตอนเข้ารหัส/ถอดรหัส และ `lib/analytics/visitor.ts` ตอนนับผู้เข้าชม — ไม่มีการเรียกตอน import หรือ prerender)

**`.env` ของ server ไม่ถูกรันเป็น shell:** สคริปต์อ่านเฉพาะบรรทัด `KEY=value` เป็นข้อมูล และ export เฉพาะตัวแปรใน `BUILD_ENV_VARS`
+ `NEXT_PUBLIC_*` — ถ้า server ถูกเจาะ การแก้ `.env` จึงรันคำสั่งบนเครื่องนักพัฒนาไม่ได้
(ทางที่ดีกว่าในอนาคต: ให้ migrate/build บน CI หรือบน server แทนเครื่องนักพัฒนา)

## โครงสร้างบน server

```
/var/www/absolute/
├── current -> releases/20261207-160000     ← เวอร์ชันที่ให้บริการ
├── releases/<เวลา>/                        ← แต่ละเวอร์ชัน (เก็บ 5 ชุดล่าสุด)
├── shared/.env                             ← ค่าลับของ production (ใช้ร่วมทุก release)
├── backups/<เวลา>/                         ← backup ก่อน deploy แต่ละครั้ง (เก็บ 10 ชุด, 700/600)
│   ├── globals.sql(.age)                   ← roles (ไม่มี hash รหัสผ่าน)
│   ├── db-<ชื่อ>.dump(.age)                ← pg_dump แบบ custom ราย database (.age/.gpg = เข้ารหัส)
│   └── nginx-site.conf, deploy.state       ← (ไม่มี .env / pgAdmin / pm2 env)
├── deploy.state                            ← CURRENT / PREVIOUS / PORT
└── bin/deploy-remote.sh                    ← สคริปต์ฝั่ง server (อัปโหลดใหม่ทุกครั้ง)
```

PM2 process ชื่อ `absolute-3000` หรือ `absolute-3001` (สลับกันแต่ละ deploy)
Log ของการ deploy แต่ละครั้งอยู่ที่ `scripts/servers/<server>/deploys/` บนเครื่อง local

## ครั้งแรก

- ถ้า server ยังไม่มี `shared/.env` สคริปต์จะส่ง `scripts/servers/<server>/env.production` ขึ้นไปให้
  (server ที่เคยตั้งด้วย `deploy.sh` ตัวเก่าที่ root ของโปรเจกต์จะมี `shared/.env.prod` — สคริปต์คัดลอกเป็น `shared/.env` ให้เอง)
- ถ้า database ยังว่าง (ยังไม่มี migration) สคริปต์จะรัน `SEED_MODE=production prisma db seed` ซึ่งสร้าง**เฉพาะ**บัญชีเจ้าของระบบจาก
  `ADMIN_EMAIL` / `ADMIN_PASSWORD` (เมื่อยังไม่มี owner) + ข้อมูลบริษัท — ไม่มีผู้ใช้ / สินค้า / คำสั่งซื้อตัวอย่าง
  และไม่เปลี่ยน role / รหัสผ่านของบัญชีที่มีอยู่แล้ว ควบคุมได้ด้วย `SEED=auto|always|never`
- หลัง seed สำเร็จ สคริปต์ลบ `ADMIN_PASSWORD` ออกจาก `shared/.env` บน server ให้เอง
- เปลี่ยนค่าใน `.env` ภายหลัง: แก้ที่ server `/var/www/absolute/shared/.env` แล้ว deploy ใหม่

## Restore database เอง (ถ้าจำเป็น)

`--rollback` ย้อนเฉพาะ **โค้ด** (เพื่อไม่ให้ข้อมูลที่เพิ่มหลัง deploy หาย) และ deploy ที่ล้มเหลวจะ**ไม่**ย้อน database ให้อัตโนมัติ
ถ้าตรวจแล้วว่าต้องย้อน database จริง (ข้อมูลที่เขียนหลังเวลา backup จะหายทั้งหมด):

```bash
bash scripts/deploy.sh --status                         # ดูรายการ backup
bash scripts/deploy.sh --restore-db <เวลา backup>        # พิมพ์รหัส backup เพื่อยืนยัน — สคริปต์ backup ข้อมูลปัจจุบันก่อนแล้วจึงกู้
```

**backup ที่เข้ารหัส** (`db-<ชื่อ>.dump.age`): private key ไม่อยู่บน server (ถูกต้องแล้ว) — `--restore-db` จะบอกขั้นตอน:
คัดลอก `.age` มาเครื่องที่มี key → `age -d -i backup-key.txt db-<ชื่อ>.dump.age > db-<ชื่อ>.dump` → อัปโหลดกลับไปที่โฟลเดอร์ backup
เดิม (`chmod 600`) → รัน `--restore-db <เวลา>` อีกครั้ง (สคริปต์ลบไฟล์ที่ถอดรหัสแล้วให้หลังกู้เสร็จ)

หรือทำเองบน server (อย่าใส่รหัสผ่านใน `echo` — จะค้างใน shell history):

```bash
ssh absolute-server
ls /var/www/absolute/backups/                  # เลือกเวลา backup
read -rs -p 'sudo password: ' P; echo; printf '%s\n' "$P" | bash /var/www/absolute/bin/deploy-remote.sh restore-db <เวลา backup>; unset P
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
| `BUILD_ENV_VARS` | `DATABASE_URL DIRECT_URL SITE_URL ADMIN_EMAIL` | ตัวแปรเดียวที่อ่านจาก `.env` ของ server มาใช้ตอน migrate/build (+ `NEXT_PUBLIC_*` ทุกตัว) |
| `BACKUP_CONF` | `/etc/<app>-backup.conf` | ไฟล์ที่มี `BACKUP_AGE_RECIPIENT` / `BACKUP_GPG_RECIPIENT` สำหรับเข้ารหัส backup ตอน deploy |
| `REBUILD_PKGS` | `@prisma/engines prisma esbuild puppeteer` | แพ็กเกจที่อนุญาตให้รัน install script (`npm ci --ignore-scripts` แล้ว `npm rebuild` เฉพาะตัวนี้) |
| `SSH_HOST_FINGERPRINT` | (ถาม) | fingerprint `SHA256:...` ของ host key **ed25519** ที่ต้องตรงทั้งข้อความ ตอนเชื่อมต่อ server ครั้งแรกจากเครื่องนี้ |
| `SKIP_BUILD` | `0` | `1` = ใช้ `.next` ที่ build ไว้แล้ว (สำหรับทดสอบ) |
| `DEPLOY_SUDO_PASS` | (ถาม) | รหัส sudo บน server |

## ข้อควรรู้

- Migration ควรเป็นแบบ **เพิ่ม** (ตาราง/คอลัมน์ใหม่) เพราะช่วงสลับ เวอร์ชันเก่าและใหม่ใช้ database เดียวกันไม่กี่วินาที
  ถ้าต้องลบ/เปลี่ยนชื่อคอลัมน์ ให้แยกเป็น 2 deploy
- Build บน local (macOS) แต่ `npm ci --ignore-scripts` บน server ติดตั้ง dependency ของ Linux แล้ว `npm rebuild` เฉพาะ `REBUILD_PKGS`
  (Prisma engines, esbuild, Chrome ของ Puppeteer) และ `prisma generate` สร้าง Prisma client ใหม่ (`generated/` อยู่ใน `.gitignore`) จึงรันบน Linux ได้
- Build ใช้ database production ผ่าน SSH tunnel เพราะหน้าเว็บใช้ `cacheComponents` / ข้อมูลที่ cache ไว้ตอน build
- เปลี่ยนโดเมน: แก้ `DOMAIN=` ใน `server.conf` แล้ว deploy — สคริปต์แก้ `server_name` ของ nginx ให้เอง (ถ้ายังไม่มี SSL) จากนั้นออก SSL ด้วย certbot
- `deploy.sh`, `install-pm2.sh` และ `ecosystem.config.js` ที่ root ของโปรเจกต์เป็นวิธี deploy อีกแบบ (git clone + PM2 ·
  Next ฟัง `127.0.0.1` → ต้องมี nginx หน้าแอป · backup ด้วย `.pgpass` ชั่วคราว (ลบเสมอแม้ถูก Ctrl+C) และเข้ารหัสถ้าตั้ง
  `BACKUP_AGE_RECIPIENT` ใน `deploy.conf` · ต้องมี `SECRET_BOX_KEY` ใน `shared/.env.prod`)
  PM2 รัน **1 instance** (cluster mode): cache ของ Next (`revalidateTag`) อยู่ในหน่วยความจำของแต่ละ process —
  หลาย instance จะทำให้หน้าเว็บบาง request แสดงข้อมูลเก่าหลังแอดมินแก้ข้อมูล (ยังไม่มี cacheHandler ที่แชร์กัน)
  สคริปต์ใน `scripts/` ไม่ได้ใช้ไฟล์เหล่านั้น และตอน deploy ครั้งแรกจะหยุด PM2 process เก่าชื่อ `absolute` ให้ถ้ามีอยู่
