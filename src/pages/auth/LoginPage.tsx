import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ClayGymnastHero } from '../../components/common/ClayIllustrations';
import { Modal } from '../../components/common/UiStates';
import { useAuth } from '../../hooks/useAuth';
import { PHASE_0_COMPATIBILITY_MATRIX } from '../../services/accountService';
import { sanitizeInternalRedirect } from '../../utils/validators';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { accessState, role, error, login } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [googleFeedback, setGoogleFeedback] = useState<string | null>(null);
  const [matrixOpen, setMatrixOpen] = useState(false);

  const requestedFrom = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (accessState === 'authorized' && role) {
      const defaultPath = role === 'admin' ? '/admin' : '/parent';
      const safePath = sanitizeInternalRedirect(requestedFrom, defaultPath);
      const roleAllowed =
        (role === 'admin' && safePath.startsWith('/admin')) ||
        (role === 'parent' && safePath.startsWith('/parent'));
      navigate(roleAllowed ? safePath : defaultPath, { replace: true });
    } else if (accessState === 'denied') {
      navigate('/403', { replace: true });
    } else if (accessState === 'suspended') {
      navigate('/account-suspended', { replace: true });
    }
  }, [accessState, role, navigate, requestedFrom]);

  const handleRealGoogleLogin = async () => {
    setGoogleFeedback(null);
    setSubmitting(true);
    try {
      await login();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่';
      setGoogleFeedback(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
      <div className="clay-card w-full max-w-lg rounded-[28px] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <ClayGymnastHero className="h-36 w-44" />
          <h1 className="mt-2 font-display text-[26px] font-bold text-[#243B35]">
            KiddyGym Class & Credit
          </h1>
          <p className="mt-1 text-[14px] text-[#64748B]">
            เข้าสู่ระบบด้วยบัญชี Google ที่ได้รับอนุญาตจากแอดมินของยิม
          </p>
        </div>

        <div className="mt-5 rounded-2xl bg-[#D4EDE3]/65 p-4 text-[13px] text-[#24594B]">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#428D78]" aria-hidden="true" />
            <div>
              <p className="font-semibold">เชื่อมต่อ Firebase Auth & Cloud Firestore แล้ว</p>
              <p className="mt-0.5 text-[#243B35]/85">
                สิทธิ์การใช้งานถูกตรวจสอบผ่าน Firestore Security Rules{' '}
                <button
                  type="button"
                  onClick={() => setMatrixOpen(true)}
                  className="font-semibold text-[#24594B] underline"
                >
                  ดูรายละเอียดการตรวจสอบสิทธิ์
                </button>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <button
            type="button"
            disabled={submitting || accessState === 'resolvingAccess'}
            onClick={() => void handleRealGoogleLogin()}
            className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3 text-[15px] font-semibold text-[#243B35] shadow-sm ring-1 ring-[#CBD5E1] transition-all hover:bg-[#F5F9F8] focus-visible:outline-2 focus-visible:outline-[#428D78] disabled:opacity-60"
          >
            {submitting || accessState === 'resolvingAccess' ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#428D78]" aria-hidden="true" />
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>
              {submitting || accessState === 'resolvingAccess'
                ? 'กำลังตรวจสอบสิทธิ์...'
                : 'เข้าสู่ระบบด้วย Google'}
            </span>
          </button>

          {(googleFeedback || error) && (
            <div
              role="alert"
              className="mt-3 rounded-2xl bg-[#FEE2E2] p-3.5 text-[13px] font-medium text-[#991B1B]"
            >
              {googleFeedback || error}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        title="Security Compatibility Matrix (firestore.rules)"
        subtitle="สถานะความเข้ากันได้ระหว่างโครงสร้างข้อมูลและ Firestore Security Rules"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-3">
          {PHASE_0_COMPATIBILITY_MATRIX.map((row) => (
            <div key={row.area} className="rounded-2xl bg-white p-4 ring-1 ring-[#D4EDE3]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[15px] font-bold text-[#243B35]">{row.area}</p>
                <span className="inline-flex items-center gap-1 rounded-xl bg-[#DCFCE7] px-2.5 py-1 text-[12px] font-bold text-[#16A34A]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{row.status}</span>
                </span>
              </div>
              <p className="mt-1 font-mono text-[12px] text-[#428D78]">{row.proposedPath}</p>
              <p className="mt-1.5 text-[13px] text-[#64748B]">{row.evidence}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
