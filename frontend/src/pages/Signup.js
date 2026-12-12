import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import api from "../api";
import AuthLayout from "../components/AuthLayout";

export default function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSignup = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await api.post("/auth/register", { name, email, password });

      login(res.data.token, res.data.user);
      navigate("/onboarding", { replace: true });
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.msg || "Signup failed! Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Start your calm routine"
      subtitle="Build lasting daily habits without overwhelm or burnout."
    >
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSignup} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="signup-name"
            className="block text-sm font-medium text-gray-700 dark:text-slate-200"
          >
            Name
          </label>
          <input
            id="signup-name"
            type="text"
            placeholder="Your name"
            required
            className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 w-full rounded-xl focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 outline-none text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-gray-700 dark:text-slate-200"
          >
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            placeholder="you@example.com"
            required
            className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 w-full rounded-xl focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 outline-none text-sm"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="block text-sm font-medium text-gray-700 dark:text-slate-200"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              placeholder="At least 6 characters"
              minLength={6}
              required
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 pr-11 w-full rounded-xl focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 outline-none text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
          className="w-full bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white px-4 py-3 rounded-xl font-semibold transition-colors disabled:opacity-60 shadow-sm"
        >
          {submitting ? "Creating account..." : "Sign Up"}
        </button>
      </form>

      <p className="text-center text-gray-600 dark:text-slate-400 text-sm">
        Already have an account?{" "}
        <Link
          to="/login"
          className="text-mint-green dark:text-mint-green-400 font-semibold hover:underline"
        >
          Log In
        </Link>
      </p>
    </AuthLayout>
  );
}
