export const DESIGN_TOKENS = {
  colors: {
    primary: '#428D78',
    darkMint: '#24594B',
    softMint: '#D4EDE3',
    pastelBlue: '#DCE8F8',
    peach: '#FCE5D1',
    lavender: '#EBE3F6',
    background: '#F5F9F8',
    card: '#FFFFFF',
    text: '#243B35',
    secondary: '#64748B',
    success: '#16A34A',
    warning: '#D97706',
    error: '#DC2626',
  },
  fonts: {
    display: 'Kanit, "Noto Sans Thai", sans-serif',
    body: '"Noto Sans Thai", Kanit, sans-serif',
    mono: '"JetBrains Mono", monospace',
  },
  radius: {
    card: 20,
    banner: 24,
    pill: 16,
  },
  timezone: 'Asia/Bangkok',
} as const;

export const THAI_STATUS_LABELS = {
  Booked: 'จองแล้ว',
  Completed: 'มาเรียนแล้ว',
  Absent: 'ขาดเรียน',
  Cancelled: 'ยกเลิกแล้ว',
  Open: 'เปิดรับจอง',
  Full: 'ที่นั่งเต็ม',
  Closed: 'ปิดรับจอง',
  PendingReview: 'รอพิจารณา',
  Refunded: 'คืนเครดิตแล้ว',
  NoRefund: 'ไม่คืนเครดิต',
  Approved: 'อนุมัติแล้ว',
  Pending: 'รออนุมัติ',
} as const;
