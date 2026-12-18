import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Calendar, Download, RefreshCw, AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise } from '../../lib/pricing.js';
import { triggerCsvDownload } from '../../lib/spreadsheetImport.js';
import { REPORTS, fetchReport, exportReport, explainReportError, MISSING_TEXT } from '../../lib/operationsReports.js';
import { EditorShell, LiveBadge, Button, toast } from '../editors/_shared.jsx';

const REPORT_DEFS = REPORTS;

const isoDaysAgo = (days) => {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
};

function formatCellValue(key, val) {
  if (val == null || val === '') return '—';
  if (key.endsWith('_paise') && Number.isFinite(Number(val))) {
    return formatPaise(Number(val));
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export default function OperationsReportsView() {
  const [selectedReport, setSelectedReport] = useState('bookings_daily');
  const [fromDate, setFromDate] = useState(() => isoDaysAgo(30));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [allTime, setAllTime] = useState(false);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [source, setSource] = useState('');

  const activeDef = useMemo(
    () => REPORT_DEFS.find((r) => r.key === selectedReport) || REPORT_DEFS[0],
    [selectedReport]
  );

  const loadReport = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    setMigrationMissing(false);
    try {
      const pFrom = allTime || !fromDate ? null : fromDate;
      const pTo = allTime || !toDate ? null : toDate;
      // Server reports only: permission-checked, contact details masked (step 76), with the nine
      // step 62 reports as a fallback. No customer table is read from the browser.
      const res = await fetchReport(supabase, activeDef.key, pFrom, pTo, 500);
      setSource(res.source || '');
      if (res.missing) {
        setMigrationMissing(true);
        setError(MISSING_TEXT[res.missing]);
        setRows([]);
      } else if (res.error) {
        setError(explainReportError(res.error));
        setRows([]);
      } else {
        setRows(res.rows);
      }
    } catch (err) {
      setError(err?.message || 'Report query failed.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [activeDef, allTime, fromDate, toDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const columns = useMemo(() => {
    if (!rows.length) return [];
    const keySet = new Set();
    for (const r of rows.slice(0, 25)) {
      if (r && typeof r === 'object') {
        Object.keys(r).forEach((k) => keySet.add(k));
      }
    }
    return [...keySet];
  }, [rows]);

  // Exports go through admin_export_report: the server checks bookings.export / analytics.export
  // with MFA, masks contact details, neutralises spreadsheet formulas and writes an audit row.
  const handleExportCsv = async () => {
    if (!supabase || exporting) return;
    setExporting(true);
    try {
      const pFrom = allTime || !fromDate ? null : fromDate;
      const pTo = allTime || !toDate ? null : toDate;
      const res = await exportReport(supabase, activeDef.key, pFrom, pTo);
      if (res.missing) {
        toast(MISSING_TEXT[res.missing], 'warning');
        return;
      }
      if (res.error) {
        toast(explainReportError(res.error), 'error');
        return;
      }
      triggerCsvDownload(res.csv, res.filename);
      toast(`Exported ${res.rowCount} row(s). The export is recorded in the audit log.${res.truncated ? ' Limited to the first 5,000 rows; narrow the dates.' : ''}`, 'success');
    } finally {
      setExporting(false);
    }
  };

  return (
    <EditorShell
      title="Operations & Financial Reports"
      subtitle="Authoritative bookings, revenue, collections, departures, coupons, cancellations, Trek Lead & communication exports."
      action={
        <div className="flex items-center gap-2">
          <LiveBadge />
          <Button variant="ghost" onClick={loadReport} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Loading…' : 'Refresh'}</span>
          </Button>
          <Button onClick={handleExportCsv} disabled={!rows.length || exporting || source !== 'admin_operations_report'}>
            <Download size={14} />
            <span>{exporting ? 'Exporting…' : 'Export CSV'}</span>
          </Button>
        </div>
      }
    >
      {/* Report Selector Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {REPORT_DEFS.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setSelectedReport(r.key)}
            className={`px-3.5 py-2 rounded-full text-xs font-medium border transition-colors ${
              selectedReport === r.key
                ? 'bg-ember text-cream border-ember'
                : 'bg-white/[0.03] text-cream/75 border-cream/15 hover:border-cream/40'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Date Range Controls */}
      <div className="rounded-2xl border border-cream/10 bg-white/[0.03] p-4 mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-[11px] uppercase tracking-[0.14em] text-cream/50 mb-1">From Date</label>
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-cream/45" />
            <input
              type="date"
              value={fromDate}
              disabled={allTime}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 px-3 rounded-lg bg-ink/80 border border-cream/20 text-xs text-cream disabled:opacity-40"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] uppercase tracking-[0.14em] text-cream/50 mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            disabled={allTime}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 px-3 rounded-lg bg-ink/80 border border-cream/20 text-xs text-cream disabled:opacity-40"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setAllTime(false); setFromDate(isoDaysAgo(7)); setToDate(new Date().toISOString().slice(0, 10)); }}
            className="px-3 h-9 rounded-lg border border-cream/15 text-xs text-cream/80 hover:border-cream/40"
          >
            Last 7d
          </button>
          <button
            type="button"
            onClick={() => { setAllTime(false); setFromDate(isoDaysAgo(30)); setToDate(new Date().toISOString().slice(0, 10)); }}
            className="px-3 h-9 rounded-lg border border-cream/15 text-xs text-cream/80 hover:border-cream/40"
          >
            Last 30d
          </button>
          <button
            type="button"
            onClick={() => setAllTime((v) => !v)}
            className={`px-3 h-9 rounded-lg border text-xs ${
              allTime ? 'border-ember bg-ember/20 text-cream' : 'border-cream/15 text-cream/80 hover:border-cream/40'
            }`}
          >
            {allTime ? 'All Time (Active)' : 'All Time'}
          </button>
        </div>
        <div className="ml-auto text-xs text-cream/55">
          {rows.length} row(s) · {activeDef.group}
        </div>
      </div>

      {error && (
        <div
          className={`rounded-2xl border p-4 mb-6 text-sm flex items-start gap-3 ${
            migrationMissing
              ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
              : 'border-red-400/40 bg-red-500/10 text-red-200'
          }`}
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">{migrationMissing ? 'Database Migration Pending' : 'Report Error'}</div>
            <p className="text-xs opacity-90 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Results Table */}
      <div className="rounded-2xl border border-cream/10 bg-white/[0.02] overflow-hidden">
        {!loading && rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-cream/55 flex flex-col items-center gap-2">
            <BarChart3 size={24} className="text-cream/35" />
            <span>No records returned for {activeDef.label} in this period.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-cream/10 bg-white/[0.03] text-cream/60 uppercase tracking-wider text-[10px]">
                  {columns.map((col) => (
                    <th key={col} className="py-3 px-4 whitespace-nowrap font-semibold">
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-cream/10">
                {rows.map((r, idx) => (
                  <tr key={r?.id || idx} className="hover:bg-white/[0.03]">
                    {columns.map((col) => (
                      <td key={col} className="py-2.5 px-4 text-cream/85 whitespace-nowrap max-w-[260px] truncate">
                        {formatCellValue(col, r?.[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </EditorShell>
  );
}
