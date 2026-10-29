import { useEffect, useMemo, useRef, useState } from 'react'
import { layoutDocument, type LaidOutPage, type PaginationBlock } from '@core/pagination'
import { buildSample, type Sample } from './sample'
import { exportPagesToPdf, exportToDocx } from '../../export/exportFiles'
import './PaginationLab.css'

// Page A4, marges de 25 mm, interligne 1,5 (24 px pour du 12 pt)
const PX_PER_MM = 96 / 25.4
const PAGE_W = 210 * PX_PER_MM
const PAGE_H = 297 * PX_PER_MM
const MARGIN = 25 * PX_PER_MM
const CONTENT_W = PAGE_W - 2 * MARGIN
const CONTENT_H = PAGE_H - 2 * MARGIN
const LH = 24
const ROW_H = 28
const HEAD_H = 32

function toBlock(s: Sample, h: number): PaginationBlock {
  switch (s.kind) {
    case 'cover':
      return { id: s.id, units: [CONTENT_H - 1], breakBefore: true }
    case 'heading':
      return {
        id: s.id,
        units: [h],
        keepWithNext: true,
        breakBefore: s.level === 1,
        marginTop: s.level === 1 ? 0 : 20,
        marginBottom: s.level === 1 ? 16 : 10
      }
    case 'paragraph':
      return {
        id: s.id,
        units: Array(Math.max(1, Math.round(h / LH))).fill(LH),
        marginBottom: 8,
        minFirst: 2,
        minLast: 2
      }
    case 'figure':
      return { id: s.id, units: [h], marginTop: 12, marginBottom: 12 }
    case 'caption':
      return { id: s.id, units: [h], keepWithNext: true, marginTop: 12, marginBottom: 6 }
    case 'table':
      return { id: s.id, units: s.rows.map(() => ROW_H), headerHeight: HEAD_H, marginBottom: 14 }
  }
}

function BlockView({
  s,
  from = 0,
  to
}: {
  s: Sample
  from?: number
  to?: number
}): React.JSX.Element {
  switch (s.kind) {
    case 'cover':
      return (
        <div className="cover" style={{ height: CONTENT_H - 1 }}>
          <div style={{ fontWeight: 'bold' }}>[Établissement]</div>
          <div>[Intitulé du diplôme]</div>
          <div style={{ fontSize: 28, fontWeight: 'bold', margin: '48px 0' }}>Thème du mémoire</div>
          <div>Présenté par : Nom Prénom</div>
        </div>
      )
    case 'heading':
      return s.level === 1 ? <h1 className="h1">{s.text}</h1> : <h2 className="h2">{s.text}</h2>
    case 'paragraph':
      return (
        <p className="p" style={{ position: 'relative', top: -from * LH }}>
          {s.text}
        </p>
      )
    case 'figure':
      return (
        <div>
          <div className="figbox">Figure</div>
          <div className="figcap">{s.caption}</div>
        </div>
      )
    case 'caption':
      return <div className="tcap">{s.text}</div>
    case 'table':
      return (
        <table>
          <thead>
            <tr>
              {s.header.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.slice(from, to).map((r, i) => (
              <tr key={from + i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
  }
}

export default function PaginationLab(): React.JSX.Element {
  const zones = useMemo(() => buildSample(), [])
  const byId = useMemo(() => new Map(zones.flatMap((z) => z.items).map((s) => [s.id, s])), [zones])
  const measureRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<LaidOutPage[]>([])
  const [tick, setTick] = useState(0)
  const [guides, setGuides] = useState(true)
  const [zoom, setZoom] = useState(0.8)
  const [status, setStatus] = useState('')
  const pagesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    void document.fonts.ready.then(() => {
      const root = measureRef.current
      if (cancelled || !root) return
      const heights = new Map<string, number>()
      root.querySelectorAll<HTMLElement>('[data-mid]').forEach((el) => {
        heights.set(el.dataset.mid as string, el.getBoundingClientRect().height)
      })
      setLayout(
        layoutDocument(
          zones.map((z) => ({
            id: z.id,
            style: z.style,
            start: z.start,
            hiddenPages: z.hiddenPages,
            blocks: z.items.map((s) => toBlock(s, heights.get(s.id) ?? 0))
          })),
          CONTENT_H
        )
      )
    })
    return () => {
      cancelled = true
    }
  }, [zones, tick])

  const run = async (
    label: string,
    job: () => Promise<{ canceled: boolean; path?: string }>
  ): Promise<void> => {
    setStatus(`${label}…`)
    try {
      const r = await job()
      setStatus(r.canceled ? 'Export annulé' : `Enregistré : ${r.path}`)
    } catch (e) {
      setStatus(`Erreur : ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const meta = {
    title: 'Thème du mémoire',
    author: 'Nom Prénom',
    institution: 'Établissement',
    diploma: '[Intitulé du diplôme]'
  }

  const overflowCount = layout.filter((p) => p.overflow).length

  return (
    <div className={`lab${guides ? ' guides' : ''}`}>
      <div className="lab-bar">
        <strong>Prototype de pagination</strong>
        <span>{layout.length} pages</span>
        {overflowCount > 0 && (
          <span className="lab-warn">{overflowCount} page(s) en débordement</span>
        )}
        <label>
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />{' '}
          Repères
        </label>
        <label>
          Zoom{' '}
          <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            <option value={0.5}>50 %</option>
            <option value={0.8}>80 %</option>
            <option value={1}>100 %</option>
          </select>
        </label>
        <button onClick={() => setTick((t) => t + 1)}>Recalculer</button>
        <button
          onClick={() =>
            pagesRef.current &&
            void run('Export PDF', () =>
              exportPagesToPdf(pagesRef.current as HTMLElement, 'memoire-essai.pdf')
            )
          }
        >
          Exporter en PDF
        </button>
        <button
          onClick={() =>
            void run('Export Word', () =>
              exportToDocx(
                zones.map((z) => ({ id: z.id, style: z.style, start: z.start, blocks: z.items })),
                meta,
                'memoire-essai.docx'
              )
            )
          }
        >
          Exporter en Word
        </button>
        {status && <span>{status}</span>}
      </div>

      <div ref={pagesRef} className="pages" style={{ zoom }}>
        {layout.map((pg, i) => {
          const isCover = pg.slices.some((s) => byId.get(s.blockId)?.kind === 'cover')
          return (
            <div key={i}>
              <div className="page" style={{ width: PAGE_W, height: PAGE_H }}>
                {!isCover && (
                  <div
                    className="hf hf-head"
                    style={{ left: MARGIN, width: CONTENT_W, top: 12 * PX_PER_MM }}
                  >
                    Thème du mémoire
                  </div>
                )}
                <div
                  className="content doc"
                  style={{ left: MARGIN, top: MARGIN, width: CONTENT_W, height: CONTENT_H }}
                >
                  {pg.slices.map((sl) => {
                    const s = byId.get(sl.blockId) as Sample
                    return (
                      <div
                        key={`${sl.blockId}-${sl.from}`}
                        className="slice"
                        style={{ top: sl.top, width: CONTENT_W, height: sl.height }}
                      >
                        <BlockView s={s} from={sl.from} to={sl.to} />
                      </div>
                    )
                  })}
                </div>
                {!isCover && (
                  <div
                    className="hf hf-foot"
                    style={{ left: MARGIN, width: CONTENT_W, bottom: 12 * PX_PER_MM }}
                  >
                    <span>Nom Prénom · Établissement</span>
                    <span>{pg.label ?? ''}</span>
                  </div>
                )}
              </div>
              <div className="page-cap">
                Page {i + 1}/{layout.length} · zone « {pg.zoneId} » · numéro {pg.label ?? 'masqué'}
                {pg.overflow ? ' · DÉBORDEMENT' : ''}
              </div>
            </div>
          )
        })}
      </div>

      <div ref={measureRef} className="measure doc" style={{ width: CONTENT_W }} aria-hidden="true">
        {zones
          .flatMap((z) => z.items)
          .map((s) => (
            <div key={s.id} data-mid={s.id}>
              <BlockView s={s} />
            </div>
          ))}
      </div>
    </div>
  )
}
