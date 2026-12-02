# تشغيل VoiceBox على جهازك — خطوة بخطوة

المتطلبات الوحيدة: **Node.js 20+** و **PostgreSQL 14+** (لو مش متسطبين: nodejs.org و postgresql.org/download).

## 1) نزّلي المشروع

```bash
git clone https://github.com/shahinazmohamed28/voicebox.git
cd voicebox
```

## 2) جهّزي قاعدة البيانات

افتحي ترمينال واعملي قاعدة بيانات جديدة:

```bash
createdb voicebox
```

(لو createdb مش شغالة على ويندوز، افتحي pgAdmin واعملي New Database باسم `voicebox`.)

## 3) شغّلي الـ Backend

```bash
cd server
cp .env.example .env
```

افتحي ملف `.env` وعدّلي سطر الـ DATABASE_URL بحسب إعدادات البوستجرس عندك
(الافتراضي `postgres://voicebox:voicebox@localhost:5432/voicebox` — غيّري اليوزر والباسورد لو مختلفين).

```bash
npm install
npm run migrate
npm run seed
npm run dev
```

لازم تشوفي: `VoiceBox API listening on :4000`
وسطر الـ seed بيطبع كود الشكوى التجريبي: **VB-DEMO1234**

## 4) شغّلي الـ Frontend (ترمينال تاني)

```bash
cd client
npm install
npm run dev
```

افتحي المتصفح على: **http://localhost:5173**

## 5) جرّبي الحسابات الجاهزة

| الدور | الإيميل | الباسورد |
|---|---|---|
| طالب | `student@voicebox.dev` | `Student123!` |
| دكتور | `lecturer@voicebox.dev` | `Lecturer123!` |
| عميدة | `dean@voicebox.dev` | `Dean1234!` |
| أدمن | `admin@voicebox.dev` | `Admin123!` |

- سجّلي كطالب وقدّمي فيدباك، وبعدين ادخلي بحساب الدكتور وشوفيه في الداشبورد.
- قدّمي شكوى، خدي كود التتبع، وجرّبيه في صفحة **Track a complaint** (أو جرّبي الكود الجاهز `VB-DEMO1234`).
- ادخلي بحساب العميدة وردّي على الشكوى — الإشعار يوصل الطالب لحظياً (WebSocket).

## 6) شغّلي الاختبارات

```bash
cd server && npm test     # 26 اختبار API
cd client && npm test     # 5 اختبارات واجهة
```

## مشاكل شائعة

- **`DATABASE_URL` error:** تأكدي إن البوستجرس شغال وإن بيانات الاتصال في `.env` صح.
- **port already in use:** غيّري `PORT` في `.env` أو اقفلي البرنامج اللي شغال على 4000/5173.
- **صفحة بيضا:** تأكدي إن الـ backend شغال الأول (الواجهة بتتكلم معاه على `/api`).
