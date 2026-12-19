import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  Trash2,
} from 'lucide-react';
import { TABLE_STATUSES, TABLE_ZONES } from '../types/cafe';
import type { CafeTable, PublicBranding, TableStatus, TableZone } from '../types/cafe';
import { buildTableQrUrl, validateTableInput } from '../utils/cafeLogic';
import { Modal } from './Modal';

interface TablesQrViewProps {
  branding: PublicBranding;
  tables: CafeTable[];
  cafeId?: string;
  isCloudSynced?: boolean;
  onSaveTable: (
    data: Omit<CafeTable, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onUpdateStatus: (table: CafeTable, status: TableStatus) => Promise<void>;
  onDeleteTable: (tableId: string) => Promise<void>;
  onOpenTableMenu: (tableCode: string) => void;
  addModalOpen: boolean;
  onSetAddModalOpen: (open: boolean) => void;
}

const STATUS_LABEL: Record<TableStatus, string> = {
  available: 'Available',
  occupied: 'Occupied',
  reserved: 'Reserved',
};

const STATUS_TEXT_COLOR: Record<TableStatus, string> = {
  available: 'text-[#1F5E43]',
  occupied: 'text-[#B45309]',
  reserved: 'text-[#1D4ED8]',
};

function QrSvgDisplay({ url, size = 180 }: { url: string; size?: number }) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(url, {
      type: 'svg',
      width: size,
      margin: 1,
      color: { dark: '#1F1916', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [url, size]);

  if (!svgMarkup) {
    return (
      <div
        className="flex items-center justify-center bg-[#FAF7F2] text-xs text-[#665B53] rounded-lg border border-[#E6DDD0]"
        style={{ width: size, height: size }}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <div
      className="bg-white rounded-lg border border-[#E6DDD0] p-2 inline-flex items-center justify-center"
      style={{ width: size + 16, height: size + 16 }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

export function TablesQrView({
  branding,
  tables,
  cafeId,
  isCloudSynced = false,
  onSaveTable,
  onUpdateStatus,
  onDeleteTable,
  onOpenTableMenu,
  addModalOpen,
  onSetAddModalOpen,
}: TablesQrViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'all' | TableZone>('all');
  const [qrModalTable, setQrModalTable] = useState<CafeTable | null>(null);
  const [printAllOpen, setPrintAllOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CafeTable | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [zone, setZone] = useState<TableZone>('Main Hall');
  const [capacity, setCapacity] = useState('4');
  const [status, setStatus] = useState<TableStatus>('available');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://yourcafe.in';

  const filteredTables = tables.filter((t) =>
    zoneFilter === 'all' ? true : t.zone === zoneFilter
  );

  const handleCopyLink = async (tableCode: string) => {
    const url = buildTableQrUrl(origin, tableCode, isCloudSynced ? cafeId : undefined);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(tableCode);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const handleDownloadPng = async (table: CafeTable) => {
    const url = buildTableQrUrl(origin, table.code, isCloudSynced ? cafeId : undefined);
    const canvas = document.createElement('canvas');
    const cardW = 720;
    const cardH = 960;
    canvas.width = cardW;
    canvas.height = cardH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, cardW, cardH);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(28, 28, cardW - 56, cardH - 56);
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, cardW - 56, cardH - 56);

    ctx.fillStyle = '#1F1916';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(branding.cafeName || 'Cafe Menu', cardW / 2, 118);

    ctx.fillStyle = '#665B53';
    ctx.font = '22px sans-serif';
    ctx.fillText('Scan to view fresh menu & order', cardW / 2, 162);

    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, url, {
      width: 440,
      margin: 2,
      color: { dark: '#1F1916', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    });
    ctx.drawImage(qrCanvas, (cardW - 440) / 2, 220, 440, 440);

    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 58px monospace';
    ctx.fillText(table.code, cardW / 2, 745);

    ctx.fillStyle = '#1F1916';
    ctx.font = '600 28px sans-serif';
    ctx.fillText(table.name, cardW / 2, 795);

    ctx.fillStyle = '#665B53';
    ctx.font = '20px sans-serif';
    ctx.fillText(`${table.zone} · Seats ${table.capacity}`, cardW / 2, 838);

    if (branding.fssaiId) {
      ctx.font = '18px monospace';
      ctx.fillText(`FSSAI: ${branding.fssaiId}`, cardW / 2, 886);
    }

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${branding.cafeName.replace(/\s+/g, '-')}-QR-${table.code}.png`;
    link.click();
  };

  const handleDownloadSvg = async (table: CafeTable) => {
    const url = buildTableQrUrl(origin, table.code, isCloudSynced ? cafeId : undefined);
    const svg = await QRCode.toString(url, {
      type: 'svg',
      width: 512,
      margin: 2,
      color: { dark: '#1F1916', light: '#FFFFFF' },
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `Table-QR-${table.code}.svg`;
    link.click();
    URL.revokeObjectURL(objectUrl);
  };

  const handleAddSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const numericCapacity = Number.parseInt(capacity, 10);
    const payload: Omit<CafeTable, 'id' | 'createdAt' | 'updatedAt'> = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      zone,
      capacity: Number.isNaN(numericCapacity) ? 0 : numericCapacity,
      status,
    };

    const validation = validateTableInput(
      payload,
      tables.map((t) => t.code)
    );
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      await onSaveTable(payload);
      setCode('');
      setName('');
      setCapacity('4');
      setStatus('available');
      onSetAddModalOpen(false);
    } catch (err) {
      setFormErrors({ form: err instanceof Error ? err.message : 'Unable to save table.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-[#E6DDD0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setZoneFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              zoneFilter === 'all'
                ? 'bg-white text-[#1F1916] shadow-xs'
                : 'text-[#665B53] hover:text-[#1F1916]'
            }`}
          >
            All Areas ({tables.length})
          </button>
          {TABLE_ZONES.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoneFilter(z)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                zoneFilter === z
                  ? 'bg-white text-[#1F1916] shadow-xs'
                  : 'text-[#665B53] hover:text-[#1F1916]'
              }`}
            >
              {z}
            </button>
          ))}
        </div>

        {tables.length > 0 && (
          <button
            type="button"
            onClick={() => setPrintAllOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-white border border-[#D9CDBE] text-[#1F1916] text-sm font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Print All QRs
          </button>
        )}
      </div>

      {!isCloudSynced && (
        <div className="rounded-xl border border-[#D97706]/35 bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] no-print">
          <strong>Local-only workspace:</strong> Orders placed from QR codes work on this device only. Sign in with <strong>Google Account</strong> to sync QR menus and receive live customer orders from any phone.
        </div>
      )}

      {filteredTables.length === 0 ? (
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-12 text-center space-y-3 no-print">
          <QrCode className="w-9 h-9 text-[#B45309]/70 mx-auto stroke-[1.5]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#1F1916]">No tables added yet</h2>
          <p className="text-sm text-[#665B53] max-w-md mx-auto">
            Add your dining tables to generate unique, scannable QR codes linked to {branding.cafeName}&apos;s fresh menu. Every new scan starts clean after payment.
          </p>
          <button
            type="button"
            onClick={() => onSetAddModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer mt-2"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add First Table
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 no-print">
          {filteredTables.map((table) => {
            const qrUrl = buildTableQrUrl(origin, table.code, isCloudSynced ? cafeId : undefined);
            return (
              <article
                key={table.id}
                className="bg-white border border-[#E6DDD0] rounded-xl p-5 flex flex-col"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-lg font-semibold text-[#1F1916] shrink-0">
                      {table.code}
                    </span>
                    <select
                      value={table.status}
                      onChange={(e) => void onUpdateStatus(table, e.target.value as TableStatus)}
                      aria-label={`Change status for table ${table.code}`}
                      className={`text-xs font-medium bg-transparent border border-[#E6DDD0] rounded-md px-2 py-1 focus:outline-none focus:border-[#B45309] cursor-pointer ${STATUS_TEXT_COLOR[table.status]}`}
                    >
                      {TABLE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <h3 className="text-sm font-medium text-[#1F1916] truncate">{table.name}</h3>
                  <p className="text-xs text-[#665B53] truncate">
                    {table.zone} · {table.capacity} seats
                  </p>
                </div>

                <div className="my-5 flex justify-center">
                  <QrSvgDisplay url={qrUrl} size={132} />
                </div>

                <div className="grid grid-cols-2 gap-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => setQrModalTable(table)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#332924] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    QR Card
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTableMenu(table.code)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#D9CDBE] text-[#1F1916] text-xs font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Preview
                  </button>
                </div>

                <div className="mt-3 pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink(table.code)}
                    className="inline-flex items-center gap-1.5 text-[#665B53] hover:text-[#B45309] cursor-pointer"
                  >
                    {copiedCode === table.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1F5E43]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy URL
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(table)}
                    aria-label={`Delete table ${table.code}`}
                    className="p-1 text-[#665B53] hover:text-[#B91C1C] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Printable QR Tent Card Modal */}
      <Modal
        open={Boolean(qrModalTable)}
        onClose={() => setQrModalTable(null)}
        title={qrModalTable ? `Table ${qrModalTable.code} QR Tent Card` : 'Table QR Card'}
        description="Customers scanning this QR open a fresh menu with no login button or previous guest data."
        maxWidthClass="max-w-md"
      >
        {qrModalTable && (
          <div className="space-y-5">
            <div className="print-area border-2 border-[#B45309]/50 rounded-xl p-8 text-center bg-white">
              <p
                className="text-xl font-bold tracking-tight text-[#1F1916]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {branding.cafeName}
              </p>
              <p className="text-xs text-[#665B53] mt-1">
                Scan with your phone camera to order
              </p>

              <div className="my-6 flex justify-center">
                <QrSvgDisplay url={buildTableQrUrl(origin, qrModalTable.code, isCloudSynced ? cafeId : undefined)} size={210} />
              </div>

              <p className="font-mono text-2xl font-bold text-[#B45309]">{qrModalTable.code}</p>
              <p className="text-sm font-medium text-[#1F1916] mt-1">{qrModalTable.name}</p>
              <p className="text-xs text-[#665B53] mt-0.5">
                {qrModalTable.zone} · Seats {qrModalTable.capacity}
              </p>
              {branding.fssaiId && (
                <p className="mt-3 text-[11px] font-mono text-[#665B53]">
                  FSSAI: {branding.fssaiId}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 no-print">
              <button
                type="button"
                onClick={() => void handleDownloadPng(qrModalTable)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#B45309] text-white text-xs font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSvg(qrModalTable)}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#D9CDBE] text-[#1F1916] text-xs font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Download SVG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#332924] transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                Print Card
              </button>
              <button
                type="button"
                onClick={() => {
                  const codeToOpen = qrModalTable.code;
                  setQrModalTable(null);
                  onOpenTableMenu(codeToOpen);
                }}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-[#D9CDBE] text-[#1F1916] text-xs font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                Open Menu
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Batch Print All QR Cards Modal */}
      <Modal
        open={printAllOpen}
        onClose={() => setPrintAllOpen(false)}
        title="Printable Table QR Sheet"
        description="Ready-to-print QR tent cards displaying your cafe name and FSSAI details."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex justify-end no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1F1916] text-white text-sm font-medium rounded-lg hover:bg-[#332924] cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print All ({tables.length})
            </button>
          </div>
          <div className="print-area grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tables.map((t) => (
              <div
                key={t.id}
                className="border border-[#D9CDBE] rounded-xl p-5 text-center bg-white break-inside-avoid"
              >
                <p className="text-sm font-bold text-[#1F1916]">{branding.cafeName}</p>
                <p className="text-[11px] text-[#665B53]">Scan to order</p>
                <div className="my-3 flex justify-center">
                  <QrSvgDisplay url={buildTableQrUrl(origin, t.code, isCloudSynced ? cafeId : undefined)} size={120} />
                </div>
                <p className="font-mono text-base font-bold text-[#B45309]">{t.code}</p>
                <p className="text-xs text-[#665B53]">{t.name}</p>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Add Table Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => onSetAddModalOpen(false)}
        title="Add Dining Table"
        description="Generates a unique scannable QR code linked straight to your cafe menu."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={(e) => void handleAddSubmit(e)} className="space-y-4">
          {formErrors.form && (
            <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#B91C1C]/25 text-xs text-[#991B1B]">
              {formErrors.form}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="table-code" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Table Code *
              </label>
              <input
                id="table-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={20}
                placeholder="T-01"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.code && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.code}</p>}
            </div>

            <div>
              <label htmlFor="table-capacity" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Seats *
              </label>
              <input
                id="table-capacity"
                type="number"
                min="1"
                max="30"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.capacity && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.capacity}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="table-name" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Table Label *
            </label>
            <input
              id="table-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="e.g. Window Booth 1"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
            {formErrors.name && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="table-zone" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Seating Area
              </label>
              <select
                id="table-zone"
                value={zone}
                onChange={(e) => setZone(e.target.value as TableZone)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {TABLE_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="table-status" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Status
              </label>
              <select
                id="table-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TableStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {TABLE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onSetAddModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Table & QR'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete table"
        description={
          deleteTarget
            ? `Remove table ${deleteTarget.code} (${deleteTarget.name})?`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) {
                void onDeleteTable(deleteTarget.id).then(() => setDeleteTarget(null));
              }
            }}
            className="px-4 py-2 bg-[#B91C1C] text-white text-sm font-medium rounded-lg hover:bg-[#991B1B] cursor-pointer"
          >
            Delete Table
          </button>
        </div>
      </Modal>
    </div>
  );
}
