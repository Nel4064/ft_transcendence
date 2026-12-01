import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import i18n from '../i18n'

export type User = {
  id: string
  username: string
  email: string
  avatarUrl?: string | null
  role: 'USER' | 'ADMIN'
  twoFactorEnabled?: boolean
  hasPassword?: boolean   // false for 42 OAuth accounts (no local password)
  displayName: string
  language: string
  bio?: string | null
}

type LoginResult =
  | User
  | {
    twoFactorRequired: boolean
    userId: string
  }

type AuthContextType = {
  user: User | null
  setUser: (user: User | null) => void
  loading: boolean
  login: (identifier: string, password: string) => Promise<LoginResult>
  authenticate2fa: (code: string, userId: string) => Promise<User>
  disable2fa: (password: string, code?: string) => Promise<void>
  logout: () => void
  apiFetch: (path: string, options?: RequestInit) => Promise<any>
}

const AuthContext = createContext<AuthContextType | null>(null)

const SUPPORTED_LANGS = ['en', 'fr', 'zh']

// Change default value to an empty string ''
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/+$/, '')

function normalizeApiPath(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`

  if (cleanPath === '/api' || cleanPath.startsWith('/api/')) {
    return cleanPath
  }

  return `/api${cleanPath}`
}

export async function apiFetch(
  path: string,
  options: RequestInit = {},
): Promise<any> {
  const token = localStorage.getItem('token') || localStorage.getItem('jwt_token')
  const url = `${API_BASE_URL}${normalizeApiPath(path)}`

  const headers = new Headers(options.headers)

  if (options.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(url, {
    ...options,
    headers,
  })

  const text = await response.text()
  let data: any = null

  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { message: text }
    }
  }

  // A token was sent but refused: the session expired (1h) or is invalid.
  // AuthProvider listens for this event, logs out and goes back to sign-in.
  // (Without a token, 401 is a normal answer: wrong password on the sign-in form.)
  if (response.status === 401 && token) {
    window.dispatchEvent(new Event('auth:expired'))
  }

  if (!response.ok) {
    const error: any = new Error(
      data?.message || `API request failed (${response.status})`
    )
    error.status = response.status
    error.data = data
    throw error
  }

  return data
}

function getAccessToken(data: any): string | null {
  const payload = data?.data ?? data

  return (
    payload?.access_token ??
    payload?.accessToken ??
    payload?.token ??
    payload?.access_token?.token ??
    null
  )
}

function getUser(data: any): User {
  return data?.user ?? data?.data?.user ?? data?.data ?? data
}

export function AuthProvider({
  children,
}: {
  children: ReactNode
}) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  async function applyPreferredLanguage(userData: User): Promise<User> {
    const serverLang = userData.language?.split('-')[0]?.toLowerCase()

    // 1. 已登录且服务端有语言偏好：以服务端为准，不同步覆盖数据库
    if (serverLang && SUPPORTED_LANGS.includes(serverLang)) {
      localStorage.setItem('i18nextLng', serverLang)
      if (i18n.language !== serverLang) {
        await i18n.changeLanguage(serverLang)
      }
      return userData
    }

    // 2. 服务端未设置语言时：若本地已有有效语种，应用并回填一次服务端
    const saved = localStorage.getItem('i18nextLng')?.split('-')[0]?.toLowerCase()
    if (saved && SUPPORTED_LANGS.includes(saved)) {
      if (i18n.language !== saved) {
        await i18n.changeLanguage(saved)
      }

      try {
        const updated = await apiFetch('/users/me', {
          method: 'PATCH',
          body: JSON.stringify({ language: saved.toUpperCase() }),
        })
        return getUser(updated)
      } catch {
        return userData
      }
    }

    return userData
  }

  useEffect(() => {
    let cancelled = false
    async function initializeAuth() {
      try {
        const params = new URLSearchParams(window.location.search)
        const urlToken = params.get('token')

        if (urlToken) {
          localStorage.setItem('token', urlToken)
          localStorage.setItem('jwt_token', urlToken)

          params.delete('token')
          const query = params.toString()

          window.history.replaceState(
            {},
            '',
            window.location.pathname +
            (query ? `?${query}` : '') +
            window.location.hash,
          )
        }

        const activeToken = localStorage.getItem('token') || localStorage.getItem('jwt_token')
        if (!activeToken) {
          return
        }

        const profile = await apiFetch('/users/me')
        const syncedUser = await applyPreferredLanguage(getUser(profile))

        if (!cancelled) {
          setUser(syncedUser)
        }
      } catch (error) {
        localStorage.removeItem('token')
        localStorage.removeItem('jwt_token')

        if (!cancelled) {
          setUser(null)
          console.error('Failed to load current user:', error)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void initializeAuth()

    return () => {
      cancelled = true
    }
  }, [])

  // Step 1: Standard account/password login
  async function login(
    identifier: string,
    password: string,
  ): Promise<LoginResult> {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    })

    const payload = data?.data ?? data

    if (
      payload?.requiresTwoFactor === true ||
      payload?.twoFactorRequired === true ||
      payload?.requiresTwoFactor === 'true'
    ) {
      if (!payload.userId) {
        throw new Error('2FA response did not contain userId')
      }

      return {
        twoFactorRequired: true,
        userId: String(payload.userId),
      }
    }

    const accessToken = getAccessToken(payload)

    if (!accessToken) {
      console.error('Unexpected login response:', data)
      throw new Error('Login response did not contain an access token')
    }

    localStorage.setItem('token', accessToken)
    localStorage.setItem('jwt_token', accessToken)

    try {
      const profile = await apiFetch('/users/me')
      const syncedUser = await applyPreferredLanguage(getUser(profile))

      setUser(syncedUser)
      return syncedUser
    } catch (error) {
      localStorage.removeItem('token')
      localStorage.removeItem('jwt_token')
      setUser(null)
      throw error
    }
  }

  // Step 2: Submit userId + code
  async function authenticate2fa(
    code: string,
    userId: string,
  ): Promise<User> {
    if (!userId) {
      throw new Error('Missing userId. Please log in again.')
    }

    const data = await apiFetch('/auth/2fa/authenticate', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        code,
      }),
    })

    const accessToken = getAccessToken(data)

    if (!accessToken) {
      console.error('Unexpected 2FA response:', data)
      throw new Error('2FA response did not contain an access token')
    }

    localStorage.setItem('token', accessToken)
    localStorage.setItem('jwt_token', accessToken)

    try {
      const profile = await apiFetch('/users/me')
      const syncedUser = await applyPreferredLanguage(getUser(profile))

      setUser(syncedUser)
      return syncedUser
    } catch (error) {
      localStorage.removeItem('token')
      localStorage.removeItem('jwt_token')
      setUser(null)
      throw error
    }
  }

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('jwt_token')
    localStorage.removeItem('temp_token')
    setUser(null)
  }

  // Session expired (see apiFetch): log out, then reload on the sign-in page with a message
  useEffect(() => {
    function handleExpired() {
      logout()
      // Stay on sign-in itself, and on the public deletion page opened from the email
      if (!['/signin', '/confirm-deletion'].includes(window.location.pathname)) {
        window.location.assign('/signin?expired=1')
      }
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Implement disable 2FA
  async function disable2fa(password: string, code?: string): Promise<void> {
    await apiFetch('/auth/2fa/turn-off', {
      method: 'POST',
      body: JSON.stringify({ password, code }),
    })

    if (user) {
      setUser({
        ...user,
        twoFactorEnabled: false,
      })
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        authenticate2fa,
        logout,
        apiFetch,
        disable2fa,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}