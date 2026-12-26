/**
 * Expense Register & Departure-Level Profitability Panels (Step 113).
 * Uses least-privilege finance.* RBAC and separation of duties (creator != approver).
 * Never confuses booking value with cash received; invents zero tax treatments.
 */
import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise, inrToPaise } from '../../lib/pricing.js';
import { validateExpenseInput, sanitizeCsvCell } from '../../lib/finance.js';
import { triggerCsvDownload } from '../../lib/spreadsheetImport.js';
import { sanitizeUserErrorMessage } from '../../lib/resilience.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { Button, toast } from '../editors/_shared.jsx';

const isMissing = (err) =>
  Boolean(err && (err.code === '42P01' || err.code === '42883' || err.code === 'PGRST202' || err.code === 'PGRST205' || /does not exist|could not find the (table|function)/i.test(err.message || '')));

export function ExpenseRegisterPanel() {
  const { user, roleKey, canMutate: canMutateFn } = useAdminControl();
  const canCreate = canMutateFn('finance', 'create') || roleKey === 'super_admin';
  const canApprove = canMutateFn('finance', 'approve') || roleKey === 'super_admin';
  const canExport = canMutateFn('finance', 'export') || roleKey === 'super_admin';

  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    category_id: '',
    description: '',
    amount_inr: '',
    expense_date: new Date().toISOString().slice(0, 10),
    departure_id: '',
    vendor_name: '',
    payment_status: 'pending',
    receipt_document_ref: '',
    is_allocated: false,
    approval_status: 'submitted',
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    setMissing(false);
    try {
      const [cRes, eRes, dRes] = await Promise.all([
        supabase.from('expense_categories').select('*').order('sort_order'),
        supabase.from('trek_expenses').select('*').order('expense_date', { ascending: false }).limit(200),
        supabase.from('trek_departures').select('id, trek_id, departure_date').order('departure_date', { ascending: false }).limit(100),
      ]);
      if (isMissing(cRes.error) || isMissing(eRes.error)) {
        setMissing(true);
        return;
      }
      if (cRes.error || eRes.error) {
        setError(sanitizeUserErrorMessage(cRes.error || eRes.error, 'Could not load expense register.'));
        return;
      }
      setCategories(cRes.data || []);
      setExpenses(eRes.data || []);
      setDepartures(dRes.data || []);
      if (!form.category_id && cRes.data?.[0]?.id) {
        setForm((p) => ({ ...p, category_id: cRes.data[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [form.category_id]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveExpense(e) {
    e.preventDefault();
    if (!canCreate || !supabase) return;
    const cat = categories.find((c) => c.id === form.category_id) || null;
    const dep = departures.find((d) => d.id === form.departure_id) || null;
    const payload = {
      category_id: form.category_id,
      description: form.description.trim(),
      amount_paise: inrToPaise(Number(form.amount_inr || 0)),
      expense_date: form.expense_date,
      trek_id: dep?.trek_id || null,
      departure_id: form.departure_id || null,
      vendor_name: form.vendor_name.trim() || null,
      payment_status: form.payment_status,
      receipt_document_ref: form.receipt_document_ref.trim() || null,
      is_allocated: Boolean(form.is_allocated),
      approval_status: form.approval_status,
    };
    const v = validateExpenseInput(payload, cat);
    if (!v.ok) {
      toast(v.errors[0], 'error');
      return;
    }
    setBusy(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('admin_upsert_expense', { p_payload: payload });
      if (rpcErr || !data?.ok) throw new Error(rpcErr?.message || 'Could not record expense.');
      toast(`Expense saved (${data.expense_ref}).`);
      setForm((p) => ({ ...p, description: '', amount_inr: '', vendor_name: '', receipt_document_ref: '' }));
      await load();
    } catch (err) {
      toast(sanitizeUserErrorMessage(err, 'Expense save failed.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function decide(exp, decision) {
    if (!canApprove || !supabase) return;
    let reason = null;
    if (decision === 'rejected') {
      reason = window.prompt('Rejection reason (required, min 3 chars):') || '';
      if (reason.trim().length < 3) return;
    }
    const { data, error: rpcErr } = await supabase.rpc('admin_decide_expense', {
      p_expense_id: exp.id,
      p_decision: decision,
      p_reason: reason,
    });
    if (rpcErr || !data?.ok) {
      toast(sanitizeUserErrorMessage(rpcErr, 'Expense decision failed.'), 'error');
      return;
    }
    toast(`Expense ${decision}.`);
    await load();
  }

  function exportCsv() {
    if (!canExport || !expenses.length) return;
    const cols = ['expense_ref', 'expense_date', 'trek_id', 'departure_id', 'description', 'amount_paise', 'payment_status', 'approval_status', 'vendor_name'];
    const lines = [cols.map(sanitizeCsvCell).join(',')];
    for (const row of expenses) lines.push(cols.map((c) => sanitizeCsvCell(row[c])).join(','));
    triggerCsvDownload(lines.join('\n'), `anthariksha-expenses-${new Date().toISOString().slice(0, 10)}.csv`);
    toast(`Exported ${expenses.length} expense row(s).`);
  }

  if (missing) {
    return (
      <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 text-xs text-amber-100 flex items-center gap-2">
        <AlertTriangle size={15} /> Expense register requires Staging migration Step 113 (`expense_categories`, `trek_expenses`).
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {error && <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-red-200">{error}</div>}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <span className="text-cream/60">Separation of duties: expense creators cannot approve their own records (audited super_admin override only).</span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={load} disabled={loading}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh</Button>
          <Button variant="ghost" onClick={exportCsv} disabled={!canExport || !expenses.length}><Download size={13} /> Export CSV</Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <form onSubmit={saveExpense} className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-cream">Record Expense</h3>
          <select value={form.category_id} onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream">
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}{c.requires_receipt ? ' (receipt ref required)' : ''}</option>)}
          </select>
          <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Expense description" className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" step="0.01" min="0.01" value={form.amount_inr} onChange={(e) => setForm((p) => ({ ...p, amount_inr: e.target.value }))} placeholder="Amount (INR)" className="h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
            <input type="date" value={form.expense_date} onChange={(e) => setForm((p) => ({ ...p, expense_date: e.target.value }))} className="h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
          </div>
          <select value={form.departure_id} onChange={(e) => setForm((p) => ({ ...p, departure_id: e.target.value }))} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream">
            <option value="">General / Unassigned departure</option>
            {departures.map((d) => <option key={d.id} value={d.id}>{d.trek_id} · {d.departure_date}</option>)}
          </select>
          <input value={form.vendor_name} onChange={(e) => setForm((p) => ({ ...p, vendor_name: e.target.value }))} placeholder="Vendor name (optional)" className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
          <input value={form.receipt_document_ref} onChange={(e) => setForm((p) => ({ ...p, receipt_document_ref: e.target.value }))} placeholder="Private receipt path (never public URL)" className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-cream/75">
              <input type="checkbox" checked={form.is_allocated} onChange={(e) => setForm((p) => ({ ...p, is_allocated: e.target.checked }))} />
              Allocated overhead
            </label>
            <select value={form.approval_status} onChange={(e) => setForm((p) => ({ ...p, approval_status: e.target.value }))} className="h-8 px-2 rounded bg-ink border border-cream/20 text-cream">
              <option value="submitted">Submit for approval</option>
              <option value="draft">Save draft</option>
            </select>
          </div>
          <Button type="submit" disabled={!canCreate || busy}>{busy ? 'Saving…' : 'Save Expense'}</Button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
          <h3 className="text-sm font-semibold text-cream">Expense Ledger ({expenses.length})</h3>
          {expenses.length === 0 ? (
            <p className="text-cream/55">No expenses recorded yet.</p>
          ) : (
            expenses.map((exp) => {
              const canDecide = canApprove && (exp.approval_status === 'submitted' || exp.approval_status === 'draft') && (exp.recorded_by !== user?.id || roleKey === 'super_admin');
              return (
                <div key={exp.id} className="border-t border-cream/10 py-2.5 flex flex-wrap justify-between gap-2 items-center">
                  <div>
                    <div className="text-cream font-medium">{exp.expense_ref} · {exp.description}</div>
                    <div className="text-cream/55">{exp.expense_date} · {formatPaise(exp.amount_paise)} · {exp.payment_status} · <span className="uppercase">{exp.approval_status}</span></div>
                  </div>
                  {canDecide && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => decide(exp, 'approved')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-moss/20 text-moss border border-moss/40"><CheckCircle2 size={12} /> Approve</button>
                      <button type="button" onClick={() => decide(exp, 'rejected')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-400/30"><XCircle size={12} /> Reject</button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function DepartureProfitabilityPanel() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [rows, setRows] = useState([]);
  const [formulaNote, setFormulaNote] = useState('');
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    setMissing(false);
    try {
      const { data, error: rpcErr } = await supabase.rpc('admin_departure_profitability', {
        p_from: fromDate || null,
        p_to: toDate || null,
        p_trek_id: null,
        p_departure_id: null,
      });
      if (isMissing(rpcErr)) {
        setMissing(true);
        return;
      }
      if (rpcErr || !data?.ok) {
        setError(sanitizeUserErrorMessage(rpcErr, 'Could not load departure profitability.'));
        return;
      }
      setRows(data.rows || []);
      setFormulaNote(data.formula_note || '');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  if (missing) {
    return (
      <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 text-xs text-amber-100 flex items-center gap-2">
        <AlertTriangle size={15} /> Departure profitability requires Staging migration Step 113 (`admin_departure_profitability`).
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block space-y-1"><span className="text-cream/55">From</span><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" /></label>
        <label className="block space-y-1"><span className="text-cream/55">To</span><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" /></label>
        <Button variant="ghost" onClick={load} disabled={loading}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh</Button>
      </div>
      {formulaNote && <p className="text-cream/55">{formulaNote}</p>}
      {error && <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-red-200">{error}</div>}
      <div className="overflow-x-auto rounded-2xl border border-cream/10 bg-cream/[0.03]">
        <table className="w-full text-left border-collapse">
          <thead className="border-b border-cream/10 text-[10.5px] uppercase tracking-[0.12em] text-cream/50">
            <tr>
              <th className="p-3">Departure</th>
              <th className="p-3">Pax</th>
              <th className="p-3">Quoted Value</th>
              <th className="p-3">Cash Collected</th>
              <th className="p-3">Refunds</th>
              <th className="p-3">Approved Exp.</th>
              <th className="p-3">Operating Contrib.</th>
              <th className="p-3">Net Cash Flow</th>
              <th className="p-3">Margin %</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={9} className="p-4 text-cream/55">No departures in selected period.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.departure_id} className="border-t border-cream/10">
                <td className="p-3 text-cream">{r.trek_name}<div className="text-cream/45">{r.departure_date}</div></td>
                <td className="p-3">{r.participants}</td>
                <td className="p-3">{formatPaise(r.gross_booking_value_paise)}</td>
                <td className="p-3 text-emerald-300">{formatPaise(r.collected_cash_paise)}</td>
                <td className="p-3">{formatPaise(r.refunds_paise)}</td>
                <td className="p-3">{formatPaise(Number(r.direct_expenses_paise) + Number(r.gateway_fees_paise) + Number(r.allocated_expenses_paise))}</td>
                <td className="p-3 font-semibold">{formatPaise(r.net_operating_contribution_paise)}</td>
                <td className="p-3">{formatPaise(r.net_cash_flow_paise)}</td>
                <td className="p-3">{r.profit_margin_pct != null ? `${r.profit_margin_pct}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
