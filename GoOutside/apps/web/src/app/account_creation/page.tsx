
"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "../../lib/supabase/client";

export default function SignUpPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [usernameAvailable, setUsernameAvailable] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const usernameCheckId = useRef(0);

  const supabase = getSupabaseClient();

  // Check whether a username already exists
  async function checkUsernameExists(
    username: string
  ): Promise<boolean> {
    const cleanUsername = username.trim().toLowerCase();

    const { data, error } = await supabase.rpc(
      "is_username_taken",
      {
        requested_username: cleanUsername,
      }
    );

    if (error) {
      console.error("Username availability check failed:", error);
      throw new Error(error.message);
    }

    return data === true;
  }

  // Check username when the user leaves the field
  async function handleCheck() {
    if (loading || googleLoading) return;

    const cleanUsername = username.trim().toLowerCase();
    const checkId = ++usernameCheckId.current;

    setUsernameAvailable(false);
    setUsernameError("");

    if (!cleanUsername) {
      setCheckingUsername(false);
      setUsernameError("Username is required.");
      return;
    }

    setCheckingUsername(true);

    try {
      const isTaken = await checkUsernameExists(cleanUsername);

      if (checkId !== usernameCheckId.current) return;

      if (isTaken) {
        setUsernameError("This username is already in use.");
      } else {
        setUsernameAvailable(true);
      }
    } catch (err) {
      if (checkId !== usernameCheckId.current) return;

      console.error("Username validation error:", err);
      setUsernameError("Could not check username availability.");
    } finally {
      if (checkId === usernameCheckId.current) {
        setCheckingUsername(false);
      }
    }
  }

  // Google authentication
  async function handleGoogleSignUp() {
    if (googleLoading || loading) return;

    setGoogleLoading(true);
    setError("");

    try {
      const { data, error } =
        await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth/callback?next=/complete-profile`,
          },
        });

      if (error) throw error;

      if (!data.url) {
        throw new Error(
          "Google authentication URL was not returned."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign up with Google."
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  // Account registration
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading || googleLoading) return;

    // Invalidate any pending username availability check
    usernameCheckId.current++;

    setLoading(true);
    setCheckingUsername(false);
    setError("");
    setUsernameError("");
    setUsernameAvailable(false);

    const cleanUsername = username.trim().toLowerCase();

    try {
      if (!cleanUsername) {
        setUsernameError("Username is required.");
        return;
      }

      const isTaken = await checkUsernameExists(cleanUsername);

      if (isTaken) {
        setUsernameError("This username is already taken.");
        return;
      }

      setUsernameAvailable(true);

      const { data, error: signUpError } =
        await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: cleanUsername,
            },
          },
        });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (!data.user) {
        setError("Account could not be created.");
        return;
      }

      router.push("/profile");
      router.refresh();
    } catch {
      setError(
        "Unable to complete registration. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="signup-page">

      {/* Left Panel - Account Creation */}
      <section className="signup-panel">
        <div className="signup-container">
          {/* Header */}
          <header className="signup-header">
            <p className="signup-eyebrow">GET STARTED</p>

            <h1>Create an account</h1>

            <p className="signup-description">
              Find your people. Explore new places.
            </p>
          </header>

          {/* Registration Form */}
          <form
            onSubmit={handleSubmit}
            className="signup-form"
          >

            {/* Email */}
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
                disabled={loading || googleLoading}
                required
              />
            </div>

            {/* Username */}
            <div className="form-field">
              <label htmlFor="username">
                Username
              </label>

              <div className="username-field">
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(event) => {
                    usernameCheckId.current++;

                    setUsername(event.target.value);
                    setUsernameError("");
                    setUsernameAvailable(false);
                    setCheckingUsername(false);
                  }}
                  onBlur={handleCheck}
                  placeholder="Choose a username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={loading || googleLoading}
                  aria-invalid={Boolean(usernameError)}
                  aria-describedby="username-status"
                  className={
                    usernameError
                      ? "input-error"
                      : usernameAvailable
                        ? "input-success"
                        : ""
                  }
                  required
                />

                {/* Availability Indicator */}
                {checkingUsername ? (
                  <span
                    className="username-spinner"
                    aria-hidden="true"
                  />
                ) : usernameAvailable ? (
                  <svg
                    className="username-check"
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                ) : null}
              </div>

              <div
                id="username-status"
                aria-live="polite"
              >
                {checkingUsername && (
                  <p className="username-status">
                    Checking username availability...
                  </p>
                )}

                {usernameAvailable && (
                  <p className="username-success">
                    Username is available.
                  </p>
                )}

                {usernameError && (
                  <p className="username-error">
                    {usernameError}
                  </p>
                )}
              </div>
            </div>

            {/* Password */}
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
                  placeholder="Create a password"
                  autoComplete="new-password"
                  disabled={loading || googleLoading}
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
            </div>

            {/* Registration Error */}
            {error && (
              <p className="signup-error" role="alert">
                {error}
              </p>
            )}

            {/* Create Account Button */}
            <button
              type="submit"
              className="signup-submit"
              disabled={loading || googleLoading}
            >
              {loading
                ? "Creating account..."
                : "Create account"}
            </button>

            {/* Divider */}
            <div className="signup-divider">
              <span>or continue with</span>
            </div>

            {/* Google Authentication */}
            <button
              type="button"
              className="google-signup"
              onClick={handleGoogleSignUp}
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

            {/* Existing Account */}
            <p className="login-prompt">
              Already have an account?{" "}

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={() => router.push("/login")}
              >
                Log in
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
            Adventure
            <br />
            starts here.
          </h2>

          <p>
            A world of new experiences and connections
            is waiting for you.
          </p>
        </div>
      </aside>
    </main>
  );
}
