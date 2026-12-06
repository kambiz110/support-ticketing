# سامانه مدیریت درخواست‌ها، وظایف و عملکرد اداره فناوری اطلاعات

سامانه‌ای برای ثبت و گردش درخواست‌های خدمت واحدهای سازمانی، ارجاع به گروه‌های تخصصی، تعریف وظیفه با تخصیص چندمسئولی، ثبت نفرساعت و گزارش‌های مدیریتی.

## فناوری‌ها

| لایه | فناوری |
| --- | --- |
| Backend | ASP.NET Core 9 Web API، C#، Clean Architecture |
| ORM / DB | EF Core 9 — SQL Server (تولید)، SQLite (توسعه) |
| هویت | ASP.NET Core Identity + JWT |
| Frontend | React 19، Vite، Redux Toolkit (RTK Query)، React Router |
| رابط کاربری | فارسی، راست‌چین، واکنش‌گرا |

## ساختار

```
Backend/SolutionPro/
  Domain/          موجودیت‌ها، enumها، قواعد و انتقال وضعیت
  Application/     DTOها، قراردادها، سرویس‌های Use Case
  Persistence/     DbContext، Configurations، Migration، Identity، Seed
  Infrastructure/  JWT، دایرکتوری کاربران، کاربر جاری
  EndPointApi/     کنترلرها، ProblemDetails، Swagger، Program
Fontend/admin-panel/   پنل مدیریت React
docs/                  تصمیمات معماری
```

## اجرای بک‌اند (توسعه)

```bash
cd Backend/SolutionPro
dotnet build
cd EndPointApi
# فایل‌های تنظیمات محلی در مخزن نادیده گرفته می‌شوند؛ از نمونه‌ها بسازید:
cp appsettings.example.json appsettings.json
cp appsettings.Development.example.json appsettings.Development.json
# سپس Jwt:Key و Seed:AdminPassword را در فایل Development مقدار دهید
ASPNETCORE_ENVIRONMENT=Development dotnet run --urls http://127.0.0.1:5080
```

- در محیط Development دیتابیس SQLite (`solutionpro.dev.db`) از روی مدل ساخته و داده اولیه درج می‌شود.
- Swagger: `http://127.0.0.1:5080/swagger`
- حساب‌های نمونه و رمز آن‌ها از `Seed:AdminPassword` در `appsettings.Development.json` خوانده می‌شود (فایل واقعی چون حاوی تنظیمات محلی است در Git نادیده گرفته می‌شود):

| نام کاربری | نقش |
| --- | --- |
| `admin` | مدیر سامانه |
| `it.manager` | رئیس اداره فناوری اطلاعات |
| `it.supervisor` | سرپرست گروه |
| `expert.hardware` / `expert.network` / `expert.dev` | کارشناس |
| `requester.hr` | درخواست‌دهنده |
| `manager.finance` | مدیر واحد |
| `auditor` | بازرس |

> رمز نمایشی `ChangeMe@12345` فقط برای توسعه است. در محیط تولید `Seed:AdminPassword` را از Secret تعیین کنید و مقدار نمایشی را حذف نمایید.

## اجرای فرانت‌اند

```bash
cd Fontend/admin-panel
npm ci
npm run dev -- --host 0.0.0.0 --port 3000
```

آدرس API از طریق پروکسی Vite (`/api` → `http://127.0.0.1:5080`) فراخوانی می‌شود؛ بنابراین نیازی به CORS در توسعه نیست.

## تولید (SQL Server)

1. `ConnectionStrings:Default` و `Database:Provider=SqlServer` را تنظیم کنید.
2. کلید `Jwt:Key` (حداقل ۳۲ کاراکتر) و `Seed:AdminPassword` را از محیط/Secret تأمین کنید.
3. Migrationها در `Persistence/Context/Migrations` قرار دارند و در اجرا با `Database.Migrate()` اعمال می‌شوند.

ساخت Migration جدید:

```bash
cd Backend/SolutionPro
dotnet ef migrations add <Name> --project Persistence --output-dir Context/Migrations
```

## بررسی‌های انجام‌شده

- `dotnet build EndPointApi` — موفق
- اجرای API روی SQLite و آزمون واقعی مسیرهای: ورود، درخواست‌ها (ایجاد/فهرست/ارجاع/تغییر وضعیت/توضیح)، وظایف، گزارش کارکرد و تأیید، داشبورد و گزارش‌ها
- کنترل دسترسی: درخواست‌دهنده بدون مجوز ارجاع (۴۰۳)، رد درخواست بدون دلیل (۴۰۰)، محدوده رؤیت هر نقش
- `npm run lint` و `npm run build` فرانت‌اند — موفق

## مستندات

- [تصمیمات معماری و فرضیات](docs/DECISIONS.md)
- راهنمای اجرایی پروژه: `IT_Management_AI_Agent_Guide.txt` (خارج از مخزن) و `AGENTS.md`
