import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, GitBranch, Lock, ParkingSquare, ShieldCheck, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, extractApiError } from '../api/client';
import { useParkingStore } from '../store/useParkingStore';
import type { UserRole, VehicleType } from '../types/parking';

const VEHICLE_OPTIONS: VehicleType[] = [
  'Sedan',
  'SUV',
  'Pickup',
  'Electric Vehicle',
  'Motorcycle',
];

type AuthMode = 'login' | 'register' | 'setup-admin';

function homeRouteForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/reports';
  if (role === 'attendant') return '/gate';
  return '/slots';
}

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useParkingStore((s) => s.setSession);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [mode, setMode] = useState<AuthMode>('login');
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [heroLoaded, setHeroLoaded] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Sedan');
  const [plateNumber, setPlateNumber] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    authApi
      .getBootstrapStatus()
      .then((status) => {
        if (!active) return;
        setAdminClaimed(status.adminClaimed);
        setEnvAdminConfigured(status.envAdminConfigured);
        setCheckingBootstrap(false);
      })
      .catch(() => {
        if (active) setCheckingBootstrap(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleModeSwitch = (next: AuthMode) => {
    setMode(next);
    setErrorMessage('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (mode === 'login') {
      if (!password) {
        setErrorMessage('Please enter your password.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.login({ email: cleanEmail, password });
        setSession(res.token, res.user);
        pushToast('success', `Welcome, ${res.user.full_name}.`);
        navigate(homeRouteForRole(res.user.role));
      } catch (err) {
        setErrorMessage(extractApiError(err, 'Invalid email or password.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMessage('Full name must be at least 2 characters.');
        return;
      }
      if (password.length < 8) {
        setErrorMessage('Password must be at least 8 characters.');
        return;
      }
      if (plateNumber.trim() && !/^[A-Za-z0-9 -]{3,12}$/.test(plateNumber.trim())) {
        setErrorMessage('Plate number must be 3–12 alphanumeric characters.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await authApi.register({
          fullName: fullName.trim(),
          email: cleanEmail,
          password,
          phone: '',
          vehicleType,
          plateNumber: plateNumber.trim().toUpperCase(),
        });
        setSession(res.token, res.user);
        pushToast('success', 'Driver account created.');
        navigate('/slots');
      } catch (err) {
        setErrorMessage(extractApiError(err, 'Registration failed.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'setup-admin') {
      if (fullName.trim().length < 2) {
        setErrorMessage('Administrator name must be at least 2 characters.');
        return;
      }
      if (password.length < 8) {
        setErrorMessage('Password must be at least 8 characters.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.claimAdmin({
          fullName: fullName.trim(),
          email: cleanEmail,
          password,
        });
        setSession(res.token, res.user);
        setAdminClaimed(true);
        pushToast('success', 'Administrator account created.');
        navigate('/admin/reports');
      } catch (err) {
        setErrorMessage(extractApiError(err, 'Unable to initialize administrator account.'));
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 lg:px-10">
        <Link
          to="/login"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          ParkEase
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <Link to="/flowchart" className="hover:text-slate-900 transition-colors whitespace-nowrap">
            System Flowchart
          </Link>
        </nav>

        <Link
          to="/flowchart"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
          <span>View Flowchart</span>
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Left Hero Visual */}
          <div className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-white lg:col-span-7">
            <div className="relative h-64 sm:h-80 lg:h-full min-h-[340px]">
              {heroLoaded ? (
                <img
                  src="/src/assets/images/parking_facility_hero_1796273362201.jpg"
                  alt="Modern covered parking structure with numbered bays"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroLoaded(false)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-800">
                  <ParkingSquare className="h-14 w-14 text-slate-500" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/55 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6">
                <p className="text-xs font-medium text-blue-300">
                  Role-Based Access · Driver, Parking Attendant, Administrator
                </p>
                <h1 className="mt-2 max-w-xl font-display text-2xl font-bold leading-tight text-white sm:text-3xl [text-wrap:balance]">
                  PARKEASE: Faster, Clearer, and Organized Parking Management!
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Drivers reserve bays and view history · Attendants record gate check-in/out and issue receipts · Administrators manage slots, attendants, and income reports.
                </p>
              </div>
            </div>
          </div>

          {/* Right Auth Form */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('register')}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Driver Sign Up
                </button>
                {!checkingBootstrap && !adminClaimed && !envAdminConfigured && (
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('setup-admin')}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      mode === 'setup-admin'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-blue-700 hover:text-blue-900'
                    }`}
                  >
                    Admin Setup
                  </button>
                )}
              </div>

              <div className="mt-6">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {mode === 'login' && 'Sign in to ParkEase'}
                  {mode === 'register' && 'Driver Registration'}
                  {mode === 'setup-admin' && 'Initialize Administrator'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === 'login' &&
                    'Sign in as Driver, Parking Attendant, or Administrator.'}
                  {mode === 'register' &&
                    'Create a driver account to check slots and reserve parking.'}
                  {mode === 'setup-admin' &&
                    'Create the primary administrator login. Additional administrators can be added once signed in.'}
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {(mode === 'register' || mode === 'setup-admin') && (
                  <div>
                    <label htmlFor="fullName" className="block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@parkease.local"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                    Password {mode !== 'login' && '(min. 8 characters)'}
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {mode === 'register' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="vehicleType" className="block text-xs font-medium text-slate-700">
                        Vehicle Type
                      </label>
                      <select
                        id="vehicleType"
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                      >
                        {VEHICLE_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="plateNumber" className="block text-xs font-medium text-slate-700">
                        Plate Number
                      </label>
                      <input
                        id="plateNumber"
                        type="text"
                        value={plateNumber}
                        onChange={(e) => setPlateNumber(e.target.value)}
                        placeholder="ABC 1234"
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  {mode === 'login' && <Lock className="h-4 w-4" />}
                  {mode === 'register' && <UserPlus className="h-4 w-4" />}
                  {mode === 'setup-admin' && <ShieldCheck className="h-4 w-4" />}
                  <span>
                    {submitting
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign In'
                        : mode === 'register'
                          ? 'Register Driver'
                          : 'Claim Admin Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
