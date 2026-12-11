import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Boxes,
  CheckCircle2,
  GitCompare,
  Handshake,
  Leaf,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDefaultAuthenticatedRoute, isAdmin } from '../utils/roleHelpers';
import { extractErrorMessage } from '../services/api';
import SystemBanner from '../components/common/SystemBanner';
import Footer from '../components/layout/Footer';

const BENEFITS = [
  {
    icon: TrendingUp,
    title: 'Recover Capital from Excess Stock',
    description:
      'Turn idle, overstocked, or near-expiry commercial inventory into working capital instead of holding dead warehouse space.',
  },
  {
    icon: PackageCheck,
    title: 'Source Raw Materials at Lower Cost',
    description:
      'Discover verified B2B surplus batches below standard wholesale pricing with transparent condition and expiry visibility.',
  },
  {
    icon: Handshake,
    title: 'One Account for Buying & Selling',
    description:
      'Operate as a buyer, seller, or both inside a single business profile without managing duplicate company accounts.',
  },
  {
    icon: Lock,
    title: 'Atomic Stock Reservations',
    description:
      'Stock is reserved only when a seller accepts an offer, protecting both parties against overselling and double-booking.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Register Your Business',
    description:
      'Create a business profile with your category, location, and trading capability (Buyer, Seller, or Both).',
  },
  {
    step: '02',
    title: 'List Surplus or Post Needs',
    description:
      'Sellers upload surplus lots with pricing and expiry dates; buyers post quantity, target price, and delivery requirements.',
  },
  {
    step: '03',
    title: 'Compare Matches & Send Offers',
    description:
      'Review transparent 0–100 rule-based match scores and send independent purchase requests to multiple sellers simultaneously.',
  },
  {
    step: '04',
    title: 'Confirm, Track & Complete',
    description:
      'Confirm accepted reservations before expiry, track split fulfillment orders, and rate completed B2B trades.',
  },
];

const FEATURES = [
  {
    icon: GitCompare,
    title: 'Multi-Seller Independent Requests',
    description:
      'Send requests to multiple suppliers for the same requirement. One seller declining never cancels your other active offers.',
  },
  {
    icon: Boxes,
    title: 'Split Fulfillment Across Suppliers',
    description:
      'Fulfill large procurement targets across multiple sellers—each supplier’s contribution and delivery stays independently tracked.',
  },
  {
    icon: BellRing,
    title: 'Real-Time Socket.IO Alerts',
    description:
      'Receive instant updates on accepted offers, counteroffers, reservation expirations, watchlist restocks, and order progress.',
  },
  {
    icon: MessageSquare,
    title: 'Private B2B Messaging',
    description:
      'Coordinate pickup logistics, packaging specifications, and batch questions directly with counterparties in isolated chat rooms.',
  },
  {
    icon: Sparkles,
    title: 'Optional AI Listing Assistance',
    description:
      'Improve product descriptions, summarize requirements, and get category suggestions via secure backend proxy routes.',
  },
  {
    icon: BarChart3,
    title: 'Analytics, Watchlist & Admin Oversight',
    description:
      'Monitor available vs. reserved stock, expiry and overstock alerts, trade trends, and post-completion business reviews.',
  },
];

const MATCHING_FACTORS = [
  { label: 'Product & Description Similarity', weight: '25 pts' },
  { label: 'Category Compatibility', weight: '15 pts' },
  { label: 'Available Unreserved Quantity', weight: '20 pts' },
  { label: 'Price vs. Target Budget', weight: '20 pts' },
  { label: 'Location & Distance Fit', weight: '10 pts' },
  { label: 'Product Condition', weight: '5 pts' },
  { label: 'Expiry Date Suitability', weight: '5 pts' },
];

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const workspaceRoute = getDefaultAuthenticatedRoute(user);
  const workspaceLabel = isAdmin(user) ? 'Admin Console' : 'Workspace';

  async function handleLogout() {
    try {
      await logout();
      setMobileMenuOpen(false);
      toast.success('Logged out successfully');
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to log out.'));
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Public Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-emerald-400">
              <Boxes className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-navy-900">SurplusSync</span>
              <span className="hidden text-xs font-medium text-slate-500 sm:block">
                B2B Surplus Exchange
              </span>
            </div>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#about" className="hover:text-navy-900">
              About
            </a>
            <a href="#how-it-works" className="hover:text-navy-900">
              How It Works
            </a>
            <a href="#features" className="hover:text-navy-900">
              Features
            </a>
            <a href="#matching" className="hover:text-navy-900">
              Matching
            </a>
            <a href="#sustainability" className="hover:text-navy-900">
              Sustainability
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {isAuthenticated ? (
              <>
                <Link
                  to={workspaceRoute}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  {workspaceLabel}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
              <a href="#about" onClick={() => setMobileMenuOpen(false)}>
                About SurplusSync
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                How It Works
              </a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)}>
                Features
              </a>
              <a href="#matching" onClick={() => setMobileMenuOpen(false)}>
                Intelligent Matching
              </a>
              <a href="#sustainability" onClick={() => setMobileMenuOpen(false)}>
                Sustainability
              </a>
              <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
                {isAuthenticated ? (
                  <>
                    <Link
                      to={workspaceRoute}
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-center font-semibold text-white"
                    >
                      {workspaceLabel}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-center font-semibold text-slate-700"
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="rounded-lg border border-slate-300 px-4 py-2 text-center font-semibold text-slate-700"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-center font-semibold text-white"
                    >
                      Get Started
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </header>

      {/* Live Backend Status Check */}
      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        <SystemBanner />
      </div>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="overflow-hidden rounded-2xl bg-navy-900 px-6 py-12 text-white shadow-lg sm:px-12 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Intelligent B2B Surplus Marketplace
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                Turn Surplus Inventory Into Business Opportunities.
              </h1>
              <p className="mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
                Discover surplus inventory, connect with businesses, and trade smarter with
                intelligent inventory matching.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-navy-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-700"
                >
                  Explore Marketplace
                </Link>
              </div>
            </div>

            {/* Platform Workflow Highlights */}
            <div className="rounded-xl border border-slate-700/80 bg-navy-950/70 p-6 lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Built for Real B2B Operations
              </p>
              <ul className="mt-4 space-y-3.5 text-sm text-slate-200">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Transparent 0–100 rule-based matching with partial split fulfillment</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Independent requests to multiple sellers with price counteroffers</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Atomic stock reservation with automatic expiry protection</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>HttpOnly cookie authentication and live Socket.IO notifications</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* About SurplusSync & Business Benefits */}
      <section id="about" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            About SurplusSync
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-slate-900 sm:text-3xl">
            Connecting Businesses With Unused Stock and Active Demand
          </h2>
          <p className="mt-2.5 text-sm text-slate-600 sm:text-base">
            Manufacturers, wholesalers, and distributors regularly accumulate excess raw
            materials, packaging, and finished goods. SurplusSync matches that available stock
            with verified businesses actively looking to buy.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              How It Works
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-slate-900 sm:text-3xl">
              From Excess Stock to Completed Trade in Four Clear Steps
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step) => (
              <div key={step.step} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-xs font-bold text-emerald-400">
                  {step.step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Features */}
      <section id="features" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            Platform Capabilities
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-slate-900 sm:text-3xl">
            Purpose-Built Tools for B2B Surplus Trading
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-emerald-400">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{feature.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{feature.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Intelligent Matching Explanation */}
      <section id="matching" className="scroll-mt-20 border-y border-slate-200 bg-white py-14">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              Transparent Rule-Based Matching
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-slate-900 sm:text-3xl">
              Explainable 0–100 Match Scores With Split-Fulfillment Planning
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base">
              SurplusSync evaluates every available listing using clear, deterministic business
              rules—never black-box guesswork. Buyers see the exact breakdown behind every score
              and get suggested multi-seller splits when one supplier cannot fulfill the entire
              quantity.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 lg:col-span-6">
            <h3 className="text-sm font-semibold text-slate-900">
              Scoring Breakdown (100 Points Total)
            </h3>
            <ul className="mt-3 divide-y divide-slate-200 text-sm">
              {MATCHING_FACTORS.map((factor) => (
                <li key={factor.label} className="flex items-center justify-between py-2.5">
                  <span className="text-slate-700">{factor.label}</span>
                  <span className="rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    {factor.weight}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Sustainability Section */}
      <section id="sustainability" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                Circular B2B Commerce
              </div>
              <h2 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
                Keep Usable Industrial &amp; Commercial Inventory Out of Landfills
              </h2>
              <p className="mt-2 text-sm text-slate-700 sm:text-base">
                By redirecting overstocked packaging, raw materials, and near-expiry supplies to
                businesses that need them right away, SurplusSync helps organizations cut
                preventable disposal and reduce duplicate manufacturing.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/register"
                className="rounded-lg bg-navy-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
              >
                Register Business
              </Link>
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

