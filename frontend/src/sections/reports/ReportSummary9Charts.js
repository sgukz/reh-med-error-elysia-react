import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import ReactApexChart from 'react-apexcharts';
import { alpha } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';

import Iconify from '../../components/iconify';

const RISK_MATRIX = {
  5: { 1: 'Medium', 2: 'Medium', 3: 'High', 4: 'High', 5: 'High' },
  4: { 1: 'Medium', 2: 'Medium', 3: 'Medium', 4: 'High', 5: 'High' },
  3: { 1: 'Low', 2: 'Medium', 3: 'Medium', 4: 'Medium', 5: 'High' },
  2: { 1: 'Low', 2: 'Low', 3: 'Medium', 4: 'Medium', 5: 'Medium' },
  1: { 1: 'Low', 2: 'Low', 3: 'Low', 4: 'Medium', 5: 'Medium' },
};

const LIKELIHOOD_ROWS = [
  { score: 5, label: '5 (Frequent)' },
  { score: 4, label: '4 (Likely)' },
  { score: 3, label: '3 (Possible)' },
  { score: 2, label: '2 (Unlikely)' },
  { score: 1, label: '1 (Rare)' },
];

const IMPACT_COLS = [1, 2, 3, 4, 5];

function truncateLabel(str, maxLen = 36) {
  const s = String(str || '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
}

ReportSummary9Charts.propTypes = {
  enrichedRows: PropTypes.array.isRequired,
  totalsRow: PropTypes.object.isRequired,
  isCompareResult: PropTypes.bool,
  errorTypeName: PropTypes.string,
  selectedMatrixCell: PropTypes.object,
  onSelectMatrixCell: PropTypes.func.isRequired,
  isLoading: PropTypes.bool,
};

export default function ReportSummary9Charts({
  enrichedRows = [],
  totalsRow,
  isCompareResult = false,
  errorTypeName = '',
  selectedMatrixCell = null,
  onSelectMatrixCell,
  isLoading = false,
}) {
  const [showCharts, setShowCharts] = useState(true);

  const summary = useMemo(() => {
    const cellCounts = {};
    const cellItems = {};
    let highCount = 0;
    let mediumCount = 0;
    let lowCount = 0;
    let activeSubtypes = 0;

    enrichedRows.forEach((r) => {
      if (r.totalA > 0) activeSubtypes += 1;
      if (r.impact >= 1 && r.impact <= 5 && r.likelihood >= 1 && r.likelihood <= 5) {
        const key = `${r.impact}_${r.likelihood}`;
        cellCounts[key] = (cellCounts[key] || 0) + 1;
        if (!cellItems[key]) cellItems[key] = [];
        cellItems[key].push(`${r.error_type_list || ''} ${r.error_type_list_detail || ''}`.trim());

        const risk = RISK_MATRIX[r.likelihood]?.[r.impact];
        if (risk === 'High') highCount += 1;
        else if (risk === 'Medium') mediumCount += 1;
        else if (risk === 'Low') lowCount += 1;
      }
    });

    const top10 = [...enrichedRows]
      .filter((r) => r.totalA > 0 || (isCompareResult && r.totalB > 0))
      .sort((a, b) => b.totalA - a.totalA)
      .slice(0, 10);

    return { cellCounts, cellItems, highCount, mediumCount, lowCount, activeSubtypes, top10 };
  }, [enrichedRows, isCompareResult]);

  const { barSeries, barOptions } = useMemo(() => {
    const categories = summary.top10.map((r) =>
      truncateLabel(`${r.error_type_list || ''} ${r.error_type_list_detail || ''}`, 38)
    );
    const fullNames = summary.top10.map((r) =>
      `${r.error_type_list || ''} ${r.error_type_list_detail || ''}`.trim()
    );

    const series = isCompareResult
      ? [
          { name: 'ช่วง A', data: summary.top10.map((r) => r.totalA) },
          { name: 'ช่วง B', data: summary.top10.map((r) => r.totalB) },
        ]
      : [{ name: 'จำนวนครั้ง (ช่วง A)', data: summary.top10.map((r) => r.totalA) }];

    const options = {
      chart: {
        type: 'bar',
        fontFamily: 'Prompt, sans-serif',
        toolbar: {
          show: true,
          tools: {
            download: true,
            selection: false,
            zoom: false,
            zoomin: false,
            zoomout: false,
            pan: false,
            reset: false,
          },
          export: {
            png: { filename: `Summary9_Top10_${errorTypeName || 'Error'}` },
            svg: { filename: `Summary9_Top10_${errorTypeName || 'Error'}` },
          },
        },
      },
      plotOptions: {
        bar: {
          horizontal: true,
          barHeight: isCompareResult ? '70%' : '62%',
          borderRadius: 5,
          borderRadiusApplication: 'end',
          dataLabels: { position: 'top' },
        },
      },
      colors: isCompareResult ? ['#0d9488', '#ed6c02'] : ['#0d9488'],
      dataLabels: {
        enabled: true,
        offsetX: 18,
        style: {
          fontSize: '11px',
          fontWeight: 700,
          colors: ['#334155'],
        },
        formatter: (val) => (val > 0 ? Number(val).toLocaleString() : ''),
      },
      xaxis: {
        categories,
        labels: {
          style: { colors: '#64748b', fontSize: '11.5px', fontFamily: 'Prompt, sans-serif' },
        },
      },
      yaxis: {
        labels: {
          maxWidth: 230,
          style: { colors: '#334155', fontSize: '11.5px', fontFamily: 'Prompt, sans-serif' },
        },
      },
      grid: {
        borderColor: '#f1f5f9',
        xaxis: { lines: { show: true } },
        yaxis: { lines: { show: false } },
      },
      legend: {
        show: isCompareResult,
        position: 'top',
        horizontalAlign: 'left',
        fontFamily: 'Prompt, sans-serif',
      },
      tooltip: {
        shared: isCompareResult,
        intersect: false,
        x: {
          formatter: (_val, opts) => fullNames[opts?.dataPointIndex] || '',
        },
        y: {
          formatter: (val) => `${Number(val || 0).toLocaleString()} ครั้ง`,
        },
      },
    };

    return { barSeries: series, barOptions: options };
  }, [summary.top10, isCompareResult, errorTypeName]);

  const getCellPalette = (risk, count) => {
    if (risk === 'High') {
      return count > 0
        ? { bg: '#ef4444', color: '#ffffff', border: '#dc2626' }
        : { bg: 'rgba(239, 68, 68, 0.14)', color: '#b91c1c', border: 'rgba(239, 68, 68, 0.25)' };
    }
    if (risk === 'Medium') {
      return count > 0
        ? { bg: '#f59e0b', color: '#ffffff', border: '#d97706' }
        : { bg: 'rgba(245, 158, 11, 0.14)', color: '#b45309', border: 'rgba(245, 158, 11, 0.25)' };
    }
    return count > 0
      ? { bg: '#10b981', color: '#ffffff', border: '#059669' }
      : { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.25)' };
  };

  return (
    <Card
      sx={{
        mb: 3,
        p: { xs: 2, sm: 2.5 },
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        bgcolor: '#f8fafc',
        boxShadow: '0 4px 16px -6px rgba(15, 23, 42, 0.06)',
        fontFamily: '"Prompt", sans-serif',
      }}
    >
      {/* Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        justifyContent="space-between"
        spacing={1.5}
      >
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: alpha('#0d9488', 0.12),
              color: '#0f766e',
            }}
          >
            <Iconify icon="lucide:grid-3x3" width={20} />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 700, fontSize: 15.5, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
              ภาพรวมความเสี่ยง (Risk Matrix 5×5) &amp; Top 10 ประเภทย่อย
            </Typography>
            <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
              คลิกช่องใน Risk Matrix เพื่อกรองตารางด้านล่างตามระดับ Impact × Likelihood
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" alignItems="center" spacing={1}>
          {selectedMatrixCell && (
            <Chip
              size="small"
              color="primary"
              label={`กรอง: Impact ${selectedMatrixCell.impact} × Likelihood ${selectedMatrixCell.likelihood}`}
              onDelete={() => onSelectMatrixCell(null)}
              sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 600 }}
            />
          )}
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<Iconify icon={showCharts ? 'lucide:chevron-up' : 'lucide:chevron-down'} width={16} />}
            onClick={() => setShowCharts((prev) => !prev)}
            sx={{ bgcolor: '#fff', fontFamily: '"Prompt", sans-serif', fontWeight: 600 }}
          >
            {showCharts ? 'ซ่อนกราฟ' : 'แสดงกราฟ'}
          </Button>
        </Stack>
      </Stack>

      <Collapse in={showCharts}>
        <Box sx={{ mt: 2 }}>
          {/* Mini KPI Strip */}
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  อุบัติการณ์รวม (ช่วง A)
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                  {Number(totalsRow?.totalA || 0).toLocaleString()}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  ประเภทย่อยที่พบเหตุการณ์
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0d9488', fontFamily: '"Prompt", sans-serif' }}>
                  {summary.activeSubtypes}{' '}
                  <Box component="span" sx={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>
                    / {enrichedRows.length}
                  </Box>
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #fecaca' }}>
                <Typography sx={{ fontSize: 11.5, color: '#b91c1c', fontFamily: '"Prompt", sans-serif', fontWeight: 600 }}>
                  ความเสี่ยงสูง (High Risk)
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#dc2626', fontFamily: '"Prompt", sans-serif' }}>
                  {summary.highCount} รายการ
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #fde68a' }}>
                <Typography sx={{ fontSize: 11.5, color: '#b45309', fontFamily: '"Prompt", sans-serif', fontWeight: 600 }}>
                  ความเสี่ยงปานกลาง (Medium)
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#d97706', fontFamily: '"Prompt", sans-serif' }}>
                  {summary.mediumCount} รายการ
                </Typography>
              </Box>
            </Grid>
          </Grid>

          {/* 2-Column Visuals */}
          <Grid container spacing={2}>
            {/* Left: Interactive 5x5 Risk Matrix Heatmap */}
            <Grid item xs={12} lg={5}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '14px',
                  bgcolor: '#fff',
                  border: '1px solid #e2e8f0',
                  height: '100%',
                }}
              >
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                    Risk Matrix 5×5 (จำนวนรายการ)
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <Chip size="small" label="Low" sx={{ height: 20, fontSize: 10.5, bgcolor: '#10b981', color: '#fff', fontWeight: 700 }} />
                    <Chip size="small" label="Med" sx={{ height: 20, fontSize: 10.5, bgcolor: '#f59e0b', color: '#fff', fontWeight: 700 }} />
                    <Chip size="small" label="High" sx={{ height: 20, fontSize: 10.5, bgcolor: '#ef4444', color: '#fff', fontWeight: 700 }} />
                  </Stack>
                </Stack>

                <Box sx={{ overflowX: 'auto' }}>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '94px repeat(5, 1fr)',
                      gap: '6px',
                      minWidth: 340,
                    }}
                  >
                    {LIKELIHOOD_ROWS.map((row) => (
                      <React.Fragment key={row.score}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            pr: 1,
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: '#475569',
                          }}
                        >
                          {row.label}
                        </Box>
                        {IMPACT_COLS.map((impact) => {
                          const key = `${impact}_${row.score}`;
                          const count = summary.cellCounts[key] || 0;
                          const risk = RISK_MATRIX[row.score][impact];
                          const pal = getCellPalette(risk, count);
                          const isSelected =
                            selectedMatrixCell?.impact === impact &&
                            selectedMatrixCell?.likelihood === row.score;

                          return (
                            <Tooltip
                              key={key}
                              arrow
                              title={
                                count > 0
                                  ? `Impact ${impact} × Likelihood ${row.score} (${risk}): ${count} รายการ — คลิกเพื่อกรองตาราง`
                                  : `Impact ${impact} × Likelihood ${row.score} (${risk}): 0 รายการ`
                              }
                            >
                              <Box
                                onClick={() => {
                                  if (count === 0) return;
                                  onSelectMatrixCell(isSelected ? null : { impact, likelihood: row.score });
                                }}
                                sx={{
                                  height: 46,
                                  borderRadius: '10px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  bgcolor: pal.bg,
                                  color: pal.color,
                                  border: isSelected ? '2.5px solid #0f172a' : `1px solid ${pal.border}`,
                                  cursor: count > 0 ? 'pointer' : 'default',
                                  transform: isSelected ? 'scale(1.04)' : 'none',
                                  transition: 'all 150ms ease',
                                  '&:hover': count > 0 ? { filter: 'brightness(0.95)', transform: 'scale(1.04)' } : {},
                                }}
                              >
                                <Typography sx={{ fontSize: 15, fontWeight: 800, lineHeight: 1 }}>
                                  {count > 0 ? count : '·'}
                                </Typography>
                                <Typography sx={{ fontSize: 9.5, opacity: count > 0 ? 0.9 : 0.65, mt: 0.25 }}>
                                  {impact * row.score}
                                </Typography>
                              </Box>
                            </Tooltip>
                          );
                        })}
                      </React.Fragment>
                    ))}

                    {/* X-axis Impact Labels */}
                    <Box sx={{ fontSize: 10.5, color: '#94a3b8', textAlign: 'right', pr: 1, pt: 0.5 }}>
                      L \ I
                    </Box>
                    {IMPACT_COLS.map((impact) => (
                      <Box
                        key={`imp-${impact}`}
                        sx={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: '#475569', pt: 0.5 }}
                      >
                        Impact {impact}
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            </Grid>

            {/* Right: Top 10 Subtypes Horizontal Bar */}
            <Grid item xs={12} lg={7}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '14px',
                  bgcolor: '#fff',
                  border: '1px solid #e2e8f0',
                  height: '100%',
                }}
              >
                <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', mb: 0.5, fontFamily: '"Prompt", sans-serif' }}>
                  Top 10 ประเภทย่อยที่พบมากที่สุด{isCompareResult ? ' (เปรียบเทียบช่วง A vs B)' : ''}
                </Typography>

                {isLoading ? null : summary.top10.length === 0 ? (
                  <Box sx={{ py: 8, textAlign: 'center', color: '#94a3b8' }}>
                    <Typography variant="body2">ไม่มีข้อมูลอุบัติการณ์ในช่วงเวลาที่เลือก</Typography>
                  </Box>
                ) : (
                  <ReactApexChart
                    type="bar"
                    series={barSeries}
                    options={barOptions}
                    height={Math.max(260, summary.top10.length * (isCompareResult ? 36 : 30))}
                  />
                )}
              </Box>
            </Grid>
          </Grid>
        </Box>
      </Collapse>
    </Card>
  );
}
