import {useEffect, useState, type FormEvent} from 'react';
import {ArrowRight, BarChart3, Clock, ShieldCheck, UtensilsCrossed} from 'lucide-react';
import {apiRequest, formatINR} from '../api';
import type {OverviewKpis} from '../types';

interface LandingPageProps {
  onExploreDashboard: () => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

function useCountUp(target: number, duration = 700): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!target) {
      setValue(0);
      return;
    }
    let start: number | null = null;
    let rafId = 0;
    const step = (ts: number) => {
      if (start === null) start = ts;
      const progress = Math.min(1, (ts - start) / duration);
      setValue(target * progress);
      if (progress < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);
  return value;
}

export function LandingPage({onExploreDashboard, onNotify}: LandingPageProps) {
  const [kpis, setKpis] = useState<OverviewKpis | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNote, setSentNote] = useState('');

  useEffect(() => {
    apiRequest<{kpis: OverviewKpis}>('/api/public/overview', null)
      .then((res) => setKpis(res.kpis))
      .catch(() => {});
  }, []);

  const animOrders = Math.round(useCountUp(kpis?.total_orders ?? 0));
  const animRev = Math.round(useCountUp(kpis?.total_revenue ?? 0));
  const animAvgDel = useCountUp(kpis?.avg_delivery_time ?? 0).toFixed(1);
  const animOnTime = useCountUp(kpis?.on_time_pct ?? 0).toFixed(1);

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiRequest<{message: string}>('/api/public/contact', null, {
        method: 'POST',
        body: JSON.stringify({name: contactName, email: contactEmail, message: contactMessage}),
      });
      setSentNote(res.message);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      onNotify(res.message, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send message', 'error');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B1120]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          <a href="#top" className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            FoodPulse AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#about" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#metrics" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Live Metrics
            </a>
            <a href="#contact" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <button
            type="button"
            onClick={onExploreDashboard}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-[1280px] px-6 pt-12 pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#F97316] mb-3">
                Smart Food Delivery Data Analysis · SQLite & Predictive ML
              </p>
              <h1
                className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.12] mb-5"
                style={{textWrap: 'balance'}}
              >
                Turn Every Food Order Into Clear Delivery & Revenue Intelligence
              </h1>
              <p className="text-base text-slate-300 leading-relaxed mb-8 max-w-xl">
                FoodPulse AI analyzes delivery durations, kitchen prep bottlenecks, customer purchase frequency, and
                dish-level revenue across Indian food menus—backed by live database CRUD, CSV batch pipelines, and
                explainable regression predictions.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onExploreDashboard}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-6 py-3 text-sm font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
                >
                  <span>Explore Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#capabilities"
                  className="inline-flex items-center rounded-lg border border-slate-700 px-5 py-3 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
                >
                  View Analytics Modules
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="glass-surface rounded-2xl overflow-hidden h-full">
                <img
                  src="/src/assets/images/hero_food_delivery_1797572954103.jpg"
                  alt="Curated Indian cuisine dishes including Masala Dosa, Biryani, and Paneer Butter Masala"
                  referrerPolicy="no-referrer"
                  className="w-full h-full min-h-[280px] object-cover"
                />
              </div>
            </div>
          </div>

          {/* Live Animated Statistics Row */}
          <div id="metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12 pt-8 border-t border-slate-800/80">
            <div className="glass-surface rounded-xl p-5">
              <p className="text-xs text-slate-400">Tracked Orders · Demo + Live</p>
              <p className="text-3xl font-bold font-mono-num text-white mt-2">{kpis ? animOrders : '—'}</p>
            </div>
            <div className="glass-surface rounded-xl p-5">
              <p className="text-xs text-slate-400">Gross Order Revenue</p>
              <p className="text-3xl font-bold font-mono-num text-[#F97316] mt-2">{kpis ? formatINR(animRev) : '—'}</p>
            </div>
            <div className="glass-surface rounded-xl p-5">
              <p className="text-xs text-slate-400">Mean Delivery Time</p>
              <p className="text-3xl font-bold font-mono-num text-white mt-2">{kpis ? `${animAvgDel} min` : '—'}</p>
            </div>
            <div className="glass-surface rounded-xl p-5">
              <p className="text-xs text-slate-400">On-Time SLA Attainment</p>
              <p className="text-3xl font-bold font-mono-num text-emerald-400 mt-2">{kpis ? `${animOnTime}%` : '—'}</p>
            </div>
          </div>
        </section>

        {/* About the Platform */}
        <section id="about" className="mx-auto max-w-[1280px] px-6 py-16 border-t border-slate-800/80">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <img
                src="/src/assets/images/dish_biryani_showcase_1797572954977.jpg"
                alt="Hyderabadi Dum Biryani studio showcase"
                referrerPolicy="no-referrer"
                className="rounded-xl w-full aspect-[4/3] object-cover border border-slate-800"
              />
              <img
                src="/src/assets/images/dish_dosa_showcase_1797572954037.jpg"
                alt="Golden Masala Dosa with sambar and chutney"
                referrerPolicy="no-referrer"
                className="rounded-xl w-full aspect-[4/3] object-cover border border-slate-800 mt-6"
              />
            </div>

            <div className="lg:col-span-7">
              <h2 className="text-2xl lg:text-3xl font-bold text-white mb-4">
                Built on Real Relational Data, Not Static Mockups
              </h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                Every metric across FoodPulse AI is computed dynamically from normalized SQLite tables spanning Users,
                Customers, Restaurants, Food Items, Orders, Order Items, Delivery Details, and Payments.
              </p>
              <p className="text-slate-400 leading-relaxed mb-6">
                Both the live interactive web platform and the bundled Python + Flask + Pandas + Scikit-learn source tree
                share the exact relational model, supporting 230+ seeded Indian food delivery orders and real-time CRUD.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800/80 text-sm">
                <div className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-[#F97316] mt-0.5 shrink-0" />
                  <span className="text-slate-300">40-min SLA delay tracking</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <UtensilsCrossed className="h-4 w-4 text-[#FB7185] mt-0.5 shrink-0" />
                  <span className="text-slate-300">16+ curated Indian menu items</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <BarChart3 className="h-4 w-4 text-[#8B5CF6] mt-0.5 shrink-0" />
                  <span className="text-slate-300">CSV import & filtered exports</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="capabilities" className="mx-auto max-w-[1280px] px-6 py-16 border-t border-slate-800/80">
          <div className="mb-8">
            <h2 className="text-2xl lg:text-3xl font-bold text-white mb-2">Analytics & Management Capabilities</h2>
            <p className="text-sm text-slate-400">
              Nine connected workspace modules synchronized with global date, restaurant, category, status, and payment filters.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="glass-surface rounded-xl p-6 md:col-span-2">
              <p className="text-xs font-medium text-[#F97316] mb-2">01. Live Order & Delivery Operations</p>
              <h3 className="text-lg font-semibold text-white mb-2">
                Full CRUD Order Lifecycle & Delivery SLA Diagnostics
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create, edit, search, and delete orders across Pending, Confirmed, Preparing, Out for Delivery, Delivered,
                and Cancelled states while monitoring fastest/slowest delivery distributions and delayed-order root causes.
              </p>
            </div>
            <div className="glass-surface rounded-xl p-6">
              <p className="text-xs font-medium text-[#8B5CF6] mb-2">02. Explainable ML</p>
              <h3 className="text-lg font-semibold text-white mb-2">Linear Regression ETA Predictor</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Trains directly on historical delivery distance, restaurant prep time, quantity, peak hours, and cross-zone routing.
              </p>
            </div>
            <div className="glass-surface rounded-xl p-6">
              <p className="text-xs font-medium text-[#FB7185] mb-2">03. Customer Behavior</p>
              <h3 className="text-lg font-semibold text-white mb-2">Segmentation & Order History</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Classifies VIP Champions, Loyal Repeat, and Occasional buyers with drill-down order histories.
              </p>
            </div>
            <div className="glass-surface rounded-xl p-6">
              <p className="text-xs font-medium text-emerald-400 mb-2">04. Menu & Revenue</p>
              <h3 className="text-lg font-semibold text-white mb-2">Top 10 Dishes & Financial Trends</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Tracks Biryani, Masala Dosa, Paneer Butter Masala, Pizza, and payment channels across daily/weekly/monthly windows.
              </p>
            </div>
            <div className="glass-surface rounded-xl p-6">
              <p className="text-xs font-medium text-sky-400 mb-2">05. Data Pipelines</p>
              <h3 className="text-lg font-semibold text-white mb-2">CSV Batch Upload & Reporting</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Validates uploaded CSV datasets into SQLite and exports filtered order, restaurant, and delivery CSV reports.
              </p>
            </div>
          </div>
        </section>

        {/* Contact Section */}
        <section id="contact" className="mx-auto max-w-[1280px] px-6 py-16 border-t border-slate-800/80">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <h2 className="text-2xl font-bold text-white mb-3">Contact & Deployment Support</h2>
              <p className="text-sm text-slate-400 leading-relaxed mb-4">
                Have questions about the Python Flask project structure, SQLite schema, or dataset integration? Send a note below.
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Protected admin console · Parameterized SQLite queries</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form onSubmit={handleContactSubmit} className="glass-surface rounded-xl p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Full Name</label>
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Message</label>
                  <textarea
                    rows={3}
                    required
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Ask about FoodPulse AI analytics or setup..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={sending}
                    className="rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {sending ? 'Sending...' : 'Send Message'}
                  </button>
                  {sentNote && <span className="text-xs text-emerald-400">{sentNote}</span>}
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        FoodPulse AI · Smart Food Delivery Data Analysis and Management System
      </footer>
    </div>
  );
}
