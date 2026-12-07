import React, { useEffect, useState } from 'react';
import { AuthProvider } from './context/auth-context';
import { useAuth } from './context/use-auth';
import { LoginPage } from './pages/login/login-page';
import { AppShell } from './components/layout/app-shell';
import { UsersPage } from './pages/users/users-page';
import { SettingsPage } from './pages/settings/settings-page';
import { CustomersPage } from './pages/customers/customers-page';
import { ServicesPage } from './pages/services/services-page';
import { OrdersPage } from './pages/orders/orders-page';
import { ExpensesPage } from './pages/expenses/expenses-page';
import { DeliveryPage } from './pages/delivery/delivery-page';
import { PublicPickupPage } from './pages/delivery/public-pickup-page';
import { ReportsPage } from './pages/reports/reports-page';
import { PublicTrackingPage } from './pages/tracking/public-tracking-page';
import { reportsApi } from './services/reports';
import type { DashboardSummary, OverdueOrder } from './types/reports';
import {
  Activity,
  CheckCircle2,
  Loader2,
  TrendingUp,
  DollarSign,
  AlertTriangle,
  Package,
  CreditCard,
  RefreshCw,
} from 'lucide-react';

const DashboardView: React.FC<{ onNavigate: (tab: string) => void }> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [overdueOrders, setOverdueOrders] = useState<OverdueOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function loadMetrics() {
      try {
        const [sumData, ovData] = await Promise.all([
          reportsApi.getDashboardSummary(),
          reportsApi.getOverdueOrders().catch(() => []),
        ]);
        if (!ignore) {
          setSummary(sumData);
          setOverdueOrders(ovData);
        }
      } catch (err) {
        console.error('Failed to load dashboard metrics', err);
        if (!ignore) setLoadError(true);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }
    loadMetrics();
    return () => {
      ignore = true;
    };
  }, [retry]);

  if (!user) return null;
  const isOwner = user.role === 'OWNER';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-semibold text-teal-700">RINGKASAN OPERASIONAL</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Selamat datang, {user.full_name}</h1><p className="mt-1 text-sm text-slate-600">Pantau pekerjaan laundry Anda hari ini.</p></div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { setLoadError(false); setIsLoading(true); setRetry((value) => value + 1); }}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
          {['OWNER', 'CASHIER'].includes(user.role) && <button onClick={() => onNavigate('orders')} className="min-h-[44px] rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800">Lihat pesanan</button>}
        </div>
      </div>
      {loadError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Ringkasan belum dapat dimuat. <button className="font-semibold underline" onClick={() => { setLoadError(false); setIsLoading(true); setRetry((value) => value + 1); }}>Coba lagi</button></div>}
      {isLoading && <p role="status" className="text-sm text-slate-600">Memuat ringkasan...</p>}
      {!isLoading && summary && <>
      {/* Overdue Alert Banner if Any */}
      {overdueOrders.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-xs flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="text-sm font-bold">Peringatan: {overdueOrders.length} Pesanan Terlambat!</h4>
            <p className="text-xs text-amber-700 mt-0.5">
              Terdapat pesanan yang telah melampaui estimasi waktu selesai. Mohon segera diprioritaskan.
            </p>
          </div>
        </div>
      )}

      {/* Financial Metrics Grid (Owner Only) */}
      {isOwner && summary?.order_value_period !== undefined && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Kinerja Finansial Hari Ini
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Uang Masuk Diterima</span>
                <DollarSign className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="text-xl font-bold text-slate-900">
                Rp {(summary?.cash_received_period ?? 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Pembayaran sah hari ini</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Nilai Pesanan Baru</span>
                <Activity className="w-5 h-5 text-teal-600" />
              </div>
              <div className="text-xl font-bold text-slate-900">
                Rp {(summary?.order_value_period ?? 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Nilai bruto pesanan hari ini</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Pengeluaran</span>
                <CreditCard className="w-5 h-5 text-rose-600" />
              </div>
              <div className="text-xl font-bold text-slate-900">
                Rp {(summary?.expenses_period ?? 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Biaya operasional tercatat</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Selisih Kas Bersih</span>
                <TrendingUp className="w-5 h-5 text-teal-600" />
              </div>
              <div
                className={`text-xl font-bold ${
                  (summary?.simple_cash_difference ?? 0) >= 0 ? 'text-teal-700' : 'text-rose-700'
                }`}
              >
                Rp {(summary?.simple_cash_difference ?? 0).toLocaleString('id-ID')}
              </div>
                <p className="text-xs text-slate-500 mt-1">Uang Masuk - Pengeluaran</p>
            </div>
          </div>
          {summary?.outstanding_receivables !== undefined && summary?.outstanding_receivables !== null && (
            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 px-5 py-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                Piutang Belum Lunas (Aktif)
              </span>
              <span className="text-base font-bold text-amber-800 font-mono">
                Rp {(summary.outstanding_receivables ?? 0).toLocaleString('id-ID')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Operational Highlights Grid */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Operasional Hari Ini
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Pesanan Baru</span>
              <Package className="w-5 h-5 text-teal-600" />
            </div>
            <div className="text-xl font-bold text-slate-900">{summary?.orders_count_today ?? 0}</div>
            <p className="text-xs text-slate-500 mt-1">Pesanan diterima hari ini</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Sedang Diproses</span>
              <Activity className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-xl font-bold text-slate-900">{summary?.active_orders_count ?? 0}</div>
            <p className="text-xs text-slate-500 mt-1">Cuci, kering, setrika, packing</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Siap Diambil/Diantar</span>
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700">{summary?.ready_orders_count ?? 0}</div>
            <p className="text-xs text-slate-500 mt-1">Menunggu serah terima pelanggan</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Pesanan Terlambat</span>
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-xl font-bold text-amber-700">{summary?.overdue_orders_count ?? 0}</div>
            <p className="text-xs text-slate-500 mt-1">Melebihi estimasi selesai</p>
          </div>
        </div>
      </div>
      </>}
    </div>
  );
};


const AppContent: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');

  // Check if unauthenticated public customer tracking or pickup intake is requested
  const path = window.location.pathname;
  if (path.startsWith('/track/')) {
    const token = path.replace(/^\/track\//, '').split('/')[0];
    return <PublicTrackingPage token={token} />;
  }
  if (path === '/pickup') {
    return <PublicPickupPage />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 animate-spin text-teal-700 mb-4" />
        <p className="text-sm font-semibold text-slate-700">Memverifikasi sesi...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppShell activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {activeTab === 'orders' && <OrdersPage />}
      {activeTab === 'services' && <ServicesPage />}
      {activeTab === 'customers' && <CustomersPage />}
      {activeTab === 'users' && <UsersPage />}
      {activeTab === 'settings' && <SettingsPage />}
      {activeTab === 'delivery' && <DeliveryPage />}
      {activeTab === 'finance' && <ExpensesPage />}
      {activeTab === 'reports' && <ReportsPage />}
    </AppShell>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
