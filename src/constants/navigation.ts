export interface NavMenuItem {
  id: string;
  label: string;
  path: string;
  iconName:
    | 'Home'
    | 'CalendarClock'
    | 'Users'
    | 'Wallet'
    | 'ClipboardList'
    | 'CheckSquare'
    | 'UserCircle'
    | 'BookOpen'
    | 'CreditCard'
    | 'UserCheck'
    | 'BarChart3'
    | 'FileClock'
    | 'Settings'
    | 'ShieldAlert'
    | 'Tag'
    | 'HelpCircle';
  ready: boolean;
  mobilePrimary?: boolean;
}

export const PARENT_NAV_ITEMS: NavMenuItem[] = [
  { id: 'parent-home', label: 'หน้าหลัก', path: '/parent', iconName: 'Home', ready: true, mobilePrimary: true },
  { id: 'parent-classes', label: 'ตารางคลาสเปิดรับ', path: '/parent/classes', iconName: 'CalendarClock', ready: true, mobilePrimary: true },
  { id: 'parent-children', label: 'เด็กในความดูแล', path: '/parent/children', iconName: 'Users', ready: true, mobilePrimary: true },
  { id: 'parent-credits', label: 'ตะกร้าเครดิต', path: '/parent/credits', iconName: 'Wallet', ready: true, mobilePrimary: true },
  { id: 'parent-transactions', label: 'ประวัติเครดิต', path: '/parent/transactions', iconName: 'FileClock', ready: true },
  { id: 'parent-bookings', label: 'การจองของฉัน', path: '/parent/bookings', iconName: 'ClipboardList', ready: true, mobilePrimary: true },
  { id: 'parent-attendance', label: 'ประวัติเข้าเรียน', path: '/parent/attendance', iconName: 'CheckSquare', ready: true },
  { id: 'parent-help', label: 'คู่มือ & ถามตอบ', path: '/parent/help', iconName: 'HelpCircle', ready: true },
  { id: 'parent-profile', label: 'บัญชีผู้ปกครอง', path: '/parent/profile', iconName: 'UserCircle', ready: true, mobilePrimary: true },
];

export const ADMIN_NAV_ITEMS: NavMenuItem[] = [
  { id: 'admin-home', label: 'ภาพรวมแอดมิน', path: '/admin', iconName: 'Home', ready: true, mobilePrimary: true },
  { id: 'admin-classes', label: 'ตารางคลาสเรียน', path: '/admin/classes', iconName: 'CalendarClock', ready: true, mobilePrimary: true },
  { id: 'admin-class-types', label: 'ประเภทคลาสเรียน', path: '/admin/class-types', iconName: 'Tag', ready: true },
  { id: 'admin-parents', label: 'ผู้ปกครอง & สิทธิ์', path: '/admin/parents', iconName: 'UserCheck', ready: true, mobilePrimary: true },
  { id: 'admin-children', label: 'รายชื่อเด็กทั้งหมด', path: '/admin/children', iconName: 'Users', ready: true, mobilePrimary: true },
  { id: 'admin-courses', label: 'คอร์ส & แพ็กเกจ', path: '/admin/courses', iconName: 'BookOpen', ready: true },
  { id: 'admin-payments', label: 'รับชำระ & เติมเครดิต', path: '/admin/payments', iconName: 'CreditCard', ready: true, mobilePrimary: true },
  { id: 'admin-credits', label: 'ตะกร้าเครดิต', path: '/admin/credits', iconName: 'Wallet', ready: true },
  { id: 'admin-attendance', label: 'เช็คชื่อหน้าคลาส', path: '/admin/attendance', iconName: 'CheckSquare', ready: true },
  { id: 'admin-bookings', label: 'รายการจองทั้งหมด', path: '/admin/bookings', iconName: 'ClipboardList', ready: true },
  { id: 'admin-absence', label: 'พิจารณาขาดเรียน', path: '/admin/absence', iconName: 'ShieldAlert', ready: true },
  { id: 'admin-reports', label: 'รายงาน & สมดุล', path: '/admin/reports', iconName: 'BarChart3', ready: true },
  { id: 'admin-audit', label: 'บันทึกตรวจสอบ', path: '/admin/audit', iconName: 'FileClock', ready: true },
  { id: 'admin-help', label: 'คู่มือ & ถามตอบ', path: '/admin/help', iconName: 'HelpCircle', ready: true },
  { id: 'admin-settings', label: 'ตั้งค่าระบบยิม', path: '/admin/settings', iconName: 'Settings', ready: true },
];
