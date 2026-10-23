import apiClient, { ApiError } from "@/lib/api-client";
import { setCookie, deleteCookie, getCookie } from "@/lib/cookies";
import {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  User,
  ApiResponse,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  ProfileUpdateRequest,
  UserSettings,
  UserSettingsUpdate,
  ChangePasswordRequest,
} from "@/types/auth";
import { normalizeAuthUser } from "@/lib/auth-user-normalize";
import { userSettingsRegionCountryVisibleWireKey } from "@/lib/user-settings-wire";

class AuthService {
  private readonly TOKEN_KEY = "auth_token";
  private readonly USER_KEY = "auth_user";
  private readonly TOKEN_EXPIRY_KEY = "auth_token_expiry";

  /**
   * Login user
   */
  async login(credentials: LoginRequest, locale: string = "fa"): Promise<LoginResponse> {
    // Drop any previous session so login is not sent with an expired Bearer token.
    this.clearAuth();

    const response = await apiClient<LoginResponse>(`/${locale}/v1/auth/login`, {
      method: "POST",
      body: JSON.stringify(credentials),
      disable401Redirect: true, // 401 = invalid credentials; let the form show the error instead of redirecting
    });

    if (response.success && response.data) {
      this.setToken(response.data.access_token, response.data.expires_in_minutes);
      this.setUser(response.data.user as User);
    }

    return response;
  }

  /**
   * Register new user
   */
  async register(data: RegisterRequest, locale: string = "fa"): Promise<RegisterResponse> {
    const response = await apiClient<RegisterResponse>(`/${locale}/v1/auth/register`, {
      method: "POST",
      body: JSON.stringify(data),
    });

    return response;
  }

  /**
   * Logout user
   */
  async logout(locale: string = "fa"): Promise<void> {
    try {
      // Avoid unnecessary API calls if there's no active session
      if (this.isAuthenticated()) {
        await apiClient(`/${locale}/v1/auth/logout`, {
          method: "POST",
          requiresAuth: true,
          disable401Redirect: true,
        });
      }
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      this.clearAuth();
    }
  }

  /**
   * Upload avatar for the current authenticated user.
   * POST /api/{lang}/v1/users/avatar
   */
  async uploadAvatar(locale: string, file: File): Promise<User | null> {
    const formData = new FormData();
    formData.append("avatar", file);
    const response = await apiClient<ApiResponse<User>>(`/${locale}/v1/users/avatar`, {
      method: "POST",
      body: formData,
      requiresAuth: true,
    });
    if (response.success && response.data) {
      const normalized = normalizeAuthUser(response.data as unknown as Record<string, unknown>);
      this.setUser(normalized);
      return normalized;
    }
    return null;
  }

  /**
   * Delete avatar for the current authenticated user.
   * DELETE /api/{lang}/v1/users/avatar
   */
  async deleteAvatar(locale: string): Promise<User | null> {
    const response = await apiClient<ApiResponse<User>>(`/${locale}/v1/users/avatar`, {
      method: "DELETE",
      requiresAuth: true,
    });
    if (response.success && response.data) {
      const normalized = normalizeAuthUser(response.data as unknown as Record<string, unknown>);
      this.setUser(normalized);
      return normalized;
    }
    return null;
  }

  /**
   * Update current user profile (partial; only send fields you change).
   * PUT /api/{lang}/v1/users/profile
   */
  async updateProfile(locale: string, data: ProfileUpdateRequest): Promise<User | null> {
    const response = await apiClient<ApiResponse<User>>(`/${locale}/v1/users/profile`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    if (response.success && response.data) {
      const normalized = normalizeAuthUser(response.data as unknown as Record<string, unknown>);
      this.setUser(normalized);
      return normalized;
    }
    return null;
  }

  /**
   * Get current user from API
   */
  async getCurrentUser(locale: string = "fa"): Promise<User | null> {
    const tokenAtStart = this.getToken();
    try {
      const response = await apiClient<ApiResponse<User>>(`/${locale}/v1/auth/me`, {
        method: "GET",
        requiresAuth: true,
        disable401Redirect: true,
      });

      if (response.success && response.data) {
        const normalized = normalizeAuthUser(response.data as unknown as Record<string, unknown>);
        this.setUser(normalized);
        return normalized;
      }

      return null;
    } catch (error: unknown) {
      console.error("Get current user error:", error);
      // Only clear when this request's token is still the active one. A newer login must not
      // be wiped by a stale /auth/me that started before login.
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        tokenAtStart &&
        this.getToken() === tokenAtStart
      ) {
        // #region agent log
        fetch('http://127.0.0.1:7765/ingest/116d828f-79e0-42a2-9e0e-045c335cc2b6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'fb5895'},body:JSON.stringify({sessionId:'fb5895',runId:'pre-fix',hypothesisId:'A,C',location:'auth.service.ts:getCurrentUser',message:'/me 401 clearing auth',data:{tokenAtStartLen:tokenAtStart.length,code:error.code,apiMessage:error.message},timestamp:Date.now()})}).catch(()=>{});
        // #endregion
        this.clearAuth();
      }
      return null;
    }
  }

  /**
   * Verify email using token
   */
  async verifyEmail(token: string, locale: string = "fa"): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/email/verify`, {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  /**
   * Resend verification email
   */
  async resendVerificationEmail(email: string, locale: string = "fa"): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/email/resend`, {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  /**
   * Forgot password
   */
  async forgotPassword(data: ForgotPasswordRequest, locale: string = "fa"): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/forgot-password`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  /**
   * Reset password
   */
  async resetPassword(data: ResetPasswordRequest, locale: string = "fa"): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/reset-password`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  /**
   * Get current user visibility settings. GET api/{lang}/v1/users/settings
   */
  async getSettings(locale: string = "fa"): Promise<UserSettings | null> {
    const response = await apiClient<ApiResponse<Record<string, unknown>>>(`/${locale}/v1/users/settings`, {
      method: "GET",
      requiresAuth: true,
    });
    if (response.success && response.data) {
      const raw = response.data;
      const wire = userSettingsRegionCountryVisibleWireKey();
      return {
        email_visible: Boolean(raw.email_visible),
        phone_visible: Boolean(raw.phone_visible),
        counterparty_visible: Boolean(raw.counterparty_visible),
        region_country_visible: Boolean(raw[wire]),
      };
    }
    return null;
  }

  /**
   * Update visibility settings. PUT api/{lang}/v1/users/settings
   */
  async updateSettings(locale: string, data: UserSettingsUpdate): Promise<UserSettings | null> {
    const body: Record<string, unknown> = { ...data };
    if (data.region_country_visible !== undefined) {
      delete body.region_country_visible;
      body[userSettingsRegionCountryVisibleWireKey()] = data.region_country_visible;
    }
    const response = await apiClient<ApiResponse<Record<string, unknown>>>(`/${locale}/v1/users/settings`, {
      method: "PUT",
      body: JSON.stringify(body),
      requiresAuth: true,
    });
    if (response.success && response.data) {
      const raw = response.data;
      const wire = userSettingsRegionCountryVisibleWireKey();
      return {
        email_visible: Boolean(raw.email_visible),
        phone_visible: Boolean(raw.phone_visible),
        counterparty_visible: Boolean(raw.counterparty_visible),
        region_country_visible: Boolean(raw[wire]),
      };
    }
    return null;
  }

  /**
   * Request 5-digit code sent to user's email for password change. POST api/{lang}/v1/auth/password/request-code
   */
  async requestPasswordChangeCode(locale: string = "fa"): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/password/request-code`, {
      method: "POST",
      requiresAuth: true,
    });
  }

  /**
   * Change password (authenticated) with current password, new password, and email code.
   * POST api/{lang}/v1/auth/password/change
   */
  async changePassword(locale: string, data: ChangePasswordRequest): Promise<ApiResponse> {
    return apiClient<ApiResponse>(`/${locale}/v1/auth/password/change`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  }

  /**
   * Token management
   */
  setToken(token: string, expiresInMinutes?: number): void {
    if (typeof window !== "undefined") {
      localStorage.setItem(this.TOKEN_KEY, token);
      setCookie(this.TOKEN_KEY, token, 7); // Set cookie for 7 days
      
      // Store token expiry time (default to 7 days if not provided)
      const expiryMinutes = expiresInMinutes || (7 * 24 * 60); // 7 days in minutes
      const expiryTime = Date.now() + (expiryMinutes * 60 * 1000);
      localStorage.setItem(this.TOKEN_EXPIRY_KEY, expiryTime.toString());
    }
  }

  getToken(): string | null {
    if (typeof window !== "undefined") {
      // Always return the token if we have one. Do not clear auth or return null when
      // expired — let the server reject with 401 so api-client can clear and redirect.
      // Otherwise requests would be sent without a token and trigger unnecessary logouts.
      const token = localStorage.getItem(this.TOKEN_KEY) || getCookie(this.TOKEN_KEY);
      return token || null;
    }
    return null;
  }

  /**
   * Check if the current token is expired
   */
  isTokenExpired(): boolean {
    if (typeof window !== "undefined") {
      const expiryTime = localStorage.getItem(this.TOKEN_EXPIRY_KEY);
      if (!expiryTime) {
        return false; // If no expiry time is set, assume token is valid
      }
      
      return Date.now() > parseInt(expiryTime, 10);
    }
    return false;
  }

  /**
   * Get token expiry time in milliseconds
   */
  getTokenExpiryTime(): number | null {
    if (typeof window !== "undefined") {
      const expiryTime = localStorage.getItem(this.TOKEN_EXPIRY_KEY);
      return expiryTime ? parseInt(expiryTime, 10) : null;
    }
    return null;
  }

  /**
   * User management
   */
  setUser(user: User): void {
    if (typeof window !== "undefined") {
      const normalized = normalizeAuthUser(user as unknown as Record<string, unknown>);
      localStorage.setItem(this.USER_KEY, JSON.stringify(normalized));
    }
  }

  getUser(): User | null {
    if (typeof window !== "undefined") {
      const raw = localStorage.getItem(this.USER_KEY);
      if (!raw) return null;
      try {
        return normalizeAuthUser(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Clear authentication data
   */
  clearAuth(): void {
    if (typeof window !== "undefined") {
      // #region agent log
      fetch('http://127.0.0.1:7765/ingest/116d828f-79e0-42a2-9e0e-045c335cc2b6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'fb5895'},body:JSON.stringify({sessionId:'fb5895',runId:'pre-fix',hypothesisId:'C,D',location:'auth.service.ts:clearAuth',message:'clearAuth called',data:{hadToken:!!localStorage.getItem(this.TOKEN_KEY),stack:(new Error()).stack?.split('\n').slice(0,6)},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
      localStorage.removeItem(this.TOKEN_EXPIRY_KEY);
      deleteCookie(this.TOKEN_KEY);
    }
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    const token = this.getToken();
    // Keep this aligned with edge middleware cookie checks; token validity is enforced by backend 401.
    return !!token;
  }
}

export const authService = new AuthService();
export default authService;
