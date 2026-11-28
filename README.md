# Smart Mailbox Dashboard v5

แดชบอร์ด Next.js สำหรับตู้จดหมาย IoT (ESP32 + ESP32-CAM) — Firestore + Cloudinary + Vercel

## Environment Variables (Vercel → Settings → Environment Variables)

| ชื่อ | จำเป็น | คำอธิบาย |
|---|---|---|
| `DASHBOARD_PASSWORD` | ✅ | รหัสผ่านเข้าหน้าเว็บ (ถ้าไม่ตั้ง จะเข้าเว็บไม่ได้) |
| `SESSION_SECRET` | แนะนำ | สตริงสุ่มยาว ๆ สำหรับเซ็นคุกกี้ล็อกอิน (เปลี่ยนค่า = ทุกคนถูกล็อกเอาต์) |
| `FIREBASE_SERVICE_ACCOUNT` | ✅ | JSON ของ service account ทั้งก้อน |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | ✅ | เก็บภาพ |
| `DEVICE_TOKEN` | แนะนำ | token ของ ESP32 (ตรงกับ `AUTH_TOKEN` ในเฟิร์มแวร์ โดยไม่ต้องมีคำว่า `Bearer `) — ถ้าไม่ตั้ง จะใช้ค่าเดิม `mailbox_secret_token_v1` |
| `LINE_TOKEN` / `LINE_USER_ID` | ไม่บังคับ | แจ้งเตือน LINE |
| `TELEGRAM_TOKEN` / `TELEGRAM_CHAT_ID` | ไม่บังคับ | แจ้งเตือน Telegram |

## API

| Endpoint | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|
| `POST /api/receiveEvent` | Bearer token ของ ESP32 | รับ GPS / แบต / ภาพ / แจ้งเตือน |
| `GET /api/events` | ล็อกอิน | ข้อมูลหน้าภาพรวม |
| `GET /api/mail?before=&limit=` | ล็อกอิน | ประวัติซองแบบแบ่งหน้า |
| `GET /api/stats?days=7\|14\|30` | ล็อกอิน | สถิติรายวัน, รายชั่วโมง, แบต (แคช 5 นาที) |
| `GET /api/settings` | ล็อกอิน | เช็คว่าตั้ง env ครบไหม (คืนแค่ true/false) |
| `POST` / `DELETE /api/login` | — | เข้า / ออกจากระบบ |

## Firestore collections

`mailbox_status/current`, `mail_events`, `gps_logs`, `alerts`, `battery_logs` (ใหม่ — เก็บทุก 30 นาที)

## พัฒนาในเครื่อง

```bash
npm install
# สร้าง .env.local แล้วใส่ตัวแปรด้านบน
npm run dev
```
