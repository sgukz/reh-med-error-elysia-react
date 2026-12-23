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

import Iconify from '../../components/iconify';

function truncateText(str, maxLen = 28) {
  const s = String(str || '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
}

ReportSummary11Charts.propTypes = {
  rows: PropTypes.array.isRequired,
  totalsRow: PropTypes.object.isRequired,
  isLoading: PropTypes.bool,
};

export default function ReportSummary11Charts({ rows = [], totalsRow, isLoading = false }) {
  const [showCharts, setShowCharts] = useState(true);

  const computed = useMemo(() => {
    const sorted = [...rows]
      .map((r) => ({
        name: String(r.error_analysis_name || 'ไม่ระบุสาเหตุ').trim(),
        had: Number(r.had_count || 0),
        nonHad: Number(r.non_had_count || 0),
        total: Number(r.total_count || 0),
      }))
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total);

    const totalAll = Number(totalsRow?.total_count || 0);
    const hadAll = Number(totalsRow?.had_count || 0);
    const nonHadAll = Number(totalsRow?.non_had_count || 0);
    const severeAll =
      Number(totalsRow?.level_e_count || 0) +
      Number(totalsRow?.level_f_count || 0) +
      Number(totalsRow?.level_g_count || 0) +
      Number(totalsRow?.level_h_count || 0) +
      Number(totalsRow?.level_i_count || 0);

    const hadPct = totalAll > 0 ? Math.round((hadAll / totalAll) * 1000) / 10 : 0;
    const severePct = totalAll > 0 ? Math.round((severeAll / totalAll) * 1000) / 10 : 0;

    const top10 = sorted.slice(0, 10);
    let running = 0;
    const paretoPoints = top10.map((item, idx) => {
      running += item.total;
      const cumPct = totalAll > 0 ? Math.round((running / totalAll) * 1000) / 10 : 0;
      return {
        ...item,
        rank: idx + 1,
        shortLabel: truncateText(item.name, 22),
        cumPct,
      };
    });

    return {
      totalAll,
      hadAll,
      nonHadAll,
      severeAll,
      hadPct,
      severePct,
      paretoPoints,
    };
  }, [rows, totalsRow]);

  const { paretoSeries, paretoOptions } = useMemo(() => {
    const categories = computed.paretoPoints.map((p) => p.shortLabel);
    const counts = computed.paretoPoints.map((p) => p.total);
    const cumPcts = computed.paretoPoints.map((p) => p.cumPct);

    const options = {
      chart: {
        type: 'line',
        fontFamily: 'Prompt, sans-serif',
        zoom: { enabled: false },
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
            png: { filename: 'Summary11_RootCause_Pareto' },
            svg: { filename: 'Summary11_RootCause_Pareto' },
          },
        },
      },
      stroke: { width: [0, 2.8], curve: 'smooth' },
      plotOptions: {
        bar: {
          columnWidth: '54%',
          borderRadius: 6,
          borderRadiusApplication: 'end',
        },
      },
      colors: ['#0d9488', '#e11d48'],
      dataLabels: {
        enabled: true,
        enabledOnSeries: [0],
        offsetY: -8,
        style: { fontSize: '11px', fontWeight: 700, colors: ['#0f766e'] },
        background: { enabled: false },
      },
      markers: {
        size: [0, 5],
        colors: ['#ffffff'],
        strokeColors: '#e11d48',
        strokeWidth: 2.5,
      },
      xaxis: {
        categories,
        labels: {
          rotate: -28,
          rotateAlways: computed.paretoPoints.length > 4,
          trim: false,
          style: { colors: '#475569', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
        },
      },
      yaxis: [
        {
          min: 0,
          title: {
            text: 'จำนวนอุบัติการณ์ (ครั้ง)',
            style: { color: '#475569', fontSize: '11px', fontWeight: 600, fontFamily: 'Prompt, sans-serif' },
          },
          labels: {
            formatter: (val) => Math.round(val).toLocaleString(),
            style: { colors: '#64748b', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
          },
        },
        {
          opposite: true,
          min: 0,
          max: 100,
          tickAmount: 5,
          title: {
            text: 'สัดส่วนสะสม (%)',
            style: { color: '#e11d48', fontSize: '11px', fontWeight: 600, fontFamily: 'Prompt, sans-serif' },
          },
          labels: {
            formatter: (val) => `${Math.round(val)}%`,
            style: { colors: '#e11d48', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
          },
        },
      ],
      annotations: {
        yaxis: [
          {
            y: 80,
            yAxisIndex: 1,
            borderColor: '#f59e0b',
            borderWidth: 1.8,
            strokeDashArray: 5,
            label: {
              borderColor: '#f59e0b',
              position: 'right',
              offsetX: -6,
              offsetY: -6,
              style: {
                color: '#ffffff',
                background: '#f59e0b',
                fontSize: '10.5px',
                fontWeight: 700,
                fontFamily: 'Prompt, sans-serif',
                padding: { left: 6, right: 6, top: 2, bottom: 2 },
              },
              text: 'Pareto 80%',
            },
          },
        ],
      },
      grid: { borderColor: '#f1f5f9', strokeDashArray: 3 },
      legend: { position: 'top', horizontalAlign: 'left', fontFamily: 'Prompt, sans-serif', fontSize: '12px' },
      tooltip: {
        shared: true,
        intersect: false,
        x: {
          formatter: (_val, opts) => computed.paretoPoints[opts?.dataPointIndex]?.name || '',
        },
        y: [
          { formatter: (val) => `${Number(val || 0).toLocaleString()} ครั้ง` },
          { formatter: (val) => `${Number(val || 0).toFixed(1)}% สะสม` },
        ],
      },
    };

    return {
      paretoSeries: [
        { name: 'จำนวนครั้ง', type: 'column', data: counts },
        { name: 'สัดส่วนสะสม (%)', type: 'line', data: cumPcts },
      ],
      paretoOptions: options,
    };
  }, [computed.paretoPoints]);

  const { stackedSeries, stackedOptions } = useMemo(() => {
    const categories = computed.paretoPoints.map((p) => truncateText(p.name, 26));
    const options = {
      chart: {
        type: 'bar',
        stacked: true,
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
            png: { filename: 'Summary11_HAD_vs_NonHAD' },
            svg: { filename: 'Summary11_HAD_vs_NonHAD' },
          },
        },
      },
      plotOptions: {
        bar: {
          horizontal: true,
          barHeight: '62%',
          borderRadius: 4,
        },
      },
      colors: ['#dc2626', '#4f46e5'],
      dataLabels: {
        enabled: true,
        style: { fontSize: '10.5px', fontWeight: 700, colors: ['#ffffff'] },
        formatter: (val) => (val > 0 ? val : ''),
      },
      xaxis: {
        categories,
        labels: { style: { colors: '#64748b', fontSize: '11px', fontFamily: 'Prompt, sans-serif' } },
      },
      yaxis: {
        labels: {
          maxWidth: 190,
          style: { colors: '#334155', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
        },
      },
      grid: { borderColor: '#f1f5f9', xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
      legend: { position: 'top', horizontalAlign: 'left', fontFamily: 'Prompt, sans-serif', fontSize: '12px' },
      tooltip: {
        shared: true,
        intersect: false,
        x: {
          formatter: (_val, opts) => computed.paretoPoints[opts?.dataPointIndex]?.name || '',
        },
        y: {
          formatter: (val) => `${Number(val || 0).toLocaleString()} ครั้ง`,
        },
      },
    };

    return {
      stackedSeries: [
        { name: 'HAD', data: computed.paretoPoints.map((p) => p.had) },
        { name: 'Non-HAD', data: computed.paretoPoints.map((p) => p.nonHad) },
      ],
      stackedOptions: options,
    };
  }, [computed.paretoPoints]);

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
            <Iconify icon="lucide:git-branch" width={20} />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 700, fontSize: 15.5, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
              Pareto วิเคราะห์สาเหตุหลัก (Top 10) &amp; สัดส่วน HAD / Non-HAD
            </Typography>
            <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
              จัดลำดับสาเหตุหลักตามหลัก 80/20 เพื่อโฟกัสการปรับปรุงระบบและงาน CQI
            </Typography>
          </Box>
        </Stack>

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

      <Collapse in={showCharts}>
        <Box sx={{ mt: 2 }}>
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  อุบัติการณ์รวม
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.totalAll.toLocaleString()}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #fecaca' }}>
                <Typography sx={{ fontSize: 11.5, color: '#b91c1c', fontWeight: 600, fontFamily: '"Prompt", sans-serif' }}>
                  กลุ่มยา HAD
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#dc2626', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.hadAll.toLocaleString()}{' '}
                  <Box component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>
                    ({computed.hadPct}%)
                  </Box>
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #c7d2fe' }}>
                <Typography sx={{ fontSize: 11.5, color: '#3730a3', fontWeight: 600, fontFamily: '"Prompt", sans-serif' }}>
                  กลุ่ม Non-HAD
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#4f46e5', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.nonHadAll.toLocaleString()}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #fed7aa' }}>
                <Typography sx={{ fontSize: 11.5, color: '#c2410c', fontWeight: 600, fontFamily: '"Prompt", sans-serif' }}>
                  ความรุนแรงระดับ E–I
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#ea580c', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.severeAll.toLocaleString()}{' '}
                  <Box component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>
                    ({computed.severePct}%)
                  </Box>
                </Typography>
              </Box>
            </Grid>
          </Grid>

          <Grid container spacing={2}>
            <Grid item xs={12} lg={7}>
              <Box sx={{ p: 2, borderRadius: '14px', bgcolor: '#fff', border: '1px solid #e2e8f0', height: '100%' }}>
                <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', mb: 0.5, fontFamily: '"Prompt", sans-serif' }}>
                  Pareto Top 10 สาเหตุความคลาดเคลื่อน
                </Typography>
                {isLoading ? null : computed.paretoPoints.length === 0 ? (
                  <Box sx={{ py: 8, textAlign: 'center', color: '#94a3b8' }}>
                    <Typography variant="body2">ไม่มีข้อมูลสาเหตุในช่วงเวลาที่เลือก</Typography>
                  </Box>
                ) : (
                  <ReactApexChart type="line" series={paretoSeries} options={paretoOptions} height={330} />
                )}
              </Box>
            </Grid>

            <Grid item xs={12} lg={5}>
              <Box sx={{ p: 2, borderRadius: '14px', bgcolor: '#fff', border: '1px solid #e2e8f0', height: '100%' }}>
                <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', mb: 0.5, fontFamily: '"Prompt", sans-serif' }}>
                  แยกสัดส่วน HAD vs Non-HAD (Top 10)
                </Typography>
                {isLoading ? null : computed.paretoPoints.length === 0 ? (
                  <Box sx={{ py: 8, textAlign: 'center', color: '#94a3b8' }}>
                    <Typography variant="body2">ไม่มีข้อมูลในช่วงเวลาที่เลือก</Typography>
                  </Box>
                ) : (
                  <ReactApexChart type="bar" series={stackedSeries} options={stackedOptions} height={330} />
                )}
              </Box>
            </Grid>
          </Grid>
        </Box>
      </Collapse>
    </Card>
  );
}
