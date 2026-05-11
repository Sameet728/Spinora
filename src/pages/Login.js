import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase/config';
import { signInWithEmailAndPassword, sendEmailVerification, signOut, sendPasswordResetEmail } from 'firebase/auth';
import toast from 'react-hot-toast';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) { toast.error('Fill all fields'); return; }
    setLoading(true);
    setShowResend(false);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      console.error(err);
      if (err.message.includes('verify your email')) {
        toast.error(err.message);
        setShowResend(true);
      } else {
        toast.error('Invalid credentials. Please try again.');
      }
    }
    setLoading(false);
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    if (!resetEmail) { toast.error('Enter your email address'); return; }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      toast.success('Password reset email sent! Check your inbox.');
      setShowForgot(false);
    } catch (err) {
      toast.error(err.message);
    }
    setLoading(false);
  };

  const handleResendVerification = async () => {
    if (!email || !password) {
      toast.error('Enter your email and password to resend verification');
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(res.user);
      await signOut(auth);
      toast.success('Verification email resent successfully.');
      setShowResend(false);
    } catch (err) {
      console.error('Email resend error:', err);
      toast.error('Unable to send verification email. Please try again.');
    }
    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-bg" />
      <div className="login-card">
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            width: 60, height: 60,
            background: 'var(--purple)',
            borderRadius: 16,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px',
            fontSize: 28, fontWeight: 800,
            fontFamily: 'var(--font-display)',
            boxShadow: '0 0 40px var(--purple-glow)',
            color: 'white'
          }}>S</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, letterSpacing: '0.05em', marginBottom: 6 }}>
            SPINORA
          </div>
          <div style={{ fontSize: 13, color: 'var(--text3)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
            {showForgot ? 'Reset Password' : 'Teacher Portal'}
          </div>
        </div>

        {showForgot ? (
          <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-input"
                type="email"
                placeholder="teacher@college.edu"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                disabled={loading}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={loading} style={{ width: '100%', justifyContent: 'center' }}>
              {loading ? <div className="spinner" /> : 'Send Reset Link'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowForgot(false)} disabled={loading}>
              Back to Login
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-input"
                type="email"
                placeholder="teacher@college.edu"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="form-label" style={{ marginBottom: 0 }}>Password</label>
                <button
                  type="button"
                  onClick={() => setShowForgot(true)}
                  style={{
                    background: 'none', border: 'none', color: 'var(--purple-light)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0
                  }}
                >
                  Forgot?
                </button>
              </div>
              <input
                className="form-input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={loading}
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
            >
              {loading ? <div className="spinner" /> : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>
                    <polyline points="10,17 15,12 10,7"/><line x1="15" y1="12" x2="3" y2="12"/>
                  </svg>
                  Sign In
                </>
              )}
            </button>

            {showResend && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleResendVerification}
                disabled={loading}
                style={{ width: '100%', justifyContent: 'center', fontSize: 13, color: 'var(--purple-light)' }}
              >
                Resend Verification Email
              </button>
            )}
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <span style={{ fontSize: 13, color: 'var(--text3)' }}>
            Don't have an account?{' '}
            <Link to="/signup" style={{ color: 'var(--purple-light)', textDecoration: 'none', fontWeight: 600 }}>
              Sign Up
            </Link>
          </span>
        </div>

        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text3)', marginTop: 16 }}>
          Access restricted to authorized faculty only.
        </p>
      </div>
    </div>
  );
}
