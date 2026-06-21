// =============================================================
// Login / Register - تسجيل بالإيميل + Supabase Auth
// =============================================================

import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Truck, Mail, Lock, MapPin, User, ArrowLeft,
  Eye, EyeOff, Loader2, CheckCircle, KeyRound, Smartphone,
} from 'lucide-react'
import { useAuth } from '../../lib/auth-context'
import type { AppUser } from '../../lib/auth-context'
import { supabase } from '../../lib/supabase'
import toast from 'react-hot-toast'

type Mode = 'welcome' | 'login' | 'register-client' | 'register-courier' | 'forgot' | 'email-sent' | 'verify-otp' | 'phone-otp' | 'phone-verify'

const API = '/api'

// ===== Rate Limiter بسيط (client-side) =====
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()
function checkRateLimit(key: string, max = 5, windowMs = 60_000): boolean {
  const now = Date.now()
  const current = rateLimitMap.get(key)
  if (!current || now > current.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (current.count >= max) return false
  current.count++
  return true
}

// ===== Validation =====
function validateEmail(email: string): string | null {
  if (!email.trim()) return 'الإيميل مطلوب'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'الإيميل غير صحيح'
  return null
}

function validatePassword(pass: string): string | null {
  if (!pass) return 'الباسورد مطلوب'
  if (pass.length < 8) return 'الباسورد لازم 8 حروف على الأقل'
  return null
}

export default function LoginPage() {
  const { login, isLoggedIn, user } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('welcome')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [showPass2, setShowPass2] = useState(false)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [address, setAddress] = useState('')
  const [name, setName] = useState('')
  const [forgotEmail, setForgotEmail] = useState('')
  const [sentEmail, setSentEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  // Phone OTP state
  const [phoneNum, setPhoneNum] = useState('')
  const [phoneOtp, setPhoneOtp] = useState('')
  const [phoneResendCooldown, setPhoneResendCooldown] = useState(0)
  const [devOtp, setDevOtp] = useState('')

  const pendingRoleRef = useRef<'CLIENT' | 'COURIER'>('CLIENT')
  const pendingPassRef = useRef('')
  const pendingUserIdRef = useRef('')

  useEffect(() => {
    if (isLoggedIn && user) {
      const dest = user.role === 'courier'
        ? '/courier/dashboard'
        : user.role === 'admin' ? '/admin-secret' : '/'
      navigate(dest, { replace: true })
    }
  }, [isLoggedIn, user, navigate])

  if (isLoggedIn) return null

  // ===== Fallback: بناء يوزر من Supabase مباشرة لو الباكند مش موجود =====
  async function buildUserFromSupabase(accessToken: string): Promise<AppUser | null> {
    try {
      const { data: { user: sbUser } } = await supabase.auth.getUser()
      if (!sbUser) return null
      const meta = sbUser.user_metadata || {}
      const rawRole = (meta.role || 'CLIENT') as string
      const roleMap: Record<string, AppUser['role']> = {
        CLIENT: 'client', COURIER: 'courier', ADMIN: 'admin',
      }
      const appUser: AppUser = {
        id: sbUser.id,
        name: meta.name || meta.full_name || sbUser.email?.split('@')[0] || 'مستخدم',
        phone: meta.phone || '',
        email: sbUser.email || null,
        role: roleMap[rawRole] || 'client',
        avatar: null,
        address: meta.address || null,
        onboarded: true,
        courierStatus: null,
        courierId: null,
      }
      login(appUser, accessToken)
      return appUser
    } catch {
      return null
    }
  }

  // ===== مزامنة مع الباكند بعد تسجيل الدخول بـ Supabase =====
  async function syncWithBackend(accessToken: string): Promise<AppUser | null> {
    // لو مفيش backend URL حقيقي محدد → استخدم Supabase مباشرة
    const apiUrl = import.meta.env.VITE_API_URL || ''
    const hasRealBackend = apiUrl.startsWith('http') && !apiUrl.includes('localhost')
    if (!hasRealBackend) {
      return buildUserFromSupabase(accessToken)
    }

    try {
      const res = await fetch(`${API}/auth/sync-email-user`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      })
      const data = await res.json()
      if (!res.ok) {
        const fallback = await buildUserFromSupabase(accessToken)
        if (fallback) return fallback
        toast.error(data.error || 'فشل مزامنة الحساب')
        return null
      }

      const roleMap: Record<string, AppUser['role']> = {
        CLIENT: 'client', COURIER: 'courier', ADMIN: 'admin',
      }
      const appUser: AppUser = {
        id: data.user.id,
        name: data.user.name,
        phone: data.user.phone || null,
        email: data.user.email || null,
        role: roleMap[data.user.role] || 'client',
        avatar: null,
        address: data.user.address,
        onboarded: true,
        courierStatus: data.user.courierStatus || null,
        courierId: data.user.courierId || null,
      }
      login(appUser, data.token)
      return appUser
    } catch {
      const fallback = await buildUserFromSupabase(accessToken)
      if (fallback) return fallback
      toast.error('مشكلة في الاتصال، جرب تاني')
      return null
    }
  }

  // ===== تسجيل دخول =====
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()

    const emailErr = validateEmail(email)
    if (emailErr) { toast.error(emailErr); return }
    if (!password) { toast.error('ادخل الباسورد'); return }

    if (!checkRateLimit(`login:${email}`, 5)) {
      toast.error('حاولت كتير — انتظر دقيقة وجرب تاني')
      return
    }

    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          toast.error('الإيميل أو الباسورد غلط')
        } else if (error.message.includes('Email not confirmed')) {
          // تأكيد تلقائي ثم إعادة المحاولة
          toast.loading('جاري تأكيد الإيميل تلقائياً...', { id: 'confirming' })
          const confirmed = await confirmByEmail(email.trim())
          toast.dismiss('confirming')
          if (confirmed) {
            // إعادة المحاولة بعد التأكيد
            const { data: retryData, error: retryErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
            if (retryErr || !retryData?.session) {
              toast.error('الإيميل أو الباسورد غلط')
              return
            }
            const appUser = await syncWithBackend(retryData.session.access_token)
            if (!appUser) return
            toast.success(`أهلاً ${appUser.name}! 👋`)
            const dest = appUser.role === 'courier' ? '/courier/dashboard'
              : appUser.role === 'admin' ? '/admin-secret' : '/'
            navigate(dest, { replace: true })
            return
          } else {
            toast.error('الإيميل لم يتأكد — تواصل مع الدعم')
          }
        } else {
          toast.error(error.message || 'فشل تسجيل الدخول')
        }
        return
      }

      const appUser = await syncWithBackend(data.session.access_token)
      if (!appUser) return

      toast.success(`أهلاً ${appUser.name}! 👋`)
      const dest = appUser.role === 'courier'
        ? '/courier/dashboard'
        : appUser.role === 'admin' ? '/admin-secret' : '/'
      navigate(dest, { replace: true })
    } catch {
      toast.error('مشكلة في الاتصال، جرب تاني')
    } finally {
      setLoading(false)
    }
  }

  // ===== تسجيل عميل =====
  async function handleRegisterClient(e: React.FormEvent) {
    e.preventDefault()

    const emailErr = validateEmail(email)
    if (emailErr) { toast.error(emailErr); return }
    const passErr = validatePassword(password)
    if (passErr) { toast.error(passErr); return }
    if (password !== confirmPass) { toast.error('الباسورد مش متطابق'); return }
    if (address.trim().length < 5) { toast.error('اكتب عنوانك بالتفصيل (5 حروف على الأقل)'); return }

    if (!checkRateLimit(`register:${email}`, 3)) {
      toast.error('حاولت كتير — انتظر دقيقة وجرب تاني')
      return
    }

    setLoading(true)
    pendingRoleRef.current = 'CLIENT'
    try {
      console.log('[signUp] جاري التسجيل...', email.trim())
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { role: 'CLIENT', address: address.trim(), name: `عميل_${email.split('@')[0]}` },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })

      console.log('[signUp] result:', { user: data?.user?.id, identities: data?.user?.identities?.length, error: error?.message })

      if (error) {
        console.error('[signUp] error:', error)
        if (
          error.message.includes('already registered') ||
          error.message.includes('User already registered') ||
          error.message.includes('already been registered')
        ) {
          // إيميل موجود + متأكد — وجّهه لتسجيل الدخول
          toast.error('الإيميل ده مستخدم بالفعل — سجل دخول')
          setTimeout(() => setMode('login'), 1500)
        } else if (error.message.includes('Password should be') || error.message.includes('weak')) {
          toast.error('الباسورد ضعيف — استخدم 8 حروف وأرقام')
        } else if (error.message.includes('signup') || error.message.includes('Signups not allowed')) {
          toast.error('التسجيل بالإيميل مش مفعّل — فعّل Email Provider في Supabase')
        } else if (error.message.includes('rate limit') || error.status === 429) {
          toast.error('كتير أوي — انتظر دقيقة وحاول تاني')
        } else if (
          error.message.toLowerCase().includes('sending confirmation email') ||
          error.message.toLowerCase().includes('email') && error.message.toLowerCase().includes('send')
        ) {
          toast.error('مشكلة في إرسال إيميل التأكيد — ادخل على Supabase Dashboard وشغّل Custom SMTP أو عطّل تأكيد الإيميل', { duration: 6000 })
        } else {
          toast.error(`خطأ في التسجيل: ${error.message}`)
        }
        return
      }

      // Supabase بيعمل email enumeration protection:
      // لو الإيميل موجود بالفعل غير متأكد → يرجّع user بدون identities
      if (data?.user && data.user.identities?.length === 0) {
        console.log('[signUp] email already exists (unconfirmed) — sending OTP')
        await sendOtpAndShowScreen(data.user.id, email.trim(), password)
        return
      }

      if (data?.user) {
        console.log('[signUp] ✅ يوزر اتسجل:', data.user.id, '| email:', data.user.email)
        await sendOtpAndShowScreen(data.user.id, email.trim(), password)
      } else {
        toast.error('فشل التسجيل — حاول تاني')
      }
    } catch (e) {
      console.error('[signUp] catch:', e)
      toast.error('مشكلة في الاتصال — تأكد من الـ Supabase URL و ANON KEY')
    } finally {
      setLoading(false)
    }
  }

  // ===== تأكيد الإيميل بالإيميل فقط (للدخول بعد التسجيل) =====
  async function confirmByEmail(emailAddr: string): Promise<boolean> {
    const apiUrl = import.meta.env.VITE_API_URL || ''
    if (!apiUrl.startsWith('http') || apiUrl.includes('localhost')) return false
    try {
      const res = await fetch(`${API}/auth/confirm-by-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailAddr }),
        signal: AbortSignal.timeout(5000),
      })
      return res.ok
    } catch {
      return false
    }
  }

  // ===== تأكيد الإيميل تلقائياً + تسجيل دخول مباشر =====
  async function autoConfirmAndLogin(userId: string, emailAddr: string, pass: string) {
    try {
      // خطوة 1: تأكيد الإيميل عبر الباكند (لو موجود)
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const hasRealBackend = apiUrl.startsWith('http') && !apiUrl.includes('localhost')
      if (hasRealBackend) {
        try {
          const confirmRes = await fetch(`${API}/auth/auto-confirm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId }),
            signal: AbortSignal.timeout(5000),
          })
          if (!confirmRes.ok) {
            const err = await confirmRes.json() as { error?: string }
            console.warn('[auto-confirm] failed:', err.error)
          }
        } catch {
          console.warn('[auto-confirm] backend unavailable, skipping')
        }
      }

      // خطوة 2: تسجيل الدخول مباشرة
      const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
        email: emailAddr,
        password: pass,
      })

      if (loginErr || !loginData?.session) {
        // لو فشل الدخول المباشر، روّح لصفحة الدخول
        toast.success('تم التسجيل! سجّل دخولك الآن')
        setTimeout(() => setMode('login'), 1000)
        return
      }

      // خطوة 3: مزامنة مع الباكند
      const appUser = await syncWithBackend(loginData.session.access_token)
      if (!appUser) return

      toast.success(`أهلاً ${appUser.name}! 🎉 تم التسجيل والدخول`)
      const dest = appUser.role === 'courier' ? '/courier/dashboard'
        : appUser.role === 'admin' ? '/admin-secret' : '/'
      navigate(dest, { replace: true })
    } catch {
      toast.success('تم التسجيل! سجّل دخولك الآن')
      setTimeout(() => setMode('login'), 1000)
    }
  }

  // ===== تسجيل مندوب =====
  async function handleRegisterCourier(e: React.FormEvent) {
    e.preventDefault()

    const emailErr = validateEmail(email)
    if (emailErr) { toast.error(emailErr); return }
    if (name.trim().length < 3) { toast.error('الاسم لازم 3 حروف على الأقل'); return }
    const passErr = validatePassword(password)
    if (passErr) { toast.error(passErr); return }
    if (password !== confirmPass) { toast.error('الباسورد مش متطابق'); return }

    if (!checkRateLimit(`register:${email}`, 3)) {
      toast.error('حاولت كتير — انتظر دقيقة وجرب تاني')
      return
    }

    setLoading(true)
    pendingRoleRef.current = 'COURIER'
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { role: 'COURIER', name: name.trim(), address: address.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })

      if (error) {
        if (error.message.includes('already registered') || error.message.includes('User already registered')) {
          toast.error('الإيميل ده مستخدم بالفعل — سجل دخول')
          setTimeout(() => setMode('login'), 1500)
        } else if (error.message.includes('Password should be')) {
          toast.error('الباسورد ضعيف — استخدم 8 حروف وأرقام')
        } else {
          toast.error(error.message || 'فشل التسجيل')
        }
        return
      }

      if (data?.user) {
        await sendOtpAndShowScreen(data.user.id, email.trim(), password)
      } else {
        toast.error('فشل التسجيل — حاول تاني')
      }
    } catch {
      toast.error('مشكلة في الاتصال، جرب تاني')
    } finally {
      setLoading(false)
    }
  }

  // ===== إرسال OTP وعرض شاشة التحقق (عبر Supabase المدمج) =====
  async function sendOtpAndShowScreen(userId: string, emailAddr: string, pass: string) {
    pendingUserIdRef.current = userId
    pendingPassRef.current = pass
    setSentEmail(emailAddr)
    setOtpCode('')

    const { error } = await supabase.auth.signInWithOtp({
      email: emailAddr,
      options: { shouldCreateUser: false },
    })

    if (error) {
      console.warn('[sendOtp] Supabase OTP failed:', error.message)
      // fallback: auto-confirm وسجّل الدخول مباشر
      await autoConfirmAndLogin(userId, emailAddr, pass)
      return
    }

    toast.success('📧 تم إرسال كود التأكيد على إيميلك!')
    setMode('verify-otp')
    startResendCooldown()
  }

  function startResendCooldown() {
    setResendCooldown(60)
    const iv = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) { clearInterval(iv); return 0 }
        return prev - 1
      })
    }, 1000)
  }

  // ===== التحقق من OTP =====
  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault()
    if (otpCode.length !== 6) { toast.error('ادخل الكود المكون من 6 أرقام'); return }

    setLoading(true)
    try {
      // التحقق من الكود عبر Supabase مباشرة
      const { data: verifyData, error: verifyErr } = await supabase.auth.verifyOtp({
        email: sentEmail,
        token: otpCode,
        type: 'email',
      })

      if (verifyErr || !verifyData?.session) {
        toast.error('الكود غلط أو انتهت صلاحيته — اضغط "إعادة إرسال"')
        return
      }

      // تم التحقق وعندنا session جاهز
      const appUser = await syncWithBackend(verifyData.session.access_token)
      if (!appUser) return

      toast.success(`🎉 أهلاً ${appUser.name}! حسابك جاهز`)
      const dest = appUser.role === 'courier' ? '/courier/dashboard'
        : appUser.role === 'admin' ? '/admin-secret' : '/'
      navigate(dest, { replace: true })
    } catch {
      toast.error('مشكلة في الاتصال، جرب تاني')
    } finally {
      setLoading(false)
    }
  }

  // ===== Phone OTP: إرسال الكود =====
  async function handleSendPhoneOtp(e: React.FormEvent) {
    e.preventDefault()
    const cleaned = phoneNum.replace(/\D/g, '')
    if (!/^01[0-9]{9}$/.test(cleaned)) {
      toast.error('رقم التليفون غلط — مثال: 01012345678')
      return
    }
    const apiUrl = import.meta.env.VITE_API_URL || ''
    const hasRealBackend = apiUrl.startsWith('http') && !apiUrl.includes('localhost')
    if (!hasRealBackend) {
      toast.error('تسجيل الدخول برقم التليفون يحتاج الـ backend — استخدم الإيميل')
      return
    }
    if (!checkRateLimit(`phone-otp:${cleaned}`, 3)) {
      toast.error('حاولت كتير — انتظر دقيقة وجرب تاني')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API}/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleaned, purpose: 'login' }),
        signal: AbortSignal.timeout(8000),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'فشل إرسال الكود')
        return
      }
      toast.success('📱 تم إرسال كود التحقق!')
      setPhoneOtp('')
      setDevOtp(data.devOtp || '')
      setMode('phone-verify')
      startPhoneResendCooldown()
    } catch {
      toast.error('مشكلة في الاتصال، جرب تاني')
    } finally {
      setLoading(false)
    }
  }

  // ===== Phone OTP: التحقق من الكود وتسجيل الدخول =====
  async function handleVerifyPhoneOtp(e: React.FormEvent) {
    e.preventDefault()
    const cleaned = phoneNum.replace(/\D/g, '')
    if (phoneOtp.length !== 6) {
      toast.error('ادخل الكود المكون من 6 أرقام')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API}/auth/verify-phone-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleaned, otp: phoneOtp }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'الكود غلط أو انتهت صلاحيته')
        return
      }

      const roleMap: Record<string, AppUser['role']> = {
        CLIENT: 'client', COURIER: 'courier', ADMIN: 'admin',
      }
      const appUser: AppUser = {
        id: data.user.id,
        name: data.user.name,
        phone: data.user.phone,
        email: null,
        role: roleMap[data.user.role] || 'client',
        avatar: null,
        address: data.user.address || null,
        onboarded: true,
        courierStatus: data.user.courierStatus || null,
        courierId: data.user.courierId || null,
      }
      login(appUser, data.token)
      toast.success(`أهلاً ${appUser.name}! 👋`)
      const dest = appUser.role === 'courier'
        ? '/courier/dashboard'
        : appUser.role === 'admin' ? '/admin-secret' : '/'
      navigate(dest, { replace: true })
    } catch {
      toast.error('مشكلة في الاتصال، جرب تاني')
    } finally {
      setLoading(false)
    }
  }

  function startPhoneResendCooldown() {
    setPhoneResendCooldown(60)
    const iv = setInterval(() => {
      setPhoneResendCooldown(prev => {
        if (prev <= 1) { clearInterval(iv); return 0 }
        return prev - 1
      })
    }, 1000)
  }

  // ===== نسيت الباسورد =====
  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault()
    const emailErr = validateEmail(forgotEmail)
    if (emailErr) { toast.error(emailErr); return }

    if (!checkRateLimit(`forgot:${forgotEmail}`, 3)) {
      toast.error('حاولت كتير — انتظر دقيقة وجرب تاني')
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
      })
      if (error) {
        toast.error(error.message || 'فشل إرسال رابط الاسترداد')
        return
      }
      toast.success('📧 تم إرسال رابط إعادة الضبط — راجع إيميلك')
      setSentEmail(forgotEmail.trim())
      setMode('email-sent')
    } catch {
      toast.error('مشكلة في الاتصال')
    } finally {
      setLoading(false)
    }
  }

  // ===== شاشة تأكيد الإيميل المُرسل =====
  if (mode === 'email-sent') {
    async function resendConfirmation() {
      if (!sentEmail) return
      if (!checkRateLimit(`resend:${sentEmail}`, 2, 120_000)) {
        toast.error('انتظر دقيقتين قبل إعادة الإرسال')
        return
      }
      setLoading(true)
      try {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: sentEmail,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        })
        if (error) {
          toast.error(error.message || 'فشل إعادة الإرسال')
        } else {
          toast.success('📧 تم إرسال رابط جديد — راجع إيميلك')
        }
      } catch {
        toast.error('مشكلة في الاتصال')
      } finally {
        setLoading(false)
      }
    }

    return (
      <div className="min-h-[85vh] flex items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-6 text-center">
          <div className="w-24 h-24 bg-green-100 rounded-3xl flex items-center justify-center mx-auto shadow-xl shadow-green-100">
            <CheckCircle className="text-green-500" size={48} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-gray-900">راجع إيميلك! 📬</h1>
            <p className="text-gray-500 mt-2 text-sm leading-relaxed">
              بعتنالك رسالة تأكيد على
            </p>
            <p className="text-orange-600 font-bold mt-1 break-all" dir="ltr">{sentEmail}</p>
            <p className="text-gray-500 mt-2 text-sm">
              افتح الرابط في الرسالة عشان تفعّل حسابك وتبدأ
            </p>
          </div>
          <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 text-right">
            <p className="text-orange-700 text-sm font-bold mb-1">📌 لو مش لاقيها:</p>
            <ul className="text-orange-600 text-xs space-y-1 list-disc list-inside">
              <li>شوف مجلد الـ Spam أو Junk</li>
              <li>تأكد إن الإيميل مكتوب صح</li>
              <li>الرابط صالح لمدة ساعة فقط</li>
            </ul>
          </div>
          <button
            onClick={resendConfirmation}
            disabled={loading}
            className="w-full bg-orange-500 hover:bg-orange-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black py-3.5 rounded-2xl shadow-lg shadow-orange-200 transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 size={18} className="animate-spin" /> جاري الإرسال...</> : '📧 إعادة إرسال رابط التأكيد'}
          </button>
          <button
            onClick={() => { setMode('welcome'); setEmail(''); setPassword(''); setConfirmPass('') }}
            className="w-full flex items-center justify-center gap-1 text-gray-500 text-sm hover:text-gray-700 transition-colors"
          >
            <ArrowLeft size={14} /> رجوع للصفحة الرئيسية
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">

        {/* Logo */}
        <div className="text-center">
          <div className="w-20 h-20 bg-orange-500 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-xl shadow-orange-200">
            <Truck className="text-white" size={36} />
          </div>
          <h1 className="text-3xl font-black text-gray-900">مندوبك</h1>
          <p className="text-gray-500 mt-1">منصة التوصيل السريع</p>
        </div>

        {/* Welcome */}
        {mode === 'welcome' && (
          <div className="space-y-3">
            <button
              onClick={() => setMode('login')}
              className="w-full bg-orange-500 hover:bg-orange-600 text-white font-black text-lg py-4 rounded-2xl shadow-lg shadow-orange-200 transition-all active:scale-95"
            >
              دخول بالإيميل
            </button>
            <button
              onClick={() => { setPhoneNum(''); setMode('phone-otp') }}
              className="w-full bg-green-500 hover:bg-green-600 text-white font-black text-lg py-4 rounded-2xl shadow-lg shadow-green-200 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <Smartphone size={20} />
              دخول برقم الموبايل (OTP)
            </button>
            <div className="text-center text-gray-400 text-sm font-medium">أو سجّل حساب جديد</div>
            <button
              onClick={() => setMode('register-client')}
              className="w-full bg-blue-50 hover:bg-blue-100 border-2 border-blue-200 text-blue-700 font-bold text-lg py-4 rounded-2xl transition-all"
            >
              🛒 أنا عميل — بطلب توصيل
            </button>
            <button
              onClick={() => setMode('register-courier')}
              className="w-full bg-orange-50 hover:bg-orange-100 border-2 border-orange-200 text-orange-700 font-bold text-lg py-4 rounded-2xl transition-all"
            >
              🛵 أنا مندوب — بوصّل الطلبات
            </button>
          </div>
        )}

        {/* Login */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <h2 className="text-xl font-black text-center">تسجيل الدخول</h2>
            <Field icon={<Mail size={17} />} label="الإيميل">
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                dir="ltr"
                required
                className="input-field pr-10"
                autoComplete="email"
              />
            </Field>
            <Field
              icon={<Lock size={17} />}
              label="الباسورد"
              extra={
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            >
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="input-field pr-10 pl-10"
                autoComplete="current-password"
              />
            </Field>
            <SubmitBtn loading={loading} label="دخول →" />
            <button
              type="button"
              onClick={() => { setForgotEmail(email); setMode('forgot') }}
              className="w-full flex items-center justify-center gap-1 text-orange-500 text-sm font-semibold hover:text-orange-700 transition-colors"
            >
              <KeyRound size={14} /> نسيت كلمة السر؟
            </button>
            <BackBtn onClick={() => setMode('welcome')} />
          </form>
        )}

        {/* Register Client */}
        {mode === 'register-client' && (
          <form onSubmit={handleRegisterClient} className="space-y-4">
            <h2 className="text-xl font-black text-center">تسجيل عميل جديد</h2>
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-center">
              <span className="text-blue-700 text-sm font-bold">🛒 حساب عميل — اطلب توصيل ومشتريات</span>
            </div>
            <Field icon={<Mail size={17} />} label="الإيميل">
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                dir="ltr"
                required
                className="input-field pr-10"
                autoComplete="email"
              />
            </Field>
            <Field icon={<MapPin size={17} />} label="عنوانك (الافتراضي للطلبات)">
              <input
                type="text"
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="الحي، الشارع، رقم البيت..."
                required
                className="input-field pr-10"
                dir="rtl"
              />
            </Field>
            <Field
              icon={<Lock size={17} />}
              label="الباسورد (8 حروف على الأقل)"
              extra={
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            >
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="8 حروف على الأقل"
                required
                minLength={8}
                className="input-field pr-10 pl-10"
                autoComplete="new-password"
              />
            </Field>
            <Field
              icon={<Lock size={17} />}
              label="تأكيد الباسورد"
              extra={
                <button
                  type="button"
                  onClick={() => setShowPass2(!showPass2)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPass2 ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            >
              <input
                type={showPass2 ? 'text' : 'password'}
                value={confirmPass}
                onChange={e => setConfirmPass(e.target.value)}
                placeholder="••••••••"
                required
                className="input-field pr-10 pl-10"
                autoComplete="new-password"
              />
            </Field>
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-center">
              <span className="text-orange-700 text-xs">📧 هنبعتلك كود تأكيد 6 أرقام على إيميلك</span>
            </div>
            <SubmitBtn loading={loading} label="📨 تسجيل وإرسال الكود →" />
            <BackBtn onClick={() => setMode('welcome')} />
          </form>
        )}

        {/* Register Courier */}
        {mode === 'register-courier' && (
          <form onSubmit={handleRegisterCourier} className="space-y-4">
            <h2 className="text-xl font-black text-center">تسجيل مندوب جديد</h2>
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-center">
              <span className="text-orange-700 text-sm font-bold">🛵 بعد التسجيل هترفع صورة البطاقة عشان تبدأ</span>
            </div>
            <Field icon={<User size={17} />} label="الاسم الكامل">
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="محمد أحمد"
                required
                className="input-field pr-10"
                dir="rtl"
              />
            </Field>
            <Field icon={<Mail size={17} />} label="الإيميل">
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                dir="ltr"
                required
                className="input-field pr-10"
                autoComplete="email"
              />
            </Field>
            <Field icon={<MapPin size={17} />} label="عنوانك">
              <input
                type="text"
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="الحي، الشارع..."
                className="input-field pr-10"
                dir="rtl"
              />
            </Field>
            <Field
              icon={<Lock size={17} />}
              label="الباسورد (8 حروف على الأقل)"
              extra={
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            >
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="8 حروف على الأقل"
                required
                minLength={8}
                className="input-field pr-10 pl-10"
                autoComplete="new-password"
              />
            </Field>
            <Field
              icon={<Lock size={17} />}
              label="تأكيد الباسورد"
              extra={
                <button
                  type="button"
                  onClick={() => setShowPass2(!showPass2)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                >
                  {showPass2 ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            >
              <input
                type={showPass2 ? 'text' : 'password'}
                value={confirmPass}
                onChange={e => setConfirmPass(e.target.value)}
                placeholder="••••••••"
                required
                className="input-field pr-10 pl-10"
                autoComplete="new-password"
              />
            </Field>
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-center">
              <span className="text-orange-700 text-xs">📧 هنبعتلك كود تأكيد 6 أرقام على إيميلك</span>
            </div>
            <SubmitBtn loading={loading} label="📨 تسجيل وإرسال الكود →" />
            <BackBtn onClick={() => setMode('welcome')} />
          </form>
        )}

        {/* OTP Verification */}
        {mode === 'verify-otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div className="text-center">
              <div className="w-16 h-16 bg-orange-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <Mail className="text-orange-500" size={32} />
              </div>
              <h2 className="text-xl font-black">تأكيد الإيميل</h2>
              <p className="text-gray-500 text-sm mt-1">
                بعتنالك كود مكون من 6 أرقام على:
              </p>
              <p className="text-orange-600 font-bold text-sm" dir="ltr">{sentEmail}</p>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 text-center">
                ادخل الكود هنا
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={otpCode}
                onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                dir="ltr"
                className="w-full text-center text-4xl font-black tracking-[0.5em] py-4 border-2 border-gray-200 rounded-2xl focus:border-orange-400 focus:outline-none bg-gray-50 text-gray-800"
                autoFocus
                autoComplete="one-time-code"
              />
            </div>

            <SubmitBtn loading={loading} label="✅ تأكيد الحساب والدخول" />

            <div className="text-center">
              {resendCooldown > 0 ? (
                <p className="text-gray-400 text-sm">
                  إعادة الإرسال بعد {resendCooldown} ثانية
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (pendingUserIdRef.current && sentEmail && pendingPassRef.current) {
                      sendOtpAndShowScreen(pendingUserIdRef.current, sentEmail, pendingPassRef.current)
                    }
                  }}
                  className="text-orange-500 text-sm font-semibold hover:text-orange-700 transition-colors"
                >
                  📧 إعادة إرسال الكود
                </button>
              )}
            </div>

            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-center">
              <p className="text-blue-600 text-xs">
                💡 راجع صندوق الـ Spam لو مش لاقي الإيميل
              </p>
            </div>

            <BackBtn onClick={() => setMode('welcome')} />
          </form>
        )}

        {/* Forgot Password */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <h2 className="text-xl font-black text-center">استعادة كلمة السر</h2>
            <p className="text-gray-500 text-sm text-center">
              هنبعتلك رابط عشان تعيّن كلمة سر جديدة
            </p>
            <Field icon={<Mail size={17} />} label="الإيميل">
              <input
                type="email"
                value={forgotEmail}
                onChange={e => setForgotEmail(e.target.value)}
                placeholder="example@gmail.com"
                dir="ltr"
                required
                className="input-field pr-10"
                autoComplete="email"
              />
            </Field>
            <SubmitBtn loading={loading} label="📧 إرسال رابط الاسترداد →" />
            <BackBtn onClick={() => setMode('login')} />
          </form>
        )}

        {/* Phone OTP - Step 1: Enter Phone */}
        {mode === 'phone-otp' && (
          <form onSubmit={handleSendPhoneOtp} className="space-y-5">
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <Smartphone className="text-green-500" size={32} />
              </div>
              <h2 className="text-xl font-black">دخول برقم الموبايل</h2>
              <p className="text-gray-500 text-sm mt-1">هنبعتلك كود تحقق مكون من 6 أرقام</p>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 text-right">رقم الموبايل</label>
              <div className="flex gap-2">
                <span className="flex items-center px-3 py-3 bg-gray-100 border-2 border-gray-200 rounded-2xl text-gray-600 font-bold text-sm whitespace-nowrap">
                  +20
                </span>
                <input
                  type="tel"
                  value={phoneNum}
                  onChange={e => setPhoneNum(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="01012345678"
                  maxLength={11}
                  dir="ltr"
                  required
                  autoFocus
                  inputMode="numeric"
                  className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-2xl focus:border-green-400 focus:outline-none text-center font-mono text-lg bg-gray-50"
                />
              </div>
              <p className="text-xs text-gray-400 mt-1 text-right">مثال: 01012345678 (يجب أن يكون مسجل في التطبيق)</p>
            </div>

            <button
              type="submit"
              disabled={loading || phoneNum.replace(/\D/g, '').length < 11}
              className="w-full bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black text-lg py-4 rounded-2xl shadow-lg shadow-green-200 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              {loading
                ? <><Loader2 size={20} className="animate-spin" /> جاري الإرسال...</>
                : <><Smartphone size={20} /> ابعت كود التحقق →</>
              }
            </button>

            <BackBtn onClick={() => setMode('welcome')} />
          </form>
        )}

        {/* Phone OTP - Step 2: Enter OTP */}
        {mode === 'phone-verify' && (
          <form onSubmit={handleVerifyPhoneOtp} className="space-y-5">
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <CheckCircle className="text-green-500" size={32} />
              </div>
              <h2 className="text-xl font-black">ادخل كود التحقق</h2>
              <p className="text-gray-500 text-sm mt-1">
                بعتنا كود لـ{' '}
                <span className="font-bold text-green-600" dir="ltr">+20{phoneNum.replace(/\D/g, '')}</span>
              </p>
            </div>

            {/* Dev mode: show OTP */}
            {devOtp && (
              <div className="bg-yellow-50 border-2 border-yellow-300 rounded-2xl p-3 text-center">
                <p className="text-yellow-700 text-xs font-bold mb-1">🔧 وضع التطوير — الكود:</p>
                <p className="text-yellow-900 text-2xl font-black tracking-widest" dir="ltr">{devOtp}</p>
                <button
                  type="button"
                  onClick={() => setPhoneOtp(devOtp)}
                  className="mt-2 text-xs text-yellow-600 underline"
                >
                  انقر لملء الكود تلقائياً
                </button>
              </div>
            )}

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 text-center">
                الكود المكون من 6 أرقام
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={phoneOtp}
                onChange={e => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                dir="ltr"
                autoFocus
                autoComplete="one-time-code"
                className="w-full text-center text-4xl font-black tracking-[0.5em] py-4 border-2 border-gray-200 rounded-2xl focus:border-green-400 focus:outline-none bg-gray-50 text-gray-800"
              />
            </div>

            <button
              type="submit"
              disabled={loading || phoneOtp.length !== 6}
              className="w-full bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black text-lg py-4 rounded-2xl shadow-lg shadow-green-200 transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              {loading
                ? <><Loader2 size={20} className="animate-spin" /> جاري التحقق...</>
                : <><CheckCircle size={20} /> تأكيد الكود والدخول</>
              }
            </button>

            <div className="text-center">
              {phoneResendCooldown > 0 ? (
                <p className="text-gray-400 text-sm">إعادة الإرسال بعد {phoneResendCooldown} ثانية</p>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMode('phone-otp') }}
                  className="text-green-500 text-sm font-semibold hover:text-green-700 transition-colors"
                >
                  📱 إعادة إرسال الكود
                </button>
              )}
            </div>

            <BackBtn onClick={() => setMode('phone-otp')} />
          </form>
        )}

        <p className="text-center text-xs text-gray-400">
          بالتسجيل أنت موافق على شروط الاستخدام وسياسة الخصوصية
        </p>
      </div>
    </div>
  )
}

function Field({ icon, label, children, extra }: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
  extra?: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-sm font-bold text-gray-700 mb-1.5 text-right">{label}</label>
      <div className="relative">
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">{icon}</span>
        {children}
        {extra}
      </div>
    </div>
  )
}

function SubmitBtn({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full bg-orange-500 hover:bg-orange-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black text-lg py-4 rounded-2xl shadow-lg shadow-orange-200 transition-all active:scale-95 flex items-center justify-center gap-2"
    >
      {loading ? <><Loader2 size={20} className="animate-spin" /> جاري التحميل...</> : label}
    </button>
  )
}

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center justify-center gap-1 text-gray-500 text-sm hover:text-gray-700 transition-colors"
    >
      <ArrowLeft size={14} /> رجوع
    </button>
  )
}
