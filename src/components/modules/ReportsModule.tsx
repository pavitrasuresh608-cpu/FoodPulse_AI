import {useState, type ChangeEvent, type FormEvent} from 'react';
import {Download, FileSpreadsheet, Terminal, Upload} from 'lucide-react';
import {apiRequest, buildFilterQuery, downloadProtectedCsv} from '../../api';
import type {GlobalFilters} from '../../types';

const SAMPLE_CSV = `customer_name,restaurant_name,food_item,category,quantity,price,order_date,delivery_minutes,payment_method,status
Aarav Sharma,Dakshina Tiffin House,Masala Dosa,South Indian,2,130,2026-12-16,24,UPI,Delivered
Diya Nair,Nizam Spice Darbar,Biryani,Biryani & Rice,1,290,2026-12-16,35,Credit Card,Delivered`;

export function ReportsModule({
  token,
  filters,
  onDataMutated,
  onNotify,
}: {
  token: string;
  filters: GlobalFilters;
  onDataMutated: () => void;
  onNotify: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}) {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ok: boolean; text: string; errors?: string[]} | null>(null);

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      onNotify('Please select a valid .csv file.', 'error');
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!csvText.trim()) {
      onNotify('Select a CSV file before importing.', 'error');
      return;
    }
    setUploading(true);
    setResultMsg(null);
    try {
      const res = await apiRequest<{message: string; imported_count: number; errors: string[]}>(
        '/api/reports/upload-csv',
        token,
        {
          method: 'POST',
          body: JSON.stringify({csv_text: csvText}),
        },
      );
      setResultMsg({ok: true, text: res.message, errors: res.errors});
      onNotify(res.message, 'success');
      onDataMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CSV import failed';
      setResultMsg({ok: false, text: msg});
      onNotify(msg, 'error');
    } finally {
      setUploading(false);
    }
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'foodpulse_sample_import.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleExport(endpoint: string, filename: string) {
    try {
      await downloadProtectedCsv(`${endpoint}${buildFilterQuery(filters)}`, filename, token);
      onNotify(`Downloaded ${filename}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Data Import & Analytics Reports</h1>
        <p className="text-xs text-slate-400 mt-1">
          Validate and import CSV order batches into SQLite or export filtered performance reports
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-surface rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white">Import Orders CSV</h2>
            <button
              type="button"
              onClick={downloadSampleCsv}
              className="text-xs text-[#F97316] hover:underline cursor-pointer"
            >
              Download sample CSV
            </button>
          </div>
          <p className="text-xs text-slate-400 mb-4 leading-relaxed">
            Required columns: <code className="text-slate-200">customer_name, restaurant_name, food_item, quantity, price, order_date, delivery_minutes, payment_method, status</code>
          </p>

          <form onSubmit={handleUpload} className="space-y-4">
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-6 cursor-pointer hover:border-[#F97316]/60 transition-colors">
              <Upload className="h-6 w-6 text-[#F97316] mb-2" />
              <span className="text-xs font-medium text-white">
                {fileName ? `Selected: ${fileName}` : 'Choose .csv file to validate & import'}
              </span>
              <input type="file" accept=".csv" onChange={handleFileSelect} className="hidden" />
            </label>

            <button
              type="submit"
              disabled={uploading || !csvText}
              className="w-full rounded-lg bg-gradient-to-r from-[#F97316] to-[#FB7185] py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Validating & Importing...' : 'Validate & Import into SQLite'}
            </button>
          </form>

          {resultMsg && (
            <div
              className={`mt-4 rounded-lg border p-3 text-xs ${
                resultMsg.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <p>{resultMsg.text}</p>
              {resultMsg.errors && resultMsg.errors.length > 0 && (
                <ul className="mt-2 list-disc list-inside text-amber-300">
                  {resultMsg.errors.map((e, idx) => (
                    <li key={idx}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="glass-surface rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white mb-2">Export Analytics Reports</h2>
            <p className="text-xs text-slate-400 mb-5">
              All exports reflect your active global search and filter selections.
            </p>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleExport('/api/reports/export/orders', 'foodpulse_orders_export.csv')}
                className="w-full flex items-center justify-between rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3 text-left text-sm text-white hover:border-[#F97316] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#F97316]" />
                  <span>Export Filtered Orders CSV</span>
                </span>
                <Download className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => handleExport('/api/reports/export/restaurants', 'foodpulse_restaurant_performance.csv')}
                className="w-full flex items-center justify-between rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3 text-left text-sm text-white hover:border-[#8B5CF6] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#8B5CF6]" />
                  <span>Download Restaurant Performance Report</span>
                </span>
                <Download className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => handleExport('/api/reports/export/delivery', 'foodpulse_delivery_analysis.csv')}
                className="w-full flex items-center justify-between rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3 text-left text-sm text-white hover:border-emerald-400 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                  <span>Download Delivery Delay Analysis Report</span>
                </span>
                <Download className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800/80 text-xs text-slate-400 flex items-start gap-2.5">
            <Terminal className="h-4 w-4 text-[#F97316] mt-0.5 shrink-0" />
            <div>
              <p className="text-slate-200 font-medium">Local Python Flask Package Ready</p>
              <p className="mt-0.5">
                Full Flask + Pandas + NumPy + Scikit-learn source is bundled under <code className="text-slate-200">foodpulse_ai/</code>. Run <code className="text-slate-200">pip install -r requirements.txt && python app.py</code> in VS Code to launch at <code className="text-slate-200">http://127.0.0.1:5000/</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
