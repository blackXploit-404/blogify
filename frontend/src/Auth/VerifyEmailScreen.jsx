import React from 'react';
import VerifyOTP from './VerifyOTP';

// Email verification screen used after register or unverified login.
const VerifyEmailScreen = ({ email, emailSent = true, notice = '', onBackToLogin }) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0a0a0f] px-4 py-8 relative overflow-hidden">
      <div className="absolute top-1/4 -left-40 w-80 h-80 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="w-full max-w-md relative z-10">
        <div className="mb-8 text-center">
          <pre className="text-[5px] leading-[5px] font-mono text-indigo-400 mx-auto mb-4 text-center select-none" aria-hidden="true">{`
       +++++++
       ++++++++
       ++++++++
        +++++++
         ++++++
        +++++++
         ++++
     +++++++++++
      ++++++++++
     ++++  +++= 
      =++++++++
        ++++++
         ++++
          ++
          +
`}</pre>
          <h1 className="text-2xl font-bold text-white/95 mb-2">Verify Your Email</h1>
          <p className="text-white/40 text-sm">We've sent a 6-digit code to your inbox</p>
        </div>

        {notice && (
          <div className="mb-6 p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl">
            <p className="text-indigo-200 text-sm">{notice}</p>
          </div>
        )}

        {emailSent === false && (
          <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-3">
            <svg className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <p className="text-amber-200 text-sm">
              We couldn't send the OTP email. Use <strong>Resend code</strong> below to try again.
            </p>
          </div>
        )}

        <VerifyOTP email={email} onVerified={() => { window.location.href = '/profile'; }} />

        <div className="mt-8 text-center border-t border-white/[0.06] pt-6">
          <button onClick={onBackToLogin} className="text-sm text-white/30 hover:text-white/60 transition-colors">
            Back to Login
          </button>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailScreen;
