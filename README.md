# 🚀 مندوبك - Mandoubak Delivery Platform

منصة دليفري متكاملة تشبه أوبر. تدعم 3 أنواع من المستخدمين: **عميل** + **مندوب** + **أدمن**.

---

## 🛠 التقنيات المستخدمة

| الطبقة | التقنية |
|--------|---------|
| Frontend | React + Vite + TypeScript + Tailwind CSS |
| Backend | Hono.js → Cloudflare Workers |
| Auth | Clerk (Google / Phone / OTP) |
| Database | Supabase PostgreSQL + Prisma ORM |
| Cache/Lock | Cloudflare KV |
| Storage | Cloudflare R2 (صور البطاقات) |
| Realtime | Supabase Realtime |

---

## 📁 هيكل المشروع

```
mandoubak/
├── frontend/          # React + Vite (يُرفع على Vercel)
│   ├── src/
│   │   ├── pages/     # Admin / Courier / Customer pages
│   │   ├── components/
│   │   └── lib/
│   └── .env.example
├── backend/           # Hono.js API (يُرفع على Cloudflare Workers)
│   ├── src/
│   │   ├── routes/
│   │   ├── lib/
│   │   └── middleware/
│   └── wrangler.toml
├── prisma/            # Database schema
├── sql/               # Supabase RLS Policies
└── vercel.json        # Vercel config للـ Frontend
```

---

## ⚙️ الإعداد المحلي

### 1. Clone المشروع
```bash
git clone https://github.com/your-username/mandoubak.git
cd mandoubak
```

### 2. تثبيت الـ Dependencies
```bash
npm install
```

### 3. إعداد المتغيرات البيئية
```bash
cp frontend/.env.example frontend/.env.local
# عدّل القيم في frontend/.env.local
```

### 4. تشغيل الـ Frontend
```bash
cd frontend && npm run dev
```

---

## 🚀 النشر على Vercel

### الخطوات:

**1. ارفع الكود على GitHub**
```bash
git add .
git commit -m "your message"
git push origin main
```

**2. اربط المشروع بـ [Vercel](https://vercel.com)**
- اختار الـ Repository من GitHub
- **⚠️ مهم جداً**: في خطوة "Configure Project" غيّر **Root Directory** من `.` إلى **`frontend`**
- Framework Preset: سيتم اكتشافه تلقائياً كـ Vite

**3. أضف Environment Variables في Vercel Dashboard**

اذهب إلى: Project Settings → Environment Variables وأضف:

| Variable | القيمة | مصدرها |
|----------|--------|---------|
| `VITE_CLERK_PUBLISHABLE_KEY` | `pk_live_...` | [Clerk Dashboard](https://dashboard.clerk.com) |
| `VITE_SUPABASE_URL` | `https://xxx.supabase.co` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | `eyJ...` | Supabase → Project Settings → API |
| `VITE_API_URL` | `https://your-worker.workers.dev` | بعد نشر الـ backend |

**4. اضغط Deploy** ✅

> **ليه Root Directory = `frontend`؟**
> المشروع monorepo فيه frontend + backend. Vercel بيرفع الـ frontend فقط.
> لو اتركت الـ Root Directory على `.` هيحاول يثبّت الـ backend كمان وهيفشل.

---

## ⚙️ النشر على Cloudflare Workers (البيكاند)

```bash
cd backend
wrangler login
wrangler deploy
```

أضف الـ Secrets:
```bash
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put CLERK_SECRET_KEY
wrangler secret put JWT_SECRET
```

---

## 🗄️ إعداد قاعدة البيانات (Supabase)

```bash
# تطبيق الـ Schema
npx prisma migrate deploy

# تطبيق RLS Policies
# افتح Supabase SQL Editor وشغّل:
# sql/rls-policies.sql
```

---

## 📡 API Endpoints

| Method | Endpoint | الوصف |
|--------|----------|-------|
| `GET` | `/api/pricing/calculate` | حساب سعر التوصيل |
| `POST` | `/api/orders` | إنشاء أوردر جديد |
| `GET` | `/api/orders/pending` | الأوردرات المنتظرة (للمناديب) |
| `POST` | `/api/orders/:id/accept` | قبول أوردر |
| `POST` | `/api/couriers/register` | تسجيل مندوب جديد |
| `POST` | `/api/upload-id` | رفع صور البطاقة |

---

## 🔐 ملاحظة مهمة

**لا ترفع ملف `.env` على GitHub أبداً** — الـ `.gitignore` بيمنع ذلك تلقائياً.
"# ll" 
