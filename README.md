# سامانه مدیریت درخواست‌ها، وظایف و عملکرد اداره فناوری اطلاعات

سامانه‌ای برای ثبت و گردش درخواست‌های خدمت واحدهای سازمانی، ارجاع به گروه‌های تخصصی، تعریف وظیفه با تخصیص چندمسئولی، ثبت نفرساعت و گزارش‌های مدیریتی.

## فناوری‌ها

| لایه | فناوری |
| --- | --- |
| Backend | ASP.NET Core 9 Web API، C#، Clean Architecture |
| ORM / DB | EF Core 9 (`Microsoft.EntityFrameworkCore.SqlServer`) — SQL Server 2016+، آزمون‌شده برای SQL Server 2022 (نسخه 16) |
| هویت | ASP.NET Core Identity + JWT |
| Frontend | React 19، Vite، Redux Toolkit (RTK Query)، React Router |
| رابط کاربری | Material Design 3، فونت IRANSans (self-host)، فارسی و راست‌چین، واکنش‌گرا |

## ساختار

```
Backend/SolutionPro/
  Domain/          موجودیت‌ها، enumها، قواعد و انتقال وضعیت
  Application/     DTOها، قراردادها، سرویس‌های Use Case
  Persistence/     DbContext، Configurations، Migration، Identity، Seed
  Infrastructure/  JWT، دایرکتوری کاربران، کاربر جاری
  EndPointApi/     کنترلرها، ProblemDetails، Swagger، Program
Fontend/admin-panel/   پنل مدیریت React (+ public/fonts/IRANSansWeb-*.woff2)
docs/                  تصمیمات معماری
```

## پیش‌نیاز

- .NET SDK 9
- SQL Server 2016 یا جدیدتر — برای نسخه ۱۶ (SQL Server 2022) کوئری‌ها و Migrationها آزمون شده‌اند
- Node.js 20+ برای پنل مدیریت

## اجرای بک‌اند

```bash
cd Backend/SolutionPro
dotnet build
cd EndPointApi
# فایل‌های تنظیمات محلی در مخزن نادیده گرفته می‌شوند؛ از نمونه‌ها بسازید:
cp appsettings.example.json appsettings.json
cp appsettings.Development.example.json appsettings.Development.json
# سپس ConnectionStrings:Default و Jwt:Key و Seed:AdminPassword را مقدار دهید
ASPNETCORE_ENVIRONMENT=Development dotnet run --urls https://localhost:44399
```

- دیتابیس فقط SQL Server است. رشته اتصال پیش‌فرض از نوع Windows Authentication است:

  ```
  Server=localhost;Database=ItManagement;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True
  ```

  اگر از SQL Authentication استفاده می‌کنید: `Server=<server>;Database=ItManagement;User Id=<user>;Password=<password>;MultipleActiveResultSets=true;TrustServerCertificate=True`
  (برای گواهی self-signed روی سرور داخلی `TrustServerCertificate=True` لازم است.)
- شِما فقط با Migration ساخته/به‌روز می‌شود: در شروع اجرا `Database.MigrateAsync()` اعمال می‌گردد. هیچ مسیر `EnsureCreated` یا Provider دیگری وجود ندارد.
- داده اولیه (نقش‌ها، حساب مدیر، واحدها، گروه‌ها، دسته‌های خدمت و کاربران نمونه) به‌صورت idempotent درج می‌شود.
- Swagger: `https://localhost:44399/swagger`

### حساب‌های نمونه

رمز همه حساب‌ها از `Seed:AdminPassword` خوانده می‌شود؛ مقدار نمایشی `ChangeMe@12345` فقط در `appsettings.Development.json` قرار دارد (این فایل در Git نادیده گرفته می‌شود).

| نام کاربری | نقش |
| --- | --- |
| `admin` | مدیر سامانه |
| `it.manager` | رئیس اداره فناوری اطلاعات |
| `it.supervisor` | سرپرست گروه |
| `expert.hardware` / `expert.network` / `expert.dev` | کارشناس |
| `requester.hr` | درخواست‌دهنده |
| `manager.finance` | درخواست‌دهنده |
| `auditor` | بازرس |

> در محیط تولید `Seed:AdminPassword` را از Secret/متغیر محیطی تعیین کنید و مقدار نمایشی را حذف نمایید.

> نقش `DepartmentManager` از مدل نقش‌ها حذف شده است. برای دیتابیس موجود (که اجرای خودکار Seed غیرفعال است)، اسکریپت `docs/sql/retire-department-manager-role.sql` را یک‌بار اجرا کنید تا اعضای آن به `Requester` منتقل و ردیف نقش حذف شود.

## اجرای فرانت‌اند

```bash
cd Fontend/admin-panel
npm ci
npm run dev -- --host 0.0.0.0 --port 3000
```

آدرس API از طریق پروکسی Vite (`/api` → `https://localhost:44399`) فراخوانی می‌شود؛ بنابراین نیازی به CORS در توسعه نیست. اگر بک‌اند روی پورت دیگری اجرا می‌شود، مقدار `VITE_API_TARGET` را در `.env.local` تنظیم کنید.

### رابط کاربری

- سیستم طراحی بر پایه Material Design 3: توکن‌های نقش‌محور رنگ، elevation، state layer، دکمه‌های filled/tonal/outlined/text، chip، کارت، جدول و navigation drawer. همه توکن‌ها در `src/styles/main.css` تعریف شده‌اند.
- ملاحظات شناختی: سلسله‌مراتب بصری روشن، برچسب‌های همیشه دیده‌شدنی (بدون floating label)، نمایش وضعیت با متن + رنگ (نه فقط رنگ)، `focus-visible` مشخص، حداقل ناحیه لمسی ۴۴px، احترام به `prefers-reduced-motion` و اعداد هم‌عرض (tabular) در جدول‌ها.
- فونت IRANSans به‌صورت self-host در `public/fonts/` قرار دارد و با `src/styles/fonts.css` بارگذاری می‌شود؛ نیازی به CDN یا اینترنت نیست.
- صفحه «کاتالوگ خدمات» (`/service-catalog`) برای نقش‌های `SystemAdministrator` و `ITManager`: نمایش آماری، جدول دسته‌بندی‌ها و انواع خدمت، ایجاد/ویرایش، غیرفعال‌سازی و فعال‌سازی مجدد، فیلتر «نمایش موارد غیرفعال» و انتخاب تیم پیش‌فرض برای هر نوع خدمت. فرم ثبت درخواست فقط دسته‌بندی/نوع فعال را نمایش می‌دهد.
- صفحه «کاربران» (`/users`): بازنشانی رمز عبور از فیلد ویرایش حذف شده و با آیکن کلید در ستون عملیات و یک Modal مستقل (فقط برای `SystemAdministrator`) انجام می‌شود؛ فرم ویرایش دیگر رمز عبور را تغییر نمی‌دهد.
- صفحه جزئیات درخواست (`/requests/:id`): چرخه کامل ارجاع و عملکرد را پوشش می‌دهد. سرگروه می‌تواند درخواست ارجاع‌شده به گروه خود را فقط به اعضای همان گروه ارجاع دهد؛ مدیر/مدیر سامانه به هر گروه یا کارشناس ارجاع می‌دهد. آمار نفرساعت (تخمینی/تأییدشده/در انتظار)، جدول گزارش‌های عملکرد، ثبت عملکرد با نفرساعت و مهلت، و تأیید/رد گزارش توسط نقش‌های مجاز در همان صفحه انجام می‌شود. دکمه‌های اقدام از فلگ‌ها و `allowedTargetStatuses` سرور خوانده می‌شوند، نه از نقش کاربر در مرورگر.
- محدوده نمایش `/requests` و `/tasks` بر اساس نقش و مسئولیت در سرور اعمال می‌شود (ADR ۲۲): مدیر/مدیر سامانه همه، سرپرست گروه خود و اعضای فعال گروه، کارشناس فقط کارهای مستقیم/ثبت‌شده خودش (نه کارهای گروه)، و سایر نقش‌ها فقط داده‌های شخصی خود را می‌بینند. جزئیات خارج از محدوده با `403` رد می‌شود و صفحه‌ها پیام محدوده را نشان می‌دهند.
- بخش «اقدام‌های جاری» (ADR ۲۳) فقط برای نقش‌های فناوری اطلاعات (`SystemAdministrator`، `ITManager`، `ITSupervisor`، `ITExpert`) در منوی کنار و به‌صورت کارت در داشبورد نمایش داده می‌شود. این بخش درخواست‌های باز (به‌جز رفع‌شده/رد‌شده/بسته‌شده) و وظایف باز (به‌جز تکمیل‌شده/تأیید نهایی/لغو‌شده) را در محدوده کاربر نشان می‌دهد: مدیر/مدیر سامانه همه، سرپرست گروه خود و اعضای فعال گروه، و کارشناس فقط موارد ارجاع/تخصیص‌یافته مستقیم به خودش. در صفحه `/current-actions` با کلیک روی شناسه یا دکمه «انجام دادن» به صفحه جزئیات همان درخواست یا وظیفه هدایت می‌شوید. API: `GET /api/v1/current-actions?take=...` (پاسخ شامل شمارش کل، درخواست‌ها، وظایف و عقب‌افتاده‌ها به‌همراه فهرست موارد است؛ `take` فقط تعداد آیتم‌ها را محدود می‌کند).

## تولید (SQL Server)

1. `ConnectionStrings:Default` را روی سرور SQL Server تنظیم کنید.
2. کلید `Jwt:Key` (حداقل ۳۲ کاراکتر) و `Seed:AdminPassword` را از محیط/Secret تأمین کنید.
3. `Cors:AllowedOrigins` را به دامنه پنل مدیریت محدود کنید.
4. Migrationها در `Persistence/Context/Migrations` قرار دارند و در اجرا اعمال می‌شوند.

ساخت Migration جدید:

```bash
cd Backend/SolutionPro
dotnet ef migrations add <Name> --project Persistence --output-dir Context/Migrations
```

> Migrationها فقط برای SQL Server تولید می‌شوند. اگر مدل تغییر کرد، Migration جدید بسازید؛ شِما دستی تغییر داده نشود.

## بررسی‌های انجام‌شده

- `dotnet build SolutionPro.sln` — موفق (بدون خطا/هشدار ساخت)
- `npm run lint` و `npm run build` فرانت‌اند — موفق
- اجرای واقعی API و پنل مدیریت روی SQL Server محلی: ورود با حساب `admin`، باز شدن صفحه «گزارش‌های مدیریتی»، و بررسی فیلترهای تاریخ شمسی، وضعیت، کاربر و خطای بازه تاریخ (پاسخ `400`) — موفق. کنترل دسترسی نقش‌ها نیز با فراخوانی واقعی endpointها بررسی شد: مدیر سامانه و مدیر به همه داده‌ها، سرپرست گروه به خود و گروه خودش، و کارشناس به عملکرد خودش دسترسی دارد؛ بازرس و درخواست‌دهنده به گزارش‌های مدیریتی دسترسی ندارند (ADRs ۲۱).
- صفحه «کاتالوگ خدمات»: ایجاد و ویرایش دسته‌بندی/نوع خدمت، غیرفعال‌سازی و فعال‌سازی مجدد، نمایش موارد غیرفعال، و رد درخواست جدید با نوع خدمت غیرفعال — در محیط توسعه بررسی شد. `DELETE` بدون احراز هویت پاسخ `401` می‌دهد و غیرفعال‌سازی دسته‌بندی دارای نوع فعال با پیام فارسی رد می‌شود.

## فونت و مجوز

فونت IRANSans متعلق به [FontIran](https://fontiran.com) است. فایل‌های `public/fonts` صرفاً برای اجرای پروژه در این مخزن قرار گرفته‌اند؛ پیش از انتشار عمومی یا استفاده سازمانی، مجوز مناسب را تهیه کنید. اگر فایل Medium/Bold رسمی در اختیار دارید، همان‌ها را جایگزین کنید تا وزن‌ها به‌جای synthesis واقعی باشند.

## مستندات

- [تصمیمات معماری و فرضیات](docs/DECISIONS.md)
- راهنمای اجرایی پروژه: `IT_Management_AI_Agent_Guide.txt` (خارج از مخزن) و `AGENTS.md`
