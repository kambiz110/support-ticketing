export const REQUEST_STATUS = {
  1: { label: 'ثبت‌شده', tone: 'info' },
  2: { label: 'در حال بررسی', tone: 'info' },
  3: { label: 'نیازمند اطلاعات', tone: 'warning' },
  4: { label: 'تأییدشده', tone: 'info' },
  5: { label: 'ارجاع‌شده', tone: 'info' },
  6: { label: 'در حال انجام', tone: 'primary' },
  7: { label: 'متوقف', tone: 'warning' },
  8: { label: 'رفع‌شده', tone: 'success' },
  9: { label: 'رد‌شده', tone: 'danger' },
  10: { label: 'بسته‌شده', tone: 'muted' },
  11: { label: 'بازگشایی‌شده', tone: 'warning' },
}

export const TASK_STATUS = {
  1: { label: 'پیش‌نویس', tone: 'muted' },
  2: { label: 'تخصیص‌یافته', tone: 'info' },
  3: { label: 'پذیرفته‌شده', tone: 'info' },
  4: { label: 'در حال انجام', tone: 'primary' },
  5: { label: 'مسدود', tone: 'danger' },
  6: { label: 'عودت به رده بالاتر', tone: 'warning' },
  7: { label: 'تکمیل‌شده', tone: 'success' },
  8: { label: 'تأیید نهایی', tone: 'success' },
  9: { label: 'لغو‌شده', tone: 'muted' },
}

export const PRIORITY = {
  1: { label: 'کم', tone: 'muted' },
  2: { label: 'عادی', tone: 'info' },
  3: { label: 'زیاد', tone: 'warning' },
  4: { label: 'بحرانی', tone: 'danger' },
}

export const WORKLOG_STATUS = {
  1: { label: 'در انتظار تأیید', tone: 'warning' },
  2: { label: 'تأییدشده', tone: 'success' },
  3: { label: 'رد‌شده', tone: 'danger' },
}

export const HISTORY_ACTION = {
  1: 'ایجاد',
  2: 'ثبت',
  3: 'بررسی',
  4: 'درخواست اطلاعات',
  5: 'تأیید',
  6: 'رد',
  7: 'ارجاع',
  8: 'ارجاع مجدد',
  9: 'پذیرش',
  10: 'شروع کار',
  11: 'توقف',
  12: 'رفع مشکل',
  13: 'بسته‌شدن',
  14: 'بازگشایی',
  15: 'توضیح',
  16: 'تغییر وضعیت',
  17: 'ثبت عملکرد',
  18: 'تأیید عملکرد',
  19: 'رد عملکرد',
  20: 'ثبت تاریخ حضور',
}

export const TASK_HISTORY_ACTION = {
  1: { label: 'تغییر وضعیت', tone: 'info' },
  2: { label: 'عودت به رده بالاتر', tone: 'warning' },
  3: { label: 'بازگشت به جریان کار', tone: 'success' },
  4: { label: 'افزودن مسئول', tone: 'info' },
  5: { label: 'حذف مسئول', tone: 'muted' },
  6: { label: 'ارجاع مجدد', tone: 'info' },
}

export const RESPONSIBILITY_TYPE = {
  1: { label: 'مسئول اصلی', tone: 'primary' },
  2: { label: 'همکار', tone: 'info' },
  3: { label: 'بازبین', tone: 'muted' },
}

export const ROLE_LABELS = {
  SystemAdministrator: 'مدیر سامانه',
  ITManager: 'رئیس اداره فناوری اطلاعات',
  ITSupervisor: 'سرپرست گروه',
  ITExpert: 'کارشناس فناوری اطلاعات',
  Requester: 'درخواست‌دهنده',
  Auditor: 'بازرس',
}

export const ROLE_DESCRIPTIONS = {
  SystemAdministrator: 'دسترسی کامل به تنظیمات سامانه، کاربران، نقش‌ها و داده‌های پایه',
  ITManager: 'مدیریت درخواست‌ها، تیم‌ها، جایگاه‌ها، تخصص‌ها و گزارش‌های مدیریتی',
  ITSupervisor: 'سرپرستی وظایف، تخصیص کار و تأیید گزارش کارکرد',
  ITExpert: 'انجام وظایف تخصصی و ثبت گزارش کارکرد',
  Requester: 'ثبت و پیگیری درخواست‌های خدمت',
  Auditor: 'مشاهده و بازرسی درخواست‌ها، وظایف و گزارش‌ها',
}

export function label(map, value) {
  return map[value]?.label ?? String(value ?? '—')
}

export function tone(map, value) {
  return map[value]?.tone ?? 'muted'
}

export const AppRoles = {
  SystemAdministrator: 'SystemAdministrator',
  ITManager: 'ITManager',
  ITSupervisor: 'ITSupervisor',
  ITExpert: 'ITExpert',
  Requester: 'Requester',
  Auditor: 'Auditor',
  All: [
    'SystemAdministrator',
    'ITManager',
    'ITSupervisor',
    'ITExpert',
    'Requester',
    'Auditor',
  ],
}
