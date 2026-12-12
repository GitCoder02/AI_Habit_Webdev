import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { authApi } from "../api";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await authApi.login({ email, password });
      login(res.data.token, res.data.user);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.msg || "Login failed! Please check your credentials."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome home 👋"
      subtitle="Pick up right where you left off — one small habit at a time."
    >
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      <form className="space-y-4" onSubmit={handleLogin}>
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-gray-700 dark:text-slate-200"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            placeholder="you@example.com"
            className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 w-full rounded-xl focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 outline-none text-sm"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-gray-700 dark:text-slate-200"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 pr-11 w-full rounded-xl focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 outline-none text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 p-1"
            >
              {showPassword ? <FaEyeSlash /> : <FaEye />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white p-3 rounded-xl font-semibold transition-colors disabled:opacity-60 shadow-sm"
        >
          {submitting ? "Logging In..." : "Log In"}
        </button>
      </form>

      <p className="text-center text-gray-600 dark:text-slate-400 text-sm">
        Don&apos;t have an account?{" "}
        <Link
          to="/signup"
          className="text-mint-green dark:text-mint-green-400 font-semibold hover:underline"
        >
          Sign Up
        </Link>
      </p>
    </AuthLayout>
  );
}
