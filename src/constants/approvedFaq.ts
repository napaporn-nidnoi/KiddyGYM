export interface ClientApprovedFaqItem {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  audience: 'parent' | 'admin' | 'both';
  recommendedRoutes: string[];
  version: string;
  approvedAt: string;
  approvalStatus?: string;
}

export const INTERNAL_ROUTE_LABELS: Record<string, string> = {
  '/parent': 'หน้าหลักผู้ปกครอง',
  '/parent/classes': 'ตารางคลาสเปิดรับ',
  '/parent/children': 'เด็กในความดูแล',
  '/parent/credits': 'ตะกร้าเครดิต',
  '/parent/transactions': 'ประวัติเครดิต',
  '/parent/bookings': 'การจองของฉัน',
  '/parent/attendance': 'ประวัติเข้าเรียน',
  '/parent/profile': 'บัญชีผู้ปกครอง',
  '/parent/help': 'คู่มือและถามตอบ',
  '/admin': 'ภาพรวมแอดมิน',
  '/admin/classes': 'ตารางคลาสเรียน',
  '/admin/class-types': 'ประเภทคลาสเรียน',
  '/admin/parents': 'ผู้ปกครอง & สิทธิ์',
  '/admin/children': 'รายชื่อเด็กทั้งหมด',
  '/admin/courses': 'คอร์ส & แพ็กเกจ',
  '/admin/payments': 'รับชำระ & เติมเครดิต',
  '/admin/credits': 'ตะกร้าเครดิต',
  '/admin/attendance': 'เช็คชื่อหน้าคลาส',
  '/admin/bookings': 'รายการจองทั้งหมด',
  '/admin/absence': 'พิจารณาขาดเรียน',
  '/admin/reports': 'รายงาน & สมดุล',
  '/admin/audit': 'บันทึกตรวจสอบ',
  '/admin/settings': 'ตั้งค่าระบบยิม',
  '/admin/help': 'คู่มือและถามตอบแอดมิน',
};

export const PARENT_QUICK_QUESTIONS = [
  'จองหลายคนอย่างไร',
  'ดูเครดิตที่ไหน',
  'ขาดเรียนคืนเครดิตไหม',
  'ยกเลิกคลาสอย่างไร',
] as const;

export const ADMIN_QUICK_QUESTIONS = [
  'เช็คชื่อแล้วเครดิตถูกตัดซ้ำไหม',
  'ขาดเรียนคืนเครดิตไหม',
  'แอดมินเพิ่มผู้ปกครอง รับชำระเงิน และจัดการขาดเรียนอย่างไร',
  'ตรวจสอบสมดุลเครดิตและ Export CSV ได้ที่ไหน',
] as const;

export const FALLBACK_STATIC_FAQS: ClientApprovedFaqItem[] = [
  {
    id: 'FAQ-01',
    question: 'สามารถจองคลาสเรียนให้เด็กหลายคนพร้อมกันในครั้งเดียวได้หรือไม่',
    answer:
      'ได้ค่ะ ผู้ปกครองสามารถเลือกเด็กหลายคนในความดูแลพร้อมกันได้ในหน้าตารางคลาส ระบบจะตรวจสอบอายุ ณ วันเรียน (5–15 ปี) เครดิตพร้อมใช้ และจำนวนที่นั่งคงเหลือแบบ All-or-Nothing หากทุกคนผ่านเงื่อนไขจึงจะยืนยันการจองทั้งกลุ่ม หากมีคนใดคนหนึ่งไม่ผ่านเงื่อนไข ระบบจะไม่หักเครดิตหรือจองรายการใดเลย',
    keywords: ['หลายคน', 'จองกลุ่ม', 'พร้อมกัน', 'เด็กหลายคน', 'all or nothing'],
    audience: 'parent',
    recommendedRoutes: ['/parent/classes'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-02',
    question: 'หากเด็กขาดเรียน ระบบจะคืนเครดิตให้อัตโนมัติหรือไม่',
    answer:
      'ระบบจะไม่คืนเครดิตให้อัตโนมัติเมื่อขาดเรียนค่ะ แอดมินจะเป็นผู้เช็คขาดเรียน (ABSENT_PENDING) และพิจารณาเป็นรายกรณีว่าจะคืนเครดิตกลับเข้าตะกร้าต้นทาง (หรือย้ายไปหมดอายุหากตะกร้าหมดอายุแล้ว) หรือตัดสิทธิ์เครดิต (Forfeit) พร้อมระบุเหตุผลบันทึกไว้ในระบบตรวจสอบ',
    keywords: ['ขาดเรียน', 'คืนเครดิต', 'ไม่มาเรียน', 'ตัดสิทธิ์', 'forfeit', 'refund'],
    audience: 'both',
    recommendedRoutes: ['/parent/attendance', '/admin/absence'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-03',
    question: 'ดูยอดเครดิตคงเหลือ วันหมดอายุ และประวัติการใช้เครดิตได้ที่ไหน',
    answer:
      'ผู้ปกครองสามารถตรวจยอดเครดิตคงเหลือแยกตามคอร์ส วันหมดอายุแต่ละตะกร้า และสถานะพร้อมใช้/จองไว้/ใช้แล้ว ได้แบบเรียลไทม์ที่หน้า "ตะกร้าเครดิต" (/parent/credits) และดูรายการเคลื่อนไหวเครดิตทุกครั้งได้ที่หน้า "ประวัติเครดิต" (/parent/transactions)',
    keywords: ['ดูเครดิต', 'ยอดเครดิต', 'เครดิตคงเหลือ', 'หมดอายุ', 'ตะกร้าเครดิต'],
    audience: 'parent',
    recommendedRoutes: ['/parent/credits', '/parent/transactions'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-04',
    question: 'เมื่อแอดมินเช็คชื่อเข้าเรียนแล้ว เครดิตจะถูกตัดซ้ำหรือไม่',
    answer:
      'ไม่ถูกตัดซ้ำค่ะ ตอนยืนยันการจอง ระบบได้กันเครดิตจากช่อง "พร้อมใช้" ไปพักไว้ในช่อง "จองไว้" แล้ว เมื่อแอดมินกดเช็คชื่อเข้าเรียน (COMPLETED) ระบบจะย้ายเครดิตจากช่อง "จองไว้" ไปเป็น "ใช้แล้ว" และไม่หักจากยอดพร้อมใช้ซ้ำอีก',
    keywords: ['เช็คชื่อ', 'ตัดซ้ำ', 'หักซ้ำ', 'จองไว้', 'ใช้แล้ว'],
    audience: 'both',
    recommendedRoutes: ['/parent/attendance', '/admin/attendance'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-05',
    question: 'ต้องการยกเลิกการจองคลาสเรียนต้องทำอย่างไร',
    answer:
      'ผู้ปกครองสามารถเปิดหน้า "การจองของฉัน" (/parent/bookings) แล้วกดยกเลิกก่อนถึงเวลาเริ่มเรียน ระบบจะคืนเครดิตกลับตะกร้าต้นทาง (หากยังไม่หมดอายุ) และคืนที่นั่ง 1 ที่นั่งทันที ส่วนกรณียกเลิกหลังเริ่มเรียนแล้ว กรุณาติดต่อผู้ดูแลยิม (Admin) เพื่อพิจารณาเป็นรายกรณีค่ะ',
    keywords: ['ยกเลิก', 'ยกเลิกการจอง', 'คืนเครดิต', 'ก่อนเริ่ม'],
    audience: 'parent',
    recommendedRoutes: ['/parent/bookings'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-06',
    question: 'ระบบคำนวณเกณฑ์อายุของเด็กอย่างไร และใช้เกณฑ์อายุเท่าไร',
    answer:
      'ระบบรองรับเด็กอายุ 5–15 ปี โดยคำนวณอายุเต็มปีของเด็ก ณ "วันเรียนจริง" ของคลาสที่เลือกตามเขตเวลาประเทศไทย (Asia/Bangkok) เพื่อตรวจว่าอยู่ในช่วง minAge–maxAge ของคลาสนั้นหรือไม่',
    keywords: ['อายุ', 'เกณฑ์อายุ', 'วันเรียน', '5-15'],
    audience: 'both',
    recommendedRoutes: ['/parent/children', '/parent/classes'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-07',
    question: 'หากมีหลายตะกร้าเครดิต ระบบเลือกตัดเครดิตจากตะกร้าใดก่อน',
    answer:
      'ระบบใช้หลักการ FEFO (First Expired, First Out) โดยเลือกตัดเครดิตจากตะกร้าที่ตรงประเภทคลาสและจะหมดอายุเร็วที่สุดก่อน เพื่อช่วยให้ผู้ปกครองใช้สิทธิ์ได้อย่างคุ้มค่าที่สุด',
    keywords: ['fefo', 'หมดอายุก่อน', 'ตัดตะกร้าไหน'],
    audience: 'both',
    recommendedRoutes: ['/parent/credits', '/admin/credits'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-08',
    question: 'สถานะการจองและเข้าเรียนแต่ละแบบหมายความว่าอย่างไร',
    answer:
      'BOOKED หมายถึงจองสำเร็จรอเข้าเรียน, CANCELLED หมายถึงยกเลิกก่อนเริ่มเรียน, COMPLETED หมายถึงเช็คชื่อเข้าเรียนแล้ว, ABSENT_PENDING หมายถึงบันทึกขาดเรียนรอแอดมินพิจารณา, ABSENT_REFUNDED หมายถึงขาดเรียนและคืนเครดิตแล้ว และ ABSENT_FORFEITED หมายถึงขาดเรียนและตัดสิทธิ์เครดิตแล้วค่ะ',
    keywords: ['สถานะ', 'ความหมาย', 'booked', 'completed', 'absent'],
    audience: 'both',
    recommendedRoutes: ['/parent/bookings', '/parent/attendance', '/admin/attendance'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-09',
    question: 'แอดมินเพิ่มผู้ปกครอง รับชำระเงิน และจัดการขาดเรียนอย่างไร',
    answer:
      'แอดมินเริ่มต้นโดยเพิ่มอีเมลที่อนุญาตในหน้า "ผู้ปกครอง & สิทธิ์" (/admin/parents), บันทึกรับชำระเพื่อสร้างตะกร้าเครดิตที่ "รับชำระ & เติมเครดิต" (/admin/payments), เช็คชื่อที่ "เช็คชื่อหน้าคลาส" (/admin/attendance) และพิจารณาคืนหรือตัดสิทธิ์ขาดเรียนที่ "พิจารณาขาดเรียน" (/admin/absence) โดยต้องเช็คชื่อรายการ BOOKED ให้ครบก่อนปิดคลาสค่ะ',
    keywords: ['แอดมิน', 'ผู้ปกครองใหม่', 'รับชำระ', 'ปิดคลาส'],
    audience: 'admin',
    recommendedRoutes: ['/admin/parents', '/admin/payments', '/admin/attendance', '/admin/absence'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
  {
    id: 'FAQ-10',
    question: 'แอดมินตรวจสอบความถูกต้องของยอดเครดิต รายงาน และ Export CSV ได้จากที่ใด',
    answer:
      'แอดมินสามารถดูภาพรวม KPI และส่งออกไฟล์ CSV ที่ปลอดภัยต่อสูตร Excel (UTF-8 BOM) ได้ที่หน้า "รายงาน & สมดุล" (/admin/reports) ตรวจประวัติการกระทำทั้งหมดได้ที่ "บันทึกตรวจสอบ" (/admin/audit) และตรวจสมดุลสมการเครดิต/ที่นั่งได้ที่ "ตั้งค่าระบบยิม" (/admin/settings) และ "ตะกร้าเครดิต" (/admin/credits) ค่ะ',
    keywords: ['csv', 'export', 'สมดุล', 'reconcile', 'audit log', 'รายงาน'],
    audience: 'admin',
    recommendedRoutes: ['/admin/reports', '/admin/audit', '/admin/credits', '/admin/settings'],
    version: '1.0',
    approvedAt: '2026-12-14',
    approvalStatus: 'DRAFT_FOR_CLIENT_APPROVAL',
  },
];

export function isAllowlistedInternalRoute(route: string): boolean {
  return Object.prototype.hasOwnProperty.call(INTERNAL_ROUTE_LABELS, route);
}
