import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  IdCard,
  Instagram,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';

export default function VerificationModal({ customer, isOpen, onClose, onVerified }) {
  const [step, setStep] = useState(customer?.phoneVerified ? 2 : 1);
  const [phone, setPhone] = useState(customer?.whatsappNumber || customer?.verifiedPhone || '');
  const [otpCode, setOtpCode] = useState('');
  const [ghanaCard, setGhanaCard] = useState(customer?.ghanaCardNumber || '');
  const [socialHandle, setSocialHandle] = useState(customer?.businessSocialHandle || '');
  const [city, setCity] = useState(customer?.city || 'Accra, Ghana');
  const [shopAddress, setShopAddress] = useState(customer?.shopAddress || '');

  // Loading & error states
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  // 'verified' and 'pending' show a result screen; anything else shows the steps
  const [status, setStatus] = useState(customer?.verificationStatus || 'unverified');
  const isFullyVerified = status === 'verified' || status === 'pending';

  if (!isOpen) return null;

  // 1. Send OTP via Hubtel SMS
  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessNotice('');
    setSendingOtp(true);
    try {
      const res = await apiFetch('/api/verify/hubtel/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          phone,
        }),
      });

      setOtpSent(true);
      if (res.devCode) {
        setDevCode(res.devCode);
        setOtpCode(res.devCode); // autofill in dev mode for convenience
      }
      setSuccessNotice(res.message || 'Verification code sent to your phone via SMS.');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to send OTP. Please check your phone number.');
    } finally {
      setSendingOtp(false);
    }
  };

  // 2. Verify OTP Code
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    if (!otpCode || otpCode.trim().length < 4) {
      setErrorMsg('Please enter the 6-digit OTP code sent to your phone.');
      return;
    }
    setErrorMsg('');
    setVerifyingOtp(true);
    try {
      const res = await apiFetch('/api/verify/hubtel/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          phone,
          code: otpCode.trim(),
        }),
      });

      if (res.customer) {
        onVerified(res.customer);
      }
      setSuccessNotice('Phone verified successfully!');
      // Move to step 2 after brief delay
      setTimeout(() => {
        setStep(2);
        setSuccessNotice('');
      }, 1000);
    } catch (err) {
      setErrorMsg(err.message || 'Incorrect or expired verification code.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  // 3. Submit KYC (Ghana Card & Business Socials)
  const handleSubmitKyc = async (e) => {
    if (e) e.preventDefault();
    if (!ghanaCard.trim()) {
      setErrorMsg('Ghana Card (ID) number is required to verify your business.');
      return;
    }

    // Basic format check for Ghana Card GHA-XXXXXXXXX-X
    const cleanCard = ghanaCard.trim().toUpperCase();
    if (!/^GHA-\d{9}-\d$/.test(cleanCard.replace(/\s+/g, ''))) {
      setErrorMsg('Enter the Ghana Card number as it is printed, e.g. GHA-712345678-9.');
      return;
    }

    setErrorMsg('');
    setSubmittingKyc(true);
    try {
      const res = await apiFetch('/api/verify/submit-kyc', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          ghanaCardNumber: cleanCard,
          businessSocialHandle: socialHandle.trim(),
          city: city.trim(),
          shopAddress: shopAddress.trim(),
        }),
      });

      if (res.customer) {
        onVerified(res.customer);
      }
      setStatus(res.customer?.verificationStatus || 'pending');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit verification details.');
    } finally {
      setSubmittingKyc(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-slide-up">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-950">
                Store Verification (Optional)
              </h3>
              <p className="text-[11px] text-slate-500">
                Confirm your phone, then send your Ghana Card for a check
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fully Verified State */}
        {isFullyVerified ? (
          <div className="p-6 text-center space-y-4">
            {status === 'verified' ? (
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-xs border border-emerald-200">
                <CheckCircle2 className="w-9 h-9" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto shadow-xs border border-slate-200">
                <Clock className="w-9 h-9" />
              </div>
            )}
            <div className="space-y-1">
              <h4 className="text-base font-black text-slate-900">
                {status === 'verified' ? 'Your store is verified' : 'Sent for review'}
              </h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                {status === 'verified'
                  ? 'Base 8 checked your phone and Ghana Card. The Verified badge now shows on your store.'
                  : 'Base 8 checks Ghana Card details within one working day. You will get a text when it is done. Your ads keep running meanwhile.'}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/90 text-left text-xs space-y-1.5 font-sans">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-slate-500">Confirmed phone</span>
                <span className="font-mono font-bold text-slate-900">{customer?.verifiedPhone || phone}</span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-slate-500">Ghana Card</span>
                <span className="font-mono font-bold text-slate-900">{customer?.ghanaCardNumber || ghanaCard}</span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-slate-500">Status</span>
                {status === 'verified' ? (
                  <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full text-[10px]">Verified</span>
                ) : (
                  <span className="font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded-full text-[10px]">Under review</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs shadow-xs cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-5">
            {/* Step Navigation Pills */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl text-xs font-bold text-center">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`py-1.5 rounded-lg transition-all ${
                  step === 1
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                1. Phone Code (SMS)
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className={`py-1.5 rounded-lg transition-all ${
                  step === 2
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                2. Ghana Card (ID)
              </button>
            </div>

            {/* Error & Success Feedback */}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <span>{successNotice}</span>
              </div>
            )}

            {/* STEP 1: PHONE SMS CODE */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="text-xs text-slate-600 leading-relaxed">
                  We verify your Ghanaian mobile phone via a secure <strong>6-digit SMS code</strong> to connect your store account.
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghana Mobile Number
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold font-mono text-slate-700">
                      <span>🇬🇭</span>
                      <span>+233</span>
                    </div>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="024XXXXXXX or 23324XXXXXXX"
                      className="flex-1 text-xs px-3.5 py-2 rounded-xl border border-slate-200 font-mono focus:border-slate-950 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={sendingOtp || !phone.trim()}
                      onClick={handleSendOtp}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer shadow-xs"
                    >
                      {sendingOtp ? 'Sending...' : otpSent ? 'Resend' : 'Send Code'}
                    </button>
                  </div>
                </div>

                {/* OTP Code Input */}
                {otpSent && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Enter 6-Digit SMS Code
                        </label>
                        {devCode && (
                          <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            Dev OTP: {devCode}
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full text-center text-lg tracking-widest font-black font-mono px-4 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={verifyingOtp || otpCode.length < 4}
                      onClick={handleVerifyOtp}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs tracking-wide shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{verifyingOtp ? 'Verifying OTP...' : 'Verify Phone & Continue'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2: GHANA CARD & SOCIALS KYC */}
            {step === 2 && (
              <form onSubmit={handleSubmitKyc} className="space-y-3.5">
                <div className="text-xs text-slate-600 leading-relaxed">
                  Base 8 checks the card details before your store gets the Verified badge, usually within one working day.
                </div>

                {status === 'rejected' && customer?.verificationNote && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                    <strong>Last check failed:</strong> {customer.verificationNote}. Fix it and send again.
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghana Card (National ID) Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <IdCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={ghanaCard}
                      onChange={(e) => setGhanaCard(e.target.value)}
                      placeholder="GHA-712345678-9"
                      className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 font-mono text-xs uppercase focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    Format: GHA-XXXXXXXXX-X (Must match the business owner or manager)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Instagram / Facebook Handle
                    </label>
                    <div className="relative">
                      <Instagram className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={socialHandle}
                        onChange={(e) => setSocialHandle(e.target.value)}
                        placeholder="@kente_atelier"
                        className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      City / Region
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Accra, Ghana"
                        className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Physical Shop Address / Pickup Location (Optional)
                  </label>
                  <input
                    type="text"
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="e.g. Shop 4B, East Legon or Online Boutique"
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 focus:border-slate-950 focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    ← Back to Phone
                  </button>
                  <button
                    type="submit"
                    disabled={submittingKyc || !ghanaCard.trim()}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-xs cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{submittingKyc ? 'Sending...' : 'Send for review'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
