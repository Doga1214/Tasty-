import React, { useState, useEffect, useRef } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import {
  ChefHat,
  MessageCircle,
  Mail,
  ShieldCheck,
  ArrowLeft,
  Clock,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Lock,
} from 'lucide-react';
import { auth } from '../firebase';

export default function WhatsAppLoginPage({
  config,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  authError,
  authLoading,
  onSuccess,
  onBack,
  onNotify,
}) {
  const [channel, setChannel] = useState('whatsapp'); // whatsapp | email
  const [step, setStep] = useState('input'); // input | otp
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [maskedTarget, setMaskedTarget] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [resendSec, setResendSec] = useState(0);
  const otpRefs = useRef([]);

  const whatsappReady = Boolean(config?.whatsappConfigured);
  const emailOtpReady = Boolean(config?.emailOtpConfigured);
  const activeReady = channel === 'whatsapp' ? whatsappReady : emailOtpReady;

  useEffect(() => {
    if (resendSec <= 0) return;
    const t = setInterval(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendSec]);

  function switchChannel(next) {
    setChannel(next);
    setStep('input');
    setOtpDigits(['', '', '', '', '', '']);
    setError('');
    setResendSec(0);
  }

  function handlePhoneChange(e) {
    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
    setError('');
  }

  function handleEmailChange(e) {
    setEmail(e.target.value.trim());
    setError('');
  }

  const isTargetValid =
    channel === 'whatsapp'
      ? phone.length === 10
      : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

  async function handleSendOtp(e) {
    if (e) e.preventDefault();
    setError('');
    if (!isTargetValid) {
      setError(
        channel === 'whatsapp'
          ? 'Please enter a valid 10-digit Indian mobile number.'
          : 'Please enter a valid Gmail / email address.'
      );
      return;
    }
    setSending(true);
    try {
      const endpoint =
        channel === 'whatsapp'
          ? '/api/auth/whatsapp/send-otp'
          : '/api/auth/email/send-otp';
      const payload = channel === 'whatsapp' ? { phone } : { email };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to send OTP right now.');
        if (data.retryAfterSec) setResendSec(Number(data.retryAfterSec));
        return;
      }
      const masked =
        channel === 'whatsapp'
          ? data.maskedPhone || `+91 ••••• •${phone.slice(-4)}`
          : data.maskedEmail || email;
      setMaskedTarget(masked);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setResendSec(Number(data.resendAfterSec || 45));
      if (onNotify) {
        onNotify(
          `OTP sent via ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} to ${masked}`
        );
      }
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch {
      setError('Network error. Please check your internet and try again.');
    } finally {
      setSending(false);
    }
  }

  function handleOtpChange(idx, val) {
    const clean = val.replace(/\D/g, '');
    if (!clean) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      setOtpDigits((prev) => {
        const next = [...prev];
        pasted.forEach((d, i) => {
          if (idx + i < 6) next[idx + i] = d;
        });
        return next;
      });
      const focusIdx = Math.min(5, idx + pasted.length - 1);
      otpRefs.current[focusIdx]?.focus();
      setError('');
      return;
    }
    setOtpDigits((prev) => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
    setError('');
    if (idx < 5) otpRefs.current[idx + 1]?.focus();
  }

  function handleOtpKeyDown(idx, e) {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  }

  async function handleVerifyOtp(e) {
    if (e) e.preventDefault();
    setError('');
    const otp = otpDigits.join('');
    if (otp.length !== 6) {
      setError('Enter the complete 6-digit OTP code.');
      return;
    }
    setVerifying(true);
    try {
      const endpoint =
        channel === 'whatsapp'
          ? '/api/auth/whatsapp/verify-otp'
          : '/api/auth/email/verify-otp';
      const payload =
        channel === 'whatsapp' ? { phone, otp } : { email, otp };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.customToken) {
        setError(data.error || 'Invalid OTP. Please check and try again.');
        return;
      }
      await signInWithCustomToken(auth, data.customToken);
      if (onNotify) {
        onNotify(
          `Signed in with ${channel === 'whatsapp' ? 'WhatsApp' : 'Gmail OTP'} successfully!`
        );
      }
      if (onSuccess) onSuccess();
    } catch {
      setError('Could not complete sign-in right now. Please try again.');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid md:grid-cols-2 rounded-3xl overflow-hidden border border-[#EAECEF] shadow-[0_12px_40px_rgba(28,28,28,0.08)] bg-white">
        {/* Left Luxury Brand Panel */}
        <div className="relative hidden md:flex flex-col justify-between p-9 bg-gradient-to-br from-[#FC8019] via-[#F26B1D] to-[#E05D12] text-white overflow-hidden">
          <div className="space-y-6 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white text-[#FC8019] shadow-sm flex items-center justify-center">
                <ChefHat className="w-6 h-6" />
              </div>
              <div>
                <div className="font-bold text-2xl font-bold tracking-wide text-white">
                  {(config?.brandName || 'TASTY').toUpperCase()}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-[#FFE7CE]">
                  Food &bull; Faster &bull; Near You
                </div>
              </div>
            </div>

            <div className="h-px bg-white/25" />

            <div className="space-y-3 pt-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/30 text-[10px] font-bold uppercase tracking-wider text-white">
                <Sparkles className="w-3 h-3 text-[#FFE7CE]" /> WhatsApp &amp; Gmail OTP
              </div>
              <h1 className="font-bold text-3xl font-bold leading-snug text-white">
                Fast, passwordless login your way.
              </h1>
              <p className="text-sm text-white/80 leading-relaxed">
                Receive your 6-digit code on WhatsApp or Gmail/Email, order from curated{' '}
                {config?.launchCity || 'Chakdaha'} kitchens, track live riders, and earn{' '}
                {config?.cashbackPct || 5}% Tasty Cashback.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-white/90 pt-8 relative z-10">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFE7CE]" />
              <span>Single-use encrypted OTP &bull; 5-minute expiry</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#FFE7CE]" />
              <span>Protected by Firebase Auth &amp; rate limiting</span>
            </div>
          </div>

          <img
            src="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=700&q=70"
            alt="Signature biryani"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-9 flex flex-col justify-between bg-white">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1C1C1C] hover:text-[#FC8019] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Explore
              </button>
              <span className="md:hidden font-bold font-bold text-lg text-[#1C1C1C]">
                {(config?.brandName || 'TASTY').toUpperCase()}
              </span>
            </div>

            {/* Channel Switcher: WhatsApp OTP | Gmail OTP */}
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-white border border-[#EAECEF]">
              <button
                type="button"
                onClick={() => switchChannel('whatsapp')}
                className={`py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  channel === 'whatsapp'
                    ? 'bg-[#FC8019] text-white shadow-xs'
                    : 'text-[#686B78] hover:text-[#1C1C1C]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp OTP
              </button>
              <button
                type="button"
                onClick={() => switchChannel('email')}
                className={`py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  channel === 'email'
                    ? 'bg-[#FC8019] text-white shadow-xs'
                    : 'text-[#686B78] hover:text-[#1C1C1C]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" /> Gmail OTP
              </button>
            </div>

            <div className="space-y-1">
              <h2 className="font-bold text-2xl sm:text-3xl font-bold text-[#1C1C1C]">
                {step === 'input'
                  ? channel === 'whatsapp'
                    ? 'Enter WhatsApp number'
                    : 'Enter Gmail address'
                  : `Verify ${channel === 'whatsapp' ? 'WhatsApp' : 'Gmail'} OTP`}
              </h2>
              <p className="text-xs text-[#686B78]">
                {step === 'input'
                  ? channel === 'whatsapp'
                    ? 'We will send a secure 6-digit login code to your WhatsApp.'
                    : 'We will email a secure 6-digit login code to your inbox.'
                  : `Enter the 6-digit code sent to ${maskedTarget}.`}
              </p>
            </div>

            {!activeReady && (
              <div className="bg-[#FFF3E8] border border-[#FFD6B5] rounded-2xl p-3 flex items-start gap-2.5 text-xs text-[#1C1C1C]">
                <AlertCircle className="w-4 h-4 text-[#E06B0D] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    {channel === 'whatsapp'
                      ? 'WhatsApp Cloud API pending setup'
                      : 'Email OTP gateway pending setup'}
                  </div>
                  <div className="text-[#1C1C1C]/80 mt-0.5">
                    {channel === 'whatsapp' ? (
                      <>
                        Add <code className="font-mono">WHATSAPP_ACCESS_TOKEN</code> &amp;{' '}
                        <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code> on the server.
                      </>
                    ) : (
                      <>
                        Add <code className="font-mono">RESEND_API_KEY</code> (or{' '}
                        <code className="font-mono">BREVO_API_KEY</code>) &amp;{' '}
                        <code className="font-mono">EMAIL_FROM</code> on the server.
                      </>
                    )}{' '}
                    Use <strong>Continue with Google</strong> below right now.
                  </div>
                </div>
              </div>
            )}

            {(error || authError) && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error || authError}</span>
              </div>
            )}

            {step === 'input' ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                {channel === 'whatsapp' ? (
                  <div>
                    <label className="block text-xs font-bold text-[#1C1C1C] mb-1.5 uppercase tracking-wide">
                      WhatsApp Mobile Number (India)
                    </label>
                    <div className="flex items-stretch rounded-2xl overflow-hidden border border-[#EAECEF] bg-white focus-within:ring-2 focus-within:ring-[#FC8019]">
                      <span className="px-4 flex items-center bg-[#FC8019] text-white text-sm font-extrabold border-r border-[#EAECEF]/40">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        value={phone}
                        onChange={handlePhoneChange}
                        placeholder="98765 43210"
                        className="flex-1 px-4 py-3.5 text-base font-bold tracking-wider text-[#1C1C1C] placeholder:text-[#686B78]/60 focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-[#1C1C1C] mb-1.5 uppercase tracking-wide">
                      Gmail / Email Address
                    </label>
                    <div className="flex items-stretch rounded-2xl overflow-hidden border border-[#EAECEF] bg-white focus-within:ring-2 focus-within:ring-[#FC8019]">
                      <span className="px-3.5 flex items-center bg-[#FC8019] text-white border-r border-[#EAECEF]/40">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={handleEmailChange}
                        placeholder="you@gmail.com"
                        className="flex-1 px-4 py-3.5 text-sm font-semibold text-[#1C1C1C] placeholder:text-[#686B78]/60 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sending || !isTargetValid}
                  className="w-full py-3.5 rounded-2xl bg-[#FC8019] text-white font-extrabold text-sm hover:bg-[#E06B0D] disabled:opacity-55 cursor-pointer shadow-md transition inline-flex items-center justify-center gap-2"
                >
                  {channel === 'whatsapp' ? <MessageCircle className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                  {sending
                    ? 'Sending OTP...'
                    : `Send OTP on ${channel === 'whatsapp' ? 'WhatsApp' : 'Gmail'}`}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="flex justify-between gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => { otpRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="w-11 h-13 sm:w-12 sm:h-14 text-center text-xl font-extrabold text-[#1C1C1C] bg-white border border-[#EAECEF] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={verifying || otpDigits.join('').length !== 6}
                  className="w-full py-3.5 rounded-2xl bg-[#FC8019] text-white font-extrabold text-sm hover:bg-[#E06B0D] disabled:opacity-55 cursor-pointer shadow-md transition inline-flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {verifying ? 'Verifying...' : 'Verify & Login'}
                </button>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep('input'); setError(''); }}
                    className="font-bold text-[#1C1C1C] hover:text-[#FC8019] cursor-pointer"
                  >
                    Change {channel === 'whatsapp' ? 'Number' : 'Email'}
                  </button>
                  {resendSec > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[#686B78] font-semibold">
                      <Clock className="w-3.5 h-3.5" /> Resend in {resendSec}s
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={sending}
                      className="font-bold text-[#FC8019] hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </form>
            )}

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[#EAECEF]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#686B78]">OR</span>
              <div className="h-px flex-1 bg-[#EAECEF]" />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={authLoading}
                className="w-full py-3 rounded-2xl bg-white border border-[#EAECEF] hover:border-[#FC8019] text-[#1C1C1C] font-bold text-sm cursor-pointer transition inline-flex items-center justify-center gap-2 shadow-xs disabled:opacity-60"
              >
                <span className="w-5 h-5 rounded-full bg-[#FC8019] text-white text-[11px] font-extrabold flex items-center justify-center">
                  G
                </span>
                {authLoading ? 'Opening Google Sign-In...' : 'Continue with Google (Instant)'}
              </button>
              {onGoogleRedirectSignIn && (
                <button
                  type="button"
                  onClick={onGoogleRedirectSignIn}
                  disabled={authLoading}
                  className="w-full py-2 text-[11.5px] font-bold text-[#686B78] hover:text-[#FC8019] cursor-pointer transition disabled:opacity-50"
                >
                  Popup nahi khul raha? Mobile Redirect Sign-In try karein &rarr;
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#686B78] text-center pt-5">
            By continuing, you agree to Tasty&apos;s{' '}
            <a href="/terms" className="text-[#1C1C1C] font-semibold underline">Terms</a> &amp;{' '}
            <a href="/privacy-policy" className="text-[#1C1C1C] font-semibold underline">Privacy Policy</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
