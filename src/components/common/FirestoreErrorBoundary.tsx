import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
          <div className="clay-card w-full max-w-md rounded-[28px] p-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#DC2626]">
              <AlertCircle className="h-8 w-8" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-[22px] font-bold text-[#243B35]">
              เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล
            </h1>
            <p className="mt-2 text-[13px] text-[#64748B]">
              ระบบได้รับข้อผิดพลาดด้านสิทธิ์หรือการเชื่อมต่อ Firestore กรุณารีเฟรชหรือเข้าสู่ระบบใหม่อีกครั้ง
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="clay-button-primary mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-[14px] font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>โหลดหน้าใหม่</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
