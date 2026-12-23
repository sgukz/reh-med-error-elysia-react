import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { alpha } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';

import Iconify from '../../../components/iconify';
import { ERROR_TYPE_META, ERROR_TYPE_IDS, formatCompactCount } from './dashboardErrorMeta';

const SVG_WIDTH = 1120;
const SVG_HEIGHT = 430;
const PAD_LEFT = 48;
const PAD_RIGHT = 215;
const PAD_TOP = 24;
const PAD_BOTTOM = 44;
const BAR_WIDTH = 34;
const SEGMENT_GAP = 2;
const MIN_LABEL_GAP = 22;

AppYearlyErrorRibbon.propTypes = {
  ribbonData: PropTypes.array,
  loading: PropTypes.bool,
};

export default function AppYearlyErrorRibbon({ ribbonData = [], loading = false }) {
  const [hoveredType, setHoveredType] = useState(null);
  const [tooltip, setTooltip] = useState(null);

  const chartModel = useMemo(() => {
    if (!Array.isArray(ribbonData) || ribbonData.length === 0) {
      return { columns: [], ribbons: [], rightLabels: [], maxTotal: 0 };
    }

    const plotHeight = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const plotWidth = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
    const n = ribbonData.length;
    const maxTotal = Math.max(...ribbonData.map((y) => Number(y.total || 0)), 1);

    const xForIndex = (idx) => {
      if (n === 1) return PAD_LEFT + plotWidth / 2;
      return PAD_LEFT + (idx / (n - 1)) * (plotWidth - BAR_WIDTH) + BAR_WIDTH / 2;
    };

    const columns = ribbonData.map((yearObj, idx) => {
      const cx = xForIndex(idx);
      const x = cx - BAR_WIDTH / 2;
      const counts = yearObj.counts || {};
      const total = Number(yearObj.total || 0);

      // เรียงจากมากไปน้อย (อันดับ 1 อยู่บนสุด)
      const ranked = ERROR_TYPE_IDS.map((et) => ({
        errorType: et,
        count: Number(counts[et] || 0),
      })).sort((a, b) => (b.count !== a.count ? b.count - a.count : a.errorType - b.errorType));

      const nonZeroItems = ranked.filter((r) => r.count > 0);
      const nonZeroCount = nonZeroItems.length;
      const totalGap = Math.max(nonZeroCount - 1, 0) * SEGMENT_GAP;
      const targetColumnHeight = total > 0 ? Math.max((total / maxTotal) * plotHeight, nonZeroCount * 8) : 0;
      const usableHeight = Math.max(targetColumnHeight - totalGap, 0);

      // คำนวณความสูงจริงของแต่ละ segment ก่อน เพื่อให้ฐานล่างสุดอยู่ที่ baseBottom เสมอไม่ล้นขอบล่าง
      const segmentHeights = new Map();
      let actualStackHeight = totalGap;
      nonZeroItems.forEach((item) => {
        const rawH = total > 0 ? (item.count / total) * usableHeight : 0;
        const h = Math.max(rawH, 5);
        segmentHeights.set(item.errorType, h);
        actualStackHeight += h;
      });

      const baseBottom = PAD_TOP + plotHeight;
      let cursorY = Math.max(PAD_TOP, baseBottom - actualStackHeight);

      const segments = [];
      const segmentByType = {};

      ranked.forEach((item, rankIdx) => {
        if (item.count <= 0) {
          segmentByType[item.errorType] = {
            errorType: item.errorType,
            count: 0,
            rank: rankIdx + 1,
            yTop: baseBottom,
            yBottom: baseBottom,
            height: 0,
            share: 0,
          };
          return;
        }
        const h = segmentHeights.get(item.errorType) || 5;
        const yTop = cursorY;
        const yBottom = cursorY + h;
        cursorY = yBottom + SEGMENT_GAP;

        const seg = {
          errorType: item.errorType,
          count: item.count,
          rank: rankIdx + 1,
          yTop,
          yBottom,
          height: h,
          share: total > 0 ? (item.count / total) * 100 : 0,
        };
        segments.push(seg);
        segmentByType[item.errorType] = seg;
      });

      return {
        fiscalYear: yearObj.fiscalYear,
        isPartial: Boolean(yearObj.isPartial),
        total,
        cx,
        x,
        segments,
        segmentByType,
      };
    });

    // สร้างเส้น Ribbon โค้งเชื่อมระหว่างปีติดกัน
    const ribbons = [];
    for (let i = 0; i < columns.length - 1; i += 1) {
      const colA = columns[i];
      const colB = columns[i + 1];
      const x1 = colA.x + BAR_WIDTH;
      const x2 = colB.x;
      const midX = (x1 + x2) / 2;

      ERROR_TYPE_IDS.forEach((et) => {
        const segA = colA.segmentByType[et];
        const segB = colB.segmentByType[et];
        if (!segA || !segB || (segA.count === 0 && segB.count === 0)) return;

        const d = [
          `M ${x1} ${segA.yTop}`,
          `C ${midX} ${segA.yTop}, ${midX} ${segB.yTop}, ${x2} ${segB.yTop}`,
          `L ${x2} ${segB.yBottom}`,
          `C ${midX} ${segB.yBottom}, ${midX} ${segA.yBottom}, ${x1} ${segA.yBottom}`,
          'Z',
        ].join(' ');

        ribbons.push({
          key: `${colA.fiscalYear}-${colB.fiscalYear}-${et}`,
          errorType: et,
          fromYear: colA.fiscalYear,
          toYear: colB.fiscalYear,
          d,
        });
      });
    }

    // ป้ายชื่อด้านขวาสุดของปีล่าสุด (2-pass anti-overlap: กันทับกันและกันล้นขอบล่างกรณีปีปัจจุบันแท่งสั้น)
    const lastCol = columns[columns.length - 1];
    const rightLabels = [];
    if (lastCol && lastCol.segments.length > 0) {
      const sortedSegs = [...lastCol.segments].sort((a, b) => a.yTop - b.yTop);
      const maxLabelY = PAD_TOP + plotHeight - 4;
      const minLabelY = PAD_TOP + 10;

      // Pass 1: top-down spacing
      const ys = sortedSegs.map((seg) => (seg.yTop + seg.yBottom) / 2);
      for (let i = 0; i < ys.length; i += 1) {
        if (i === 0) {
          ys[i] = Math.max(ys[i], minLabelY);
        } else {
          ys[i] = Math.max(ys[i], ys[i - 1] + MIN_LABEL_GAP);
        }
      }

      // Pass 2: bottom-up clamp so bottom labels never clip below chart baseline
      if (ys[ys.length - 1] > maxLabelY) {
        ys[ys.length - 1] = maxLabelY;
        for (let i = ys.length - 2; i >= 0; i -= 1) {
          ys[i] = Math.min(ys[i], ys[i + 1] - MIN_LABEL_GAP);
        }
      }

      sortedSegs.forEach((seg, idx) => {
        const anchorY = (seg.yTop + seg.yBottom) / 2;
        rightLabels.push({
          errorType: seg.errorType,
          count: seg.count,
          anchorX: lastCol.x + BAR_WIDTH,
          anchorY,
          labelX: lastCol.x + BAR_WIDTH + 24,
          labelY: ys[idx],
        });
      });
    }

    return { columns, ribbons, rightLabels, maxTotal };
  }, [ribbonData]);

  // คำนวณกล่องสรุป Insight อัตโนมัติ (เทียบปีงบประมาณที่ครบปีล่าสุด vs ปีก่อนหน้า)
  const insight = useMemo(() => {
    if (!Array.isArray(ribbonData) || ribbonData.length < 2) return null;

    const completed = ribbonData.filter((y) => !y.isPartial);
    const pair = completed.length >= 2
      ? [completed[completed.length - 2], completed[completed.length - 1]]
      : [ribbonData[ribbonData.length - 2], ribbonData[ribbonData.length - 1]];

    const [prevYearObj, currYearObj] = pair;
    if (!prevYearObj || !currYearObj) return null;

    const items = ERROR_TYPE_IDS.map((et) => {
      const curr = Number(currYearObj.counts?.[et] || 0);
      const prev = Number(prevYearObj.counts?.[et] || 0);
      const pct = prev > 0 ? Math.round(((curr - prev) / prev) * 100) : null;
      return {
        errorType: et,
        curr,
        prev,
        pct,
      };
    })
      .filter((item) => item.curr > 0 || item.prev > 0)
      .sort((a, b) => b.curr - a.curr);

    const topItem = items[0] || null;
    return {
      prevYear: prevYearObj.fiscalYear,
      currYear: currYearObj.fiscalYear,
      items,
      topItem,
    };
  }, [ribbonData]);

  const handleSegmentEnter = (e, col, seg, colIndex) => {
    setHoveredType(seg.errorType);
    const prevCol = colIndex > 0 ? chartModel.columns[colIndex - 1] : null;
    const prevCount = prevCol ? Number(prevCol.segmentByType[seg.errorType]?.count || 0) : null;
    const yoyPct = prevCount !== null && prevCount > 0
      ? Math.round(((seg.count - prevCount) / prevCount) * 100)
      : null;

    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : 0;
    const y = rect ? e.clientY - rect.top : 0;

    setTooltip({
      x,
      y,
      errorType: seg.errorType,
      fiscalYear: col.fiscalYear,
      isPartial: col.isPartial,
      count: seg.count,
      share: seg.share,
      rank: seg.rank,
      prevYear: prevCol?.fiscalYear || null,
      yoyPct,
    });
  };

  const handleMouseLeave = () => {
    setHoveredType(null);
    setTooltip(null);
  };

  return (
    <Card
      className="guk-glass"
      sx={{
        p: { xs: 2, sm: 3 },
        borderRadius: '20px',
        fontFamily: '"Prompt", sans-serif',
      }}
    >
      {/* Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography
            variant="h6"
            sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 700, color: '#0f172a' }}
          >
            เปรียบเทียบประเภทความคลาดเคลื่อนทางยารายปีงบประมาณ
          </Typography>
          <Typography variant="caption" sx={{ color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
            แสดงสัดส่วนและอันดับความคลาดเคลื่อนทั้ง 6 ประเภทของโรงพยาบาลร้อยเอ็ด
          </Typography>
        </Box>
        <Typography
          variant="caption"
          sx={{
            color: '#64748b',
            fontFamily: '"Prompt", sans-serif',
            bgcolor: 'rgba(241, 245, 249, 0.8)',
            px: 1.5,
            py: 0.5,
            borderRadius: '999px',
            border: '1px solid rgba(203, 213, 225, 0.7)',
          }}
        >
          จำนวนครั้ง · อันดับ 1 อยู่บนสุด · * ปีงบประมาณปัจจุบัน (ยังไม่ครบปี) · ชี้เพื่อดูรายละเอียด
        </Typography>
      </Stack>

      {/* Chart Canvas */}
      {loading ? (
        <Skeleton variant="rounded" height={380} sx={{ borderRadius: 2 }} />
      ) : chartModel.columns.length === 0 ? (
        <Box sx={{ py: 8, textAlign: 'center', color: '#64748b' }}>
          <Typography variant="body2">ไม่พบข้อมูลความคลาดเคลื่อนรายปีงบประมาณ</Typography>
        </Box>
      ) : (
        <Box sx={{ position: 'relative', overflowX: 'auto', pb: 1 }}>
          <Box sx={{ position: 'relative', minWidth: 760 }}>
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              width="100%"
              height="auto"
              style={{ display: 'block', overflow: 'visible' }}
              onMouseLeave={handleMouseLeave}
            >
              {/* Baseline */}
              <line
                x1={PAD_LEFT - 16}
                y1={SVG_HEIGHT - PAD_BOTTOM + 6}
                x2={SVG_WIDTH - PAD_RIGHT + 16}
                y2={SVG_HEIGHT - PAD_BOTTOM + 6}
                stroke="#cbd5e1"
                strokeWidth="1.2"
              />

              {/* Ribbons */}
              {chartModel.ribbons.map((rb) => {
                const meta = ERROR_TYPE_META[rb.errorType];
                const isActive = hoveredType === null || hoveredType === rb.errorType;
                return (
                  <path
                    key={rb.key}
                    d={rb.d}
                    fill={hoveredType === rb.errorType ? meta.ribbonHover : meta.ribbonFill}
                    opacity={isActive ? 1 : 0.16}
                    style={{ transition: 'opacity 180ms ease, fill 180ms ease', cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredType(rb.errorType)}
                  />
                );
              })}

              {/* Stacked Bars per Fiscal Year */}
              {chartModel.columns.map((col, colIdx) => (
                <g key={col.fiscalYear}>
                  {/* Tick mark */}
                  <line
                    x1={col.cx}
                    y1={SVG_HEIGHT - PAD_BOTTOM + 6}
                    x2={col.cx}
                    y2={SVG_HEIGHT - PAD_BOTTOM + 12}
                    stroke="#94a3b8"
                    strokeWidth="1.2"
                  />
                  {/* Year label */}
                  <text
                    x={col.cx}
                    y={SVG_HEIGHT - PAD_BOTTOM + 29}
                    textAnchor="middle"
                    fill={col.isPartial ? '#0f766e' : '#475569'}
                    fontSize="13"
                    fontWeight={col.isPartial ? 700 : 600}
                    fontFamily="Prompt, sans-serif"
                  >
                    {col.isPartial ? `${col.fiscalYear}*` : col.fiscalYear}
                  </text>

                  {/* Segments */}
                  {col.segments.map((seg) => {
                    const meta = ERROR_TYPE_META[seg.errorType];
                    const isActive = hoveredType === null || hoveredType === seg.errorType;
                    return (
                      <g
                        key={`${col.fiscalYear}-${seg.errorType}`}
                        style={{ cursor: 'pointer', transition: 'opacity 180ms ease' }}
                        opacity={isActive ? 1 : 0.22}
                        onMouseEnter={(e) => handleSegmentEnter(e, col, seg, colIdx)}
                        onMouseMove={(e) => handleSegmentEnter(e, col, seg, colIdx)}
                      >
                        <rect
                          x={col.x}
                          y={seg.yTop}
                          width={BAR_WIDTH}
                          height={seg.height}
                          rx={3}
                          fill={meta.color}
                        />
                        {seg.height >= 19 && (
                          <text
                            x={col.cx}
                            y={seg.yTop + seg.height / 2 + 4}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="11"
                            fontWeight="700"
                            fontFamily="Prompt, sans-serif"
                            pointerEvents="none"
                          >
                            {formatCompactCount(seg.count)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              ))}

              {/* Right-side direct labels for latest year */}
              {chartModel.rightLabels.map((lbl) => {
                const meta = ERROR_TYPE_META[lbl.errorType];
                const isActive = hoveredType === null || hoveredType === lbl.errorType;
                const midX = lbl.anchorX + 12;
                return (
                  <g
                    key={`lbl-${lbl.errorType}`}
                    opacity={isActive ? 1 : 0.25}
                    style={{ cursor: 'pointer', transition: 'opacity 180ms ease' }}
                    onMouseEnter={() => setHoveredType(lbl.errorType)}
                  >
                    <path
                      d={`M ${lbl.anchorX + 2} ${lbl.anchorY} C ${midX} ${lbl.anchorY}, ${midX} ${lbl.labelY}, ${lbl.labelX - 5} ${lbl.labelY}`}
                      stroke={alpha(meta.color, 0.55)}
                      strokeWidth="1.2"
                      fill="none"
                    />
                    <text
                      x={lbl.labelX}
                      y={lbl.labelY + 4}
                      fontSize="12.5"
                      fontWeight="600"
                      fontFamily="Prompt, sans-serif"
                      fill={meta.color}
                    >
                      {meta.th}{' '}
                      <tspan fill="#334155" fontWeight="700">
                        {lbl.count.toLocaleString()}
                      </tspan>
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Floating Tooltip */}
            {tooltip && (
              <Box
                sx={{
                  position: 'absolute',
                  left: Math.min(tooltip.x + 14, 720),
                  top: Math.max(tooltip.y - 16, 8),
                  pointerEvents: 'none',
                  zIndex: 20,
                  bgcolor: 'rgba(15, 23, 42, 0.94)',
                  color: '#f8fafc',
                  px: 1.75,
                  py: 1.25,
                  borderRadius: '12px',
                  boxShadow: '0 12px 28px rgba(15, 23, 42, 0.25)',
                  minWidth: 200,
                }}
              >
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: '3px',
                      bgcolor: ERROR_TYPE_META[tooltip.errorType]?.color,
                    }}
                  />
                  <Typography sx={{ fontSize: 13, fontWeight: 700, fontFamily: '"Prompt", sans-serif' }}>
                    {ERROR_TYPE_META[tooltip.errorType]?.th} ({ERROR_TYPE_META[tooltip.errorType]?.en})
                  </Typography>
                </Stack>
                <Typography sx={{ fontSize: 12, color: '#cbd5e1', fontFamily: '"Prompt", sans-serif' }}>
                  ปีงบประมาณ {tooltip.fiscalYear}
                  {tooltip.isPartial ? ' (ยังไม่ครบปี)' : ''} · อันดับที่ {tooltip.rank}
                </Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 700, mt: 0.5, fontFamily: '"Prompt", sans-serif' }}>
                  {tooltip.count.toLocaleString()} ครั้ง ({tooltip.share.toFixed(1)}%)
                </Typography>
                {tooltip.yoyPct !== null && (
                  <Typography
                    sx={{
                      fontSize: 11.5,
                      mt: 0.25,
                      color: tooltip.yoyPct > 0 ? '#fca5a5' : '#6ee7b7',
                      fontFamily: '"Prompt", sans-serif',
                    }}
                  >
                    เทียบปี {tooltip.prevYear}: {tooltip.yoyPct > 0 ? `▲ +${tooltip.yoyPct}%` : `▼ ${tooltip.yoyPct}%`}
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        </Box>
      )}

      {/* Legend */}
      <Stack
        direction="row"
        flexWrap="wrap"
        gap={2}
        alignItems="center"
        sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid rgba(226, 232, 240, 0.8)' }}
      >
        {ERROR_TYPE_IDS.map((et) => {
          const meta = ERROR_TYPE_META[et];
          const active = hoveredType === null || hoveredType === et;
          return (
            <Stack
              key={et}
              direction="row"
              alignItems="center"
              spacing={0.75}
              onMouseEnter={() => setHoveredType(et)}
              onMouseLeave={() => setHoveredType(null)}
              sx={{
                cursor: 'pointer',
                opacity: active ? 1 : 0.4,
                transition: 'opacity 180ms ease',
              }}
            >
              <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: meta.color }} />
              <Typography sx={{ fontSize: 12.5, fontWeight: 500, color: '#334155', fontFamily: '"Prompt", sans-serif' }}>
                {meta.th}
              </Typography>
            </Stack>
          );
        })}
      </Stack>

      {/* Auto-generated Insight Callout */}
      {insight && !loading && (
        <Box
          sx={{
            mt: 2.5,
            p: 2,
            borderRadius: '14px',
            bgcolor: 'rgba(240, 253, 250, 0.78)',
            border: '1px solid rgba(153, 246, 228, 0.75)',
          }}
        >
          <Stack direction="row" alignItems="flex-start" spacing={1}>
            <Iconify
              icon="lucide:pin"
              width={16}
              sx={{ color: '#0f766e', flexShrink: 0, mt: '4px' }}
            />
            <Typography
              sx={{
                fontSize: 13,
                color: '#1e293b',
                fontFamily: '"Prompt", sans-serif',
                lineHeight: 1.8,
              }}
            >
              <Box component="span" sx={{ fontWeight: 700, mr: 0.75 }}>
                ปีงบประมาณ {insight.currYear} เทียบ {insight.prevYear}:
              </Box>
              {insight.items.map((item, idx) => {
                const meta = ERROR_TYPE_META[item.errorType];
                const isUp = item.pct !== null && item.pct > 0;
                const isDown = item.pct !== null && item.pct < 0;
                return (
                  <Box component="span" key={item.errorType}>
                    {idx > 0 && ' · '}
                    <Box component="span" sx={{ fontWeight: 700, color: meta.color }}>
                      {meta.th}
                    </Box>{' '}
                    <Box component="span" sx={{ fontWeight: 600 }}>
                      {item.curr.toLocaleString()}
                    </Box>{' '}
                    {item.pct !== null && (
                      <Box
                        component="span"
                        sx={{
                          fontWeight: 700,
                          color: isUp ? '#dc2626' : isDown ? '#059669' : '#64748b',
                        }}
                      >
                        {isUp ? `▲${item.pct}%` : isDown ? `▼${Math.abs(item.pct)}%` : '0%'}
                      </Box>
                    )}
                  </Box>
                );
              })}
            </Typography>
          </Stack>

          {insight.topItem && (
            <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ mt: 0.75 }}>
              <Iconify
                icon="lucide:target"
                width={16}
                sx={{ color: '#e11d48', flexShrink: 0, mt: '2px' }}
              />
              <Typography
                sx={{
                  fontSize: 13,
                  color: '#0f172a',
                  fontFamily: '"Prompt", sans-serif',
                }}
              >
                ปีงบประมาณ {insight.currYear} ขั้นตอน{' '}
                <Box component="span" sx={{ fontWeight: 700, color: ERROR_TYPE_META[insight.topItem.errorType]?.color }}>
                  {ERROR_TYPE_META[insight.topItem.errorType]?.th} ({ERROR_TYPE_META[insight.topItem.errorType]?.en})
                </Box>{' '}
                พบมากที่สุด ({insight.topItem.curr.toLocaleString()} ครั้ง) — ควรเป็นจุดเน้นการพัฒนาระบบ
              </Typography>
            </Stack>
          )}
        </Box>
      )}
    </Card>
  );
}
