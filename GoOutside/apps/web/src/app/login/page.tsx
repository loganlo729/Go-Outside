
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "../../lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const supabase = getSupabaseClient();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (signInError) {
        throw signInError;
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to log in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (googleLoading || loading) return;

    setGoogleLoading(true);
    setError("");

    try {
      const { data, error: oauthError } =
        await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth/callback?next=/`,
          },
        });

      if (oauthError) throw oauthError;

      if (!data.url) {
        throw new Error(
          "Google authentication URL was not returned."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to log in with Google."
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <main className="login-page">
      {/* Left Panel - Authentication */}
      <section className="login-panel">
        <div className="login-container">
          {/* Header */}
          <header className="login-header">
            <p className="login-eyebrow">WELCOME BACK</p>

            <h1>Log in</h1>

            <p className="login-description">
              Your next adventure starts here.
            </p>
          </header>

          {/* Login Form */}
          <form
            onSubmit={handleSubmit}
            className="login-form"
          >
            <div className="form-field">
              <label htmlFor="email">
                Email address
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="password">
                Password
              </label>

              <div className="password-field">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <button
                type="button"
                className="forgot-password"
                disabled={loading || googleLoading}
                onClick={() =>
                  router.push("/forgot_password")
                }
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            {/* Primary Login Button */}
            <button
              type="submit"
              className="login-submit"
              disabled={loading || googleLoading}
            >
              {loading ? "Logging in..." : "Log in"}
            </button>

            {/* Divider */}
            <div className="login-divider">
              <span>or continue with</span>
            </div>

            {/* Google Authentication */}
            <button
              type="button"
              className="google-login"
              onClick={handleGoogleLogin}
              disabled={googleLoading || loading}
            >
              <svg
                className="google-logo"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.48-4.76 7.18l7.73 6C44.42 38.04 46.98 31.92 46.98 24.55z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.75-2.99-.75-4.59s.27-3.14.75-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>

              <span>
                {googleLoading
                  ? "Connecting to Google..."
                  : "Continue with Google"}
              </span>
            </button>

            {/* Account Creation */}
            <p className="signup-prompt">
              New to Go Outside?{" "}

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={() =>
                  router.push("/account_creation")
                }
              >
                Create an account
              </button>
            </p>
          </form>
        </div>
      </section>

      {/* Right Panel - Background Image */}
      <aside className="image-panel">
        <div className="image-content">
          <span className="image-eyebrow">
            EXPLORE. CONNECT. EXPERIENCE.
          </span>

          <h2>
            Life happens
            <br />
            outside.
          </h2>

          <p>
            Discover new places, find your people,
            and make every day an adventure.
          </p>
        </div>
      </aside>
    </main>
  );
}