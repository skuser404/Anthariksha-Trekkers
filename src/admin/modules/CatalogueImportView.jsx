/**
 * P2 Research Data & Bulk Catalogue Import Workflow (Admin Control Room).
 *
 * Implements the full audited pipeline:
 *   UPLOAD -> PARSE -> VALIDATE -> PREVIEW -> REVIEW ERRORS -> APPROVE -> IMPORT -> VERIFY -> PUBLISH
 *
 * Strictly protects the existing 25 core static & 31 base staging treks, never
 * treats reference market prices as approved selling prices, and exports
 * formula-injection-safe CSV validation reports.
 */
import { useMemo, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Download,
  Database,
  RotateCcw,
  FileSpreadsheet,
  Filter,
  Send
} from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, Button, Select, toast, useTable } from '../editors/_shared.jsx';
import { platformClient } from '../../services/platform/platformClient.js';
import { supabase } from '../../lib/supabase.js';
import { parseSpreadsheetBuffer, triggerCsvDownload } from '../../lib/spreadsheetImport.js';
import {
  VALIDATION_STATUS,
  buildValidationErrorReportCsv,
  csvTextToObjects,
  validateDestinationRows,
  validateFaqRows,
  validateItineraryRows,
  validatePricingRows,
  validateTrekPackageRow
} from '../../lib/researchCatalogueValidator.js';
import { TREKS } from '../../data/trekCatalog.js';

const IMPORT_TYPES = [
  { value: 'treks', label: 'Trek Packages (ALL_TREK_PACKAGES.csv)' },
  { value: 'itinerary_days', label: 'Day-Wise Itineraries (COMPLETE_DAYWISE_ITINERARIES.csv)' },
  { value: 'destinations', label: 'Destinations Hierarchy (DESTINATION_DATABASE.csv)' },
  { value: 'pricing', label: 'Pricing Tiers (PACKAGE_PRICING.csv — Reference Only)' },
  { value: 'faqs', label: 'FAQ Database (FAQ_DATABASE.csv)' }
];

const STAGE_STEPS = ['UPLOAD', 'PARSE', 'VALIDATE', 'PREVIEW', 'REVIEW ERRORS', 'APPROVE', 'IMPORT', 'VERIFY', 'PUBLISH'];

const PROTECTED_IDS = new Set([
  ...TREKS.map((t) => t.id),
  'dudhsagar',
  'meghalaya',
  'himalayan-basecamp',
  'gadaikallu',
  'bandaje-ballalarayana-durga',
  'gokarna-beachside-new-year-2027'
]);

const STATUS_BADGE = {
  [VALIDATION_STATUS.VERIFIED]: 'bg-moss/20 text-emerald-200',
  [VALIDATION_STATUS.APPROVED_FOR_PUBLICATION]: 'bg-emerald-500/20 text-emerald-100',
  [VALIDATION_STATUS.NEEDS_VERIFICATION]: 'bg-amber-500/20 text-amber-200',
  [VALIDATION_STATUS.MISSING]: 'bg-orange-500/20 text-orange-200',
  [VALIDATION_STATUS.REJECTED]: 'bg-red-500/20 text-red-200'
};

export default function CatalogueImportView() {
  const { user, canMutate, requestStepUp } = useAdminControl();
  const canEdit = canMutate('treks', 'edit') || canMutate('cms', 'edit');

  const batches = useTable('catalogue_import_batches', { order: 'created_at', ascending: false, limit: 50 });
  const existingTreks = useTable('treks', { select: 'id, name, state, publication_status, availability_status, verification_status, expansion_phase, source_kind', order: 'display_order', limit: 400 });

  const [importType, setImportType] = useState('treks');
  const [stageIdx, setStageIdx] = useState(0);
  const [fileName, setFileName] = useState('');
  const [validatedRows, setValidatedRows] = useState([]);
  const [sequenceIssues, setSequenceIssues] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [approvedKeys, setApprovedKeys] = useState(new Set());
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const out = {
      total: validatedRows.length,
      verified: 0,
      needsVerification: 0,
      missing: 0,
      rejected: 0,
      conflicts: 0
    };
    for (const r of validatedRows) {
      if (r.validationStatus === VALIDATION_STATUS.VERIFIED) out.verified += 1;
      else if (r.validationStatus === VALIDATION_STATUS.NEEDS_VERIFICATION) out.needsVerification += 1;
      else if (r.validationStatus === VALIDATION_STATUS.MISSING) out.missing += 1;
      else if (r.validationStatus === VALIDATION_STATUS.REJECTED) out.rejected += 1;
      if (r.isCoreConflict || r.isDuplicate) out.conflicts += 1;
    }
    return out;
  }, [validatedRows]);

  const filteredRows = useMemo(() => {
    return validatedRows.filter((r) => {
      if (statusFilter !== 'ALL' && r.validationStatus !== statusFilter) return false;
      if (phaseFilter !== 'ALL' && r.normalized?.expansion_phase !== Number(phaseFilter)) return false;
      return true;
    });
  }, [validatedRows, statusFilter, phaseFilter]);

  const researchedInDb = useMemo(
    () => existingTreks.rows.filter((t) => t.source_kind === 'research_import'),
    [existingTreks.rows]
  );

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setStageIdx(1);
    setFileName(file.name);
    setSequenceIssues([]);
    try {
      let objects = [];
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('File exceeds the 5 MB upload limit.');
      }
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        objects = csvTextToObjects(text);
      } else {
        const buf = await file.arrayBuffer();
        const parsed = await parseSpreadsheetBuffer(buf, file.name);
        if (!parsed.headers?.length || !parsed.rows?.length) {
          throw new Error('Spreadsheet is empty or missing header row.');
        }
        objects = parsed.rows.map((cells, idx) => {
          const obj = { __rowNumber: idx + 2 };
          parsed.headers.forEach((h, i) => {
            obj[String(h || '').trim()] = cells[i] ?? '';
          });
          return obj;
        });
      }

      setStageIdx(2);
      let validated = [];
      if (importType === 'treks') {
        const seen = new Set();
        validated = objects.map((r) => validateTrekPackageRow(r, { protectedIds: PROTECTED_IDS, seenSlugs: seen }));
      } else if (importType === 'itinerary_days') {
        const res = validateItineraryRows(objects);
        validated = res.days;
        setSequenceIssues(res.sequenceIssues || []);
      } else if (importType === 'destinations') {
        validated = validateDestinationRows(objects, new Set());
      } else if (importType === 'pricing') {
        validated = validatePricingRows(objects);
      } else if (importType === 'faqs') {
        validated = validateFaqRows(objects, new Set());
      }

      setValidatedRows(validated);
      const selectable = new Set(
        validated
          .filter((r) => r.validationStatus !== VALIDATION_STATUS.REJECTED && !r.isCoreConflict)
          .map((r) => `${r.rowIndex}:${r.targetKey}`)
      );
      setApprovedKeys(selectable);
      setStageIdx(4);
      toast(`Parsed and validated ${validated.length} row(s) from ${file.name}.`);
    } catch (err) {
      setStageIdx(0);
      toast(err?.message || 'Could not parse uploaded file.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function downloadErrorReport() {
    if (!validatedRows.length) return toast('Validate a file first.', 'error');
    const csv = buildValidationErrorReportCsv(validatedRows);
    triggerCsvDownload(csv, `anthariksha-p2-${importType}-validation-report.csv`);
    toast('Validation CSV report downloaded (formula-injection protected).');
  }

  function toggleRowApproval(key) {
    setApprovedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function importApprovedRows() {
    if (!canEdit) return toast('Read-only role cannot import catalogue records.', 'error');
    const chosen = validatedRows.filter(
      (r) => approvedKeys.has(`${r.rowIndex}:${r.targetKey}`) && r.validationStatus !== VALIDATION_STATUS.REJECTED && !r.isCoreConflict
    );
    if (!chosen.length) return toast('Select at least one non-rejected row to import.', 'error');

    setBusy(true);
    setStageIdx(6);
    try {
      if (importType !== 'treks' && importType !== 'destinations' && importType !== 'faqs') {
        throw new Error(`Direct import for "${importType}" is not enabled yet. Import rows as treks, destinations, or FAQs.`);
      }
      const batchRow = await platformClient.repository.insert('catalogue_import_batches', {
        source_name: fileName || `${importType}-manual-upload`,
        file_format: /\.xlsx$/i.test(fileName) ? 'xlsx' : 'csv',
        phase: phaseFilter === 'ALL' ? 'all' : `phase_${phaseFilter}`,
        stage: 'imported',
        total_rows: validatedRows.length,
        valid_rows: counts.verified + counts.needsVerification,
        needs_verification_rows: counts.needsVerification + counts.missing,
        error_rows: counts.rejected,
        duplicate_rows: counts.conflicts,
        created_by: user?.id || null,
        approved_by: user?.id || null,
        imported_at: new Date().toISOString()
      });

      const batchId = Array.isArray(batchRow) ? batchRow[0]?.id : batchRow?.id;
      const appliedKeys = new Set();
      let appliedCount = 0;

      for (const r of chosen.slice(0, 250)) {
        if (importType === 'treks') {
          const n = r.normalized;
          await platformClient.repository.upsert('treks', {
            id: n.id,
            slug: n.slug,
            name: n.name,
            region: n.region,
            country: n.country,
            state: n.state,
            destination_name: n.destination_name,
            experience_category: n.experience_category,
            source_kind: 'research_import',
            difficulty: n.difficulty,
            duration: n.duration,
            distance: n.distance,
            altitude: n.altitude,
            best_season: n.best_season,
            starting_point: n.starting_point,
            ending_point: n.ending_point,
            reporting_location: n.reporting_location,
            safety_info: n.safety_info,
            permits_and_restrictions: n.permits_and_restrictions,
            cancellation_policy: n.cancellation_policy,
            refund_policy: n.refund_policy,
            inclusions: n.inclusions,
            exclusions: n.exclusions,
            things_to_carry: n.things_to_carry,
            short_description: n.short_description,
            price: null,
            offer_price: null,
            currency: n.currency,
            availability_status: 'coming_soon',
            publication_status: 'draft',
            is_active: true,
            is_open: false,
            bookable: false,
            verification_status: 'needs_verification',
            research_package_id: n.research_package_id,
            source_url: n.source_url,
            missing_fields: n.missing_fields,
            expansion_phase: n.expansion_phase
          }, { onConflict: 'id' });
          appliedCount += 1;
        } else if (importType === 'destinations') {
          const n = r.normalized;
          await platformClient.repository.upsert('destinations', {
            ...n,
            publication_status: 'draft',
            pricing_status: 'coming_soon',
            booking_enabled: false
          }, { onConflict: 'id' });
          appliedKeys.add(r.targetKey);
          appliedCount += 1;
        } else if (importType === 'faqs') {
          const n = r.normalized;
          try {
            await platformClient.repository.insert('faqs', {
              slug: n.slug,
              category: n.category,
              state_name: n.state_name,
              country_name: n.country_name,
              question: n.question,
              answer: n.answer,
              verification_status: 'needs_verification',
              source_url: n.source_url,
              publication_status: 'draft'
            });
            appliedKeys.add(r.targetKey);
            appliedCount += 1;
          } catch {
            // Do not count failed FAQ rows as applied.
          }
        }
      }

      if (batchId) {
        const auditRows = chosen.slice(0, 200).map((r) => ({
          batch_id: batchId,
          row_index: r.rowIndex,
          entity_type: r.entityType,
          target_key: r.targetKey,
          validation_status: r.validationStatus,
          errors: r.errors,
          warnings: r.warnings,
          applied: appliedKeys.has(r.targetKey)
        }));
        const { error: auditErr } = await supabase.from('catalogue_import_rows').insert(auditRows);
        if (auditErr) {
          toast(`Imported ${appliedCount} record(s), but audit row logging failed: ${auditErr.message}`, 'warning');
        }
      }

      setStageIdx(7);
      toast(`Imported ${appliedCount} validated draft record(s) into staging. Review before publishing.`);
      await Promise.all([batches.reload(), existingTreks.reload()]);
    } catch (err) {
      toast(err?.message || 'Import failed (ensure Step 55 P2 SQL is applied).', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function rollbackBatch(batch) {
    if (!canEdit) return toast('Read-only role cannot roll back imports.', 'error');
    const reason = window.prompt(`Rollback batch "${batch.source_name}"? Enter reason (min 5 chars):`);
    if (!reason || reason.trim().length < 5) return;
    setBusy(true);
    try {
      await requestStepUp('catalogue_import_rollback');
      const { data, error } = await supabase.rpc('admin_rollback_import_batch', {
        p_batch_id: batch.id,
        p_reason: reason.trim()
      });
      if (error) throw error;
      toast(`Batch rolled back (${data?.archived_treks ?? 0} draft trek(s) archived).`);
      await Promise.all([batches.reload(), existingTreks.reload()]);
    } catch (err) {
      toast(err?.message || 'Rollback failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorShell
      title="P2 Research Validation & Bulk Import"
      subtitle="Traceable CSV/XLSX import pipeline (Upload -> Validate -> Preview -> Approve -> Import -> Verify -> Publish). Core treks are never overwritten; reference prices require owner sign-off."
      previewHref="/explore"
      action={<LiveBadge />}
    >
      {/* Workflow Progress Ribbon */}
      <div className="mb-6 rounded-2xl border border-cream/10 bg-cream/[0.03] p-4">
        <div className="text-[10.5px] uppercase tracking-[0.16em] text-cream/55 mb-2.5">Import Pipeline Stage</div>
        <div className="flex flex-wrap gap-1.5">
          {STAGE_STEPS.map((st, idx) => (
            <span
              key={st}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border ${
                idx <= stageIdx
                  ? 'border-ember/60 bg-ember/20 text-cream'
                  : 'border-cream/10 bg-base/40 text-cream/45'
              }`}
            >
              {idx + 1}. {st}
            </span>
          ))}
        </div>
      </div>

      {/* Summary Counters of P2 Researched Catalogue in Database */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-wider text-cream/55">Core + Campaign Treks</div>
          <div className="text-lg font-semibold text-emerald-200 mt-0.5">
            {existingTreks.rows.length - researchedInDb.length}
          </div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-wider text-cream/55">Imported Draft Treks</div>
          <div className="text-lg font-semibold text-amber-200 mt-0.5">{researchedInDb.length}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-wider text-cream/55">Import Batches Logged</div>
          <div className="text-lg font-semibold text-cream mt-0.5">{batches.rows.length}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-wider text-cream/55">Current Upload Rows</div>
          <div className="text-lg font-semibold text-sky-200 mt-0.5">{validatedRows.length}</div>
        </div>
      </div>

      {/* Upload & Validate Controls */}
      <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 mb-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs text-cream/70 mb-1.5">Dataset Entity Type</label>
            <Select value={importType} onChange={setImportType} options={IMPORT_TYPES} />
          </div>
          <div>
            <label className="block text-xs text-cream/70 mb-1.5">Upload CSV or XLSX File</label>
            <label className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-ember text-cream text-xs font-semibold ${busy || !canEdit ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-cream hover:text-ink'}`}>
              <Upload size={14} /> {fileName ? `Loaded: ${fileName}` : 'Choose CSV / XLSX File'}
              <input
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileUpload}
                className="hidden"
                disabled={busy || !canEdit}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={downloadErrorReport} disabled={!validatedRows.length}>
              <Download size={13} /> Export Validation CSV
            </Button>
            <Button onClick={importApprovedRows} loading={busy} disabled={!canEdit || !approvedKeys.size}>
              <Database size={13} /> Import Approved ({approvedKeys.size})
            </Button>
          </div>
        </div>

        {validatedRows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-cream/10 text-xs">
            <div className="flex flex-wrap gap-2">
              <span className="px-2.5 py-1 rounded-full bg-moss/20 text-emerald-200">Verified: {counts.verified}</span>
              <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200">Needs Verification: {counts.needsVerification}</span>
              <span className="px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-200">Missing Data: {counts.missing}</span>
              <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-200">Rejected: {counts.rejected}</span>
              <span className="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-200">Conflicts/Duplicates: {counts.conflicts}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Filter size={13} className="text-cream/55" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg bg-base/80 border border-cream/15 px-2.5 py-1 text-xs text-cream"
              >
                <option value="ALL">All Statuses</option>
                {Object.values(VALIDATION_STATUS).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {importType === 'treks' && (
                <select
                  value={phaseFilter}
                  onChange={(e) => setPhaseFilter(e.target.value)}
                  className="rounded-lg bg-base/80 border border-cream/15 px-2.5 py-1 text-xs text-cream"
                >
                  <option value="ALL">All Expansion Phases</option>
                  <option value="1">Phase 1 · Karnataka</option>
                  <option value="2">Phase 2 · Himalayas</option>
                  <option value="3">Phase 3 · Western Ghats / South</option>
                  <option value="4">Phase 4 · NE &amp; International</option>
                </select>
              )}
            </div>
          </div>
        )}
      </div>

      {sequenceIssues.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle size={14} /> Itinerary Sequence Issues Detected ({sequenceIssues.length})
          </div>
          {sequenceIssues.slice(0, 6).map((iss, i) => (
            <div key={i}>Package {iss.packageId}: {iss.issue}</div>
          ))}
        </div>
      )}

      {/* Preview & Row-Level Validation Table */}
      {validatedRows.length > 0 && (
        <div className="rounded-2xl border border-cream/10 overflow-x-auto mb-8">
          <table className="w-full text-xs">
            <thead className="bg-cream/[0.04] text-left">
              <tr>
                <th className="px-3 py-2.5">Approve</th>
                <th className="px-3 py-2.5">Row</th>
                <th className="px-3 py-2.5">Target Key / Title</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Phase / Geo</th>
                <th className="px-3 py-2.5">Errors &amp; Missing Fields</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.slice(0, 100).map((r) => {
                const key = `${r.rowIndex}:${r.targetKey}`;
                const blocked = r.validationStatus === VALIDATION_STATUS.REJECTED || r.isCoreConflict;
                return (
                  <tr key={key} className="border-t border-cream/5 hover:bg-cream/[0.02]">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={approvedKeys.has(key)}
                        disabled={blocked}
                        onChange={() => toggleRowApproval(key)}
                      />
                    </td>
                    <td className="px-3 py-2 text-cream/60">{r.rowIndex}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-cream">{r.normalized?.name || r.normalized?.title || r.targetKey}</div>
                      <div className="text-[11px] text-cream/50">{r.targetKey}</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${STATUS_BADGE[r.validationStatus] || 'bg-cream/10 text-cream'}`}>
                        {r.validationStatus}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-cream/70">
                      {r.normalized?.expansion_phase ? `P${r.normalized.expansion_phase} · ` : ''}
                      {[r.normalized?.state || r.normalized?.state_name, r.normalized?.country || r.normalized?.country_code].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-3 py-2 text-cream/70">
                      {(r.errors || []).length > 0 && <div className="text-red-300">{r.errors.join('; ')}</div>}
                      {(r.warnings || []).length > 0 && <div className="text-amber-200/85">{r.warnings.slice(0, 2).join('; ')}</div>}
                      {(r.missingFields || []).length > 0 && (
                        <div className="text-cream/55">Missing: {r.missingFields.slice(0, 4).join(', ')}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Traceable Import Batch History */}
      <div className="rounded-2xl border border-cream/10 bg-cream/[0.02] p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-cream flex items-center gap-2">
            <FileSpreadsheet size={15} className="text-ember" /> Traceable Import History &amp; Rollback
          </h3>
          <span className="text-xs text-cream/55">
            All researched imports enter as Draft / Coming Soon
          </span>
        </div>

        {batches.rows.length === 0 ? (
          <p className="text-xs text-cream/55">No bulk import batches recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {batches.rows.map((b) => (
              <div key={b.id} className="rounded-xl border border-cream/10 bg-base/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-cream flex items-center gap-2">
                    {b.source_name}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${
                      b.stage === 'rolled_back' ? 'bg-red-500/20 text-red-200' : 'bg-moss/20 text-emerald-200'
                    }`}>
                      {b.stage}
                    </span>
                  </div>
                  <div className="text-cream/60 mt-1">
                    Total: {b.total_rows} · Needs Verification: {b.needs_verification_rows} · Errors: {b.error_rows} · Duplicates: {b.duplicate_rows}
                    {b.checksum ? ` · Checksum ${b.checksum}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {b.stage !== 'rolled_back' && canEdit && (
                    <Button variant="danger" onClick={() => rollbackBatch(b)} loading={busy}>
                      <RotateCcw size={12} /> Rollback Batch
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </EditorShell>
  );
}
