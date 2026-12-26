import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users
} from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  adminExportCertificateReviews,
  adminIssueReviewQrToken,
  adminListReviewQrTokens,
  adminRevokeReviewQrToken,
  adminUpsertTrekLeader,
  fetchPublicTrekLeaders
} from '../../lib/reviews.js';
import {
  DEFAULT_TREK_LEADERS,
  buildCertificateExcelCsv,
  buildCertificatesWorkbook
} from '../../lib/reviewCompliance.js';
import { triggerXlsxDownload } from '../../lib/xlsxExport.js';
import {
  BRAND_TAGLINE,
  QR_SCAN_INSTRUCTION,
  buildLeaderIdCardPdf,
  buildQrPngBlob,
  buildVerifiedQrPayload
} from '../../lib/idCardExport.js';
import AdminDialog from './AdminDialog.jsx';
import { Button, Field, Select, TextInput, toast } from './_shared.jsx';

const ORIGIN = 'https://antharikshatrekkers.com';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function VerifiedQrPreview({ url, size = 180 }) {
  const verified = useMemo(() => {
    if (!url) return null;
    try {
      return buildVerifiedQrPayload(url);
    } catch {
      return null;
    }
  }, [url]);

  if (!verified) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed border-cream/25 bg-cream/5 text-xs text-cream/50"
        style={{ width: size, height: size }}
      >
        Generate a QR token to preview
      </div>
    );
  }

  const { qr, verification } = verified;
  const quiet = 3;
  const total = qr.size + quiet * 2;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="rounded-lg bg-white p-2 shadow-lg">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${total} ${total}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label="Verified scannable review QR code"
        >
          <rect width={total} height={total} fill="#FFFFFF" />
          <g fill="#091529">
            {qr.modules.map((row, r) =>
              row.map((bit, c) =>
                bit === 1 ? (
                  <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} />
                ) : null
              )
            )}
          </g>
        </svg>
      </div>
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
        <CheckCircle2 size={11} aria-hidden /> Verified ISO 18004 v{verification.version} ({verification.size}×{verification.size})
      </span>
    </div>
  );
}

export default function ReviewQrAndExportPanel({ treks = [], canModerate = false }) {
  const { can } = useAdminControl();
  const canExportCertificates = Boolean(can?.('bookings.view') || can?.('reviews.moderate') || canModerate);

  const [leaders, setLeaders] = useState(DEFAULT_TREK_LEADERS);
  const [selectedLeaderId, setSelectedLeaderId] = useState(DEFAULT_TREK_LEADERS[0]?.id || '');
  const [tokenMode, setTokenMode] = useState('leader'); // 'leader' | 'campaign'
  const [campaignSlug, setCampaignSlug] = useState('');
  const [label, setLabel] = useState('');
  const [tokens, setTokens] = useState([]);
  const [tokenLoadError, setTokenLoadError] = useState(null);
  const [activeGeneratedUrl, setActiveGeneratedUrl] = useState('');
  const [activeLeaderName, setActiveLeaderName] = useState(DEFAULT_TREK_LEADERS[0]?.display_name || 'Manoj');
  const [rotateOldTokens, setRotateOldTokens] = useState(false);
  const [busy, setBusy] = useState(false);

  // Leader management modal
  const [leaderDialog, setLeaderDialog] = useState(false);
  const [newLeaderName, setNewLeaderName] = useState('');

  // Revoke confirmation modal
  const [revokeTarget, setRevokeTarget] = useState(null);

  // Certificate export state
  const [exportTrekId, setExportTrekId] = useState('all');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportCount, setExportCount] = useState(null);

  const loadData = useCallback(async () => {
    setTokenLoadError(null);
    try {
      const [lList, tList] = await Promise.all([
        fetchPublicTrekLeaders(),
        adminListReviewQrTokens().catch((e) => {
          setTokenLoadError(e?.message || 'Could not load existing QR registry (step 96 migration may still be pending).');
          return [];
        })
      ]);
      if (Array.isArray(lList) && lList.length) {
        setLeaders(lList);
        if (!lList.some((x) => x.id === selectedLeaderId)) {
          setSelectedLeaderId(lList[0].id);
          setActiveLeaderName(lList[0].display_name);
        }
      }
      setTokens(Array.isArray(tList) ? tList : []);
    } catch {
      // keep fallback defaults offline
    }
  }, [selectedLeaderId]);

  useEffect(() => { loadData(); }, [loadData]);

  const currentLeader = useMemo(
    () => leaders.find((l) => l.id === selectedLeaderId) || leaders[0] || DEFAULT_TREK_LEADERS[0],
    [leaders, selectedLeaderId]
  );

  async function handleGenerateQr() {
    if (!canModerate) return toast('Only authorized moderators can issue QR tokens.', 'error');
    setBusy(true);
    try {
      // Step 1: Issue new token WITHOUT revoking old active cards first,
      // so a QR matrix/export verification failure can never orphan existing printed cards.
      const res = await adminIssueReviewQrToken({
        leaderId: tokenMode === 'leader' ? currentLeader?.id : null,
        tokenType: tokenMode,
        campaignSlug: tokenMode === 'campaign' ? (campaignSlug.trim() || 'general-trek') : null,
        label: label.trim() || (tokenMode === 'leader' ? `${currentLeader?.display_name} ID Card` : 'Campaign QR'),
        revokeExisting: false
      });
      const signedToken = res?.token;
      if (!signedToken) throw new Error('Server did not return a signed QR token.');
      const url = `${ORIGIN}/review?${tokenMode === 'leader' ? 'leader' : 'qr'}=${encodeURIComponent(signedToken)}`;
      buildVerifiedQrPayload(url);

      // Step 2: Only after QR structure passes verification, revoke superseded leader tokens if opted in.
      let rotatedCount = 0;
      let revokeFailures = 0;
      if (rotateOldTokens && tokenMode === 'leader' && res?.id) {
        const olderActive = tokens.filter((t) => t.trek_leader_id === currentLeader?.id && t.token_type === 'leader' && t.is_active && !t.revoked_at && t.id !== res.id);
        for (const oldTok of olderActive) {
          try {
            await adminRevokeReviewQrToken(oldTok.id, 'Rotated after new QR verified');
            rotatedCount += 1;
          } catch {
            revokeFailures += 1;
          }
        }
      }

      setActiveGeneratedUrl(url);
      setActiveLeaderName(tokenMode === 'leader' ? (currentLeader?.display_name || 'Trek Leader') : (campaignSlug.trim() || 'All Treks'));
      if (revokeFailures > 0) {
        toast(`Verified QR generated, ${rotatedCount} prior token(s) revoked, ${revokeFailures} revocation(s) failed — review token list manually.`, 'error');
      } else {
        toast(rotatedCount > 0 ? `Verified QR generated and ${rotatedCount} prior token(s) revoked.` : 'Verified scannable QR generated.');
      }
      await loadData();
    } catch (err) {
      toast(err?.message || 'Could not issue QR token.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeToken() {
    if (!revokeTarget) return;
    setBusy(true);
    try {
      await adminRevokeReviewQrToken(revokeTarget.id, 'Revoked via Admin Review Management');
      toast('QR token revoked immediately.');
      setRevokeTarget(null);
      setActiveGeneratedUrl('');
      await loadData();
    } catch (err) {
      toast(err?.message || 'Could not revoke QR token.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddLeader(e) {
    e.preventDefault();
    if (!newLeaderName.trim()) return;
    setBusy(true);
    try {
      await adminUpsertTrekLeader({
        displayName: newLeaderName.trim(),
        isActive: true,
        displayOrder: (leaders.length + 1) * 10
      });
      toast(`Trek leader "${newLeaderName.trim()}" saved.`);
      setNewLeaderName('');
      setLeaderDialog(false);
      await loadData();
    } catch (err) {
      toast(err?.message || 'Could not save trek leader.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function downloadPng(mode) {
    if (!activeGeneratedUrl) return toast('Generate a QR token first before downloading.', 'error');
    try {
      const blob = await buildQrPngBlob({
        url: activeGeneratedUrl,
        leaderName: activeLeaderName,
        mode
      });
      const slug = activeLeaderName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadBlob(blob, mode === 'qr' ? `anthariksha-qr-${slug}.png` : `anthariksha-idcard-back-${slug}.png`);
    } catch (err) {
      toast(err?.message || 'Could not export PNG.', 'error');
    }
  }

  function downloadPdf() {
    if (!activeGeneratedUrl) return toast('Generate a QR token first before downloading PDF.', 'error');
    try {
      const blob = buildLeaderIdCardPdf({ url: activeGeneratedUrl, leaderName: activeLeaderName });
      const slug = activeLeaderName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      downloadBlob(blob, `anthariksha-idcard-back-${slug}.pdf`);
    } catch (err) {
      toast(err?.message || 'Could not export PDF.', 'error');
    }
  }

  async function handleCertificateExport(format = 'xlsx') {
    if (!canExportCertificates) return toast('Insufficient permission for certificate export.', 'error');
    setExportBusy(true);
    try {
      const rows = await adminExportCertificateReviews(exportTrekId === 'all' ? null : exportTrekId);
      setExportCount(rows.length);
      if (!rows.length) {
        toast('No certificate requests match the selected trek yet.', 'warning');
        return;
      }
      const suffix = exportTrekId === 'all' ? 'all-treks' : exportTrekId;
      const dateStr = new Date().toISOString().slice(0, 10);
      if (format === 'csv') {
        const csv = buildCertificateExcelCsv(rows);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        downloadBlob(blob, `anthariksha-certificates-${suffix}-${dateStr}.csv`);
        toast(`Exported ${rows.length} certificate record${rows.length === 1 ? '' : 's'} as CSV.`);
      } else {
        const workbook = buildCertificatesWorkbook(rows, { includeEmail: true });
        triggerXlsxDownload(workbook, `anthariksha-certificates-${suffix}-${dateStr}.xlsx`);
        toast(`Exported ${rows.length} certificate record${rows.length === 1 ? '' : 's'} as Excel (.xlsx).`);
      }
    } catch (err) {
      toast(err?.message || 'Certificate export failed.', 'error');
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Section 1: Trek Leader QR & ID Card Generator */}
      <section className="rounded-2xl border border-[#D4A843]/30 bg-[#091529]/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cream/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#E6C265]">
              <QrCode size={14} aria-hidden /> Admin-Only Security Issuance
            </div>
            <h3 className="mt-1 font-serif text-xl font-medium text-cream">Trek Leader QR &amp; ID Card Generator</h3>
            <p className="mt-1 text-xs text-cream/65 max-w-2xl">
              Generate signed, revocable review QR codes for individual trek leaders (read-only lock on /review) or campaign posters.
              QR verification passes ISO 18004 structural checks before PNG/PDF download is enabled.
            </p>
          </div>
          {canModerate && (
            <Button variant="ghost" onClick={() => setLeaderDialog(true)}>
              <Users size={14} aria-hidden /> Manage Leaders ({leaders.length})
            </Button>
          )}
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1.15fr_0.85fr] items-start">
          {/* Controls */}
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="QR Assignment Type">
                <Select
                  value={tokenMode}
                  onChange={(v) => {
                    setTokenMode(v);
                    setActiveGeneratedUrl('');
                  }}
                  options={[
                    { value: 'leader', label: 'Individual Trek Leader ID Card' },
                    { value: 'campaign', label: 'General / Campaign QR' }
                  ]}
                />
              </Field>

              {tokenMode === 'leader' ? (
                <Field label="Select Trek Leader">
                  <Select
                    value={currentLeader?.id || ''}
                    onChange={(v) => {
                      setSelectedLeaderId(v);
                      const found = leaders.find((x) => x.id === v);
                      if (found) setActiveLeaderName(found.display_name);
                      setActiveGeneratedUrl('');
                    }}
                    options={leaders.map((l) => ({ value: l.id, label: l.display_name }))}
                  />
                </Field>
              ) : (
                <Field label="Campaign Identifier">
                  <TextInput
                    value={campaignSlug}
                    onChange={setCampaignSlug}
                    placeholder="e.g. western-ghats-2027"
                    maxLength={60}
                  />
                </Field>
              )}
            </div>

            <Field label="Internal Label (optional)">
              <TextInput
                value={label}
                onChange={setLabel}
                placeholder="e.g. Manoj 2027 Batch Lanyard"
                maxLength={80}
              />
            </Field>

            {tokenMode === 'leader' && (
              <label className="flex items-center gap-2 text-xs text-cream/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rotateOldTokens}
                  onChange={(e) => setRotateOldTokens(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#D4A843]"
                />
                <span>Revoke previous active tokens for this leader only after new QR verification succeeds</span>
              </label>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button onClick={handleGenerateQr} loading={busy} disabled={!canModerate || busy}>
                <RefreshCw size={14} aria-hidden /> {activeGeneratedUrl ? 'Regenerate Signed QR' : 'Generate Scannable QR'}
              </Button>
              <Button variant="ghost" onClick={() => downloadPng('qr')} disabled={!activeGeneratedUrl}>
                <Download size={14} aria-hidden /> Download QR (.PNG)
              </Button>
              <Button variant="ghost" onClick={() => downloadPng('idcard')} disabled={!activeGeneratedUrl}>
                <Download size={14} aria-hidden /> Download ID Card (.PNG)
              </Button>
              <Button variant="ghost" onClick={downloadPdf} disabled={!activeGeneratedUrl}>
                <Printer size={14} aria-hidden /> Print-Ready Card (.PDF)
              </Button>
            </div>

            {activeGeneratedUrl && (
              <div className="rounded-xl border border-[#D4A843]/30 bg-black/30 p-3 text-xs">
                <div className="font-semibold text-[#E6C265] flex items-center gap-1.5">
                  <KeyRound size={12} aria-hidden /> Signed Verification Link (No secrets embedded)
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-cream/85 select-all">{activeGeneratedUrl}</div>
              </div>
            )}

            {/* Existing token registry */}
            <div className="pt-2">
              <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-cream/60 mb-2">
                Issued QR Registry ({tokens.length})
              </h4>
              {tokenLoadError && (
                <p role="alert" className="mb-2 text-xs text-amber-200">{tokenLoadError}</p>
              )}
              {tokens.length === 0 ? (
                <p className="text-xs text-cream/50">No tokens loaded yet. Generate a token above once SQL step 96 is installed.</p>
              ) : (
                <ul className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {tokens.map((t) => {
                    const leaderObj = leaders.find((l) => l.id === t.trek_leader_id);
                    const expired = t.expires_at ? new Date(t.expires_at).getTime() <= Date.now() : false;
                    const revoked = !t.is_active || Boolean(t.revoked_at) || expired;
                    return (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-cream">
                            {leaderObj ? leaderObj.display_name : t.campaign_slug || 'Campaign QR'}
                          </span>
                          {t.label && <span className="text-cream/55"> · {t.label}</span>}
                          <div className="text-[10px] text-cream/45">
                            Prefix: {t.token_prefix || 'tk'}… · Issued {t.created_at ? new Date(t.created_at).toLocaleDateString('en-IN') : ''}
                            {t.expires_at ? ` · Expires ${new Date(t.expires_at).toLocaleDateString('en-IN')}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.1em] ${
                              revoked ? 'border-red-400/30 text-red-300' : 'border-emerald-400/30 text-emerald-300'
                            }`}
                          >
                            {expired && !t.revoked_at ? 'Expired' : revoked ? 'Revoked' : 'Active'}
                          </span>
                          {!revoked && canModerate && (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(t)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/15"
                            >
                              <Trash2 size={11} aria-hidden /> Revoke
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Live Dark Navy & Gold ID-Card Back Preview */}
          <div className="flex justify-center">
            <div className="w-full max-w-[310px] rounded-2xl border-2 border-[#D4A843] bg-gradient-to-b from-[#091529] to-[#0E2242] p-5 text-center shadow-2xl">
              <div className="rounded-xl border border-[#D4A843]/35 p-4 flex flex-col items-center">
                <img
                  src="/images/logo.png"
                  alt="Anthariksha Trekkers logo"
                  className="h-14 w-14 rounded-full border-2 border-[#D4A843] object-cover bg-white"
                />
                <div className="mt-3 font-serif text-sm font-bold tracking-[0.14em] text-[#F7F1E1]">
                  ANTHARIKSHA TREKKERS
                </div>
                <div className="mt-0.5 font-serif text-[11px] italic text-[#E6C265]">
                  {BRAND_TAGLINE}
                </div>
                <div className="my-3 h-px w-24 bg-[#D4A843]/60" />
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4A843]">
                  {tokenMode === 'leader' ? 'Trek Leader' : 'Campaign Review'}
                </div>
                <div className="mt-0.5 font-serif text-xl font-bold text-white">
                  {activeLeaderName}
                </div>

                <div className="mt-4">
                  <VerifiedQrPreview url={activeGeneratedUrl} size={172} />
                </div>

                <div className="mt-4 text-xs font-bold text-[#E6C265]">
                  {QR_SCAN_INSTRUCTION}
                </div>
                <div className="mt-1 text-[10px] text-cream/65">
                  Verified Feedback · Rating &amp; Certificate Request
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Certificate Name & Email Excel Export */}
      <section className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
              <Award size={14} aria-hidden /> Certificate Data Export (Excel-Ready CSV)
            </div>
            <h3 className="mt-1 font-serif text-lg font-medium text-cream">Certificate Names &amp; Delivery Emails</h3>
            <p className="mt-1 text-xs text-cream/65 max-w-2xl">
              Exports Booking Reference, Trek Name, Batch/Date, exact Certificate Full Name, and Certificate Email submitted for the
              owner&apos;s manual Excel/Gmail certificate workflow. Automated emails remain disabled in this phase.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-200">
            <ShieldCheck size={12} aria-hidden /> Purpose-limited · Never public
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-72">
            <Field label="Filter export by trek">
              <Select
                value={exportTrekId}
                onChange={setExportTrekId}
                options={[{ value: 'all', label: 'All treks' }, ...treks.map((t) => ({ value: t.id, label: t.name }))]}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => handleCertificateExport('xlsx')} loading={exportBusy} disabled={!canExportCertificates || exportBusy}>
              <FileSpreadsheet size={14} aria-hidden /> Download Certificate Excel (.XLSX)
            </Button>
            <Button variant="ghost" onClick={() => handleCertificateExport('csv')} loading={exportBusy} disabled={!canExportCertificates || exportBusy}>
              <FileSpreadsheet size={14} aria-hidden /> Download CSV (.CSV)
            </Button>
          </div>
          {exportCount !== null && (
            <span className="text-xs text-cream/65 pb-2">Last export matched {exportCount} record(s).</span>
          )}
        </div>
      </section>

      {leaderDialog && (
        <AdminDialog title="Add / Configure Trek Leader" onCancel={() => setLeaderDialog(false)} maxWidthClass="max-w-md">
          <form onSubmit={handleAddLeader} className="space-y-4">
            <p className="text-xs text-cream/65">
              Preloaded leaders: Manoj, Harsh, Hari Krishna, Sunil, Devaraju. Add or re-enable an approved trek leader for both the public dropdown and QR issuance.
            </p>
            <Field label="Trek Leader Display Name">
              <TextInput value={newLeaderName} onChange={setNewLeaderName} placeholder="e.g. Kiran" maxLength={80} autoFocus />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setLeaderDialog(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" loading={busy} disabled={!newLeaderName.trim() || busy}>
                <Plus size={14} aria-hidden /> Save Leader
              </Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {revokeTarget && (
        <AdminDialog title="Revoke QR Code?" onCancel={() => setRevokeTarget(null)} maxWidthClass="max-w-md">
          <p className="text-xs text-cream/75 leading-relaxed">
            Printed cards carrying this QR token will immediately stop validating on <code>/review</code>. You can generate a replacement QR right afterwards.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRevokeTarget(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={handleRevokeToken} loading={busy}>Revoke QR Token</Button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
