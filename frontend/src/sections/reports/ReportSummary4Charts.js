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

function shortDrugName(name, max = 18) {
  const s = String(name || '').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

ReportSummary4Charts.propTypes = {
  rows: PropTypes.array.isRequired,
  pairType: PropTypes.string.isRequired,
  isLoading: PropTypes.bool,
};

export default function ReportSummary4Charts({ rows = [], pairType, isLoading = false }) {
  const [showCharts, setShowCharts] = useState(true);

  const computed = useMemo(() => {
    const sorted = [...rows]
      .map((r) => ({
        drugRight: String(r.drug_right || '-').trim(),
        drugWrong: String(r.drug_wrong || '-').trim(),
        count: Number(r.count || 0),
      }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);

    const totalCount = sorted.reduce((sum, r) => sum + r.count, 0);
    const top10 = sorted.slice(0, 10);
    const top10Sum = top10.reduce((sum, r) => sum + r.count, 0);
    const top10Share = totalCount > 0 ? Math.round((top10Sum / totalCount) * 1000) / 10 : 0;

    let running = 0;
    const paretoPoints = top10.map((item, idx) => {
      running += item.count;
      const cumPct = totalCount > 0 ? Math.round((running / totalCount) * 1000) / 10 : 0;
      return {
        ...item,
        rank: idx + 1,
        shortLabel: `#${idx + 1} ${shortDrugName(item.drugRight, 14)} → ${shortDrugName(item.drugWrong, 14)}`,
        fullLabel: `${item.drugRight} → ${item.drugWrong}`,
        cumPct,
      };
    });

    return {
      totalPairs: sorted.length,
      totalCount,
      top10Share,
      paretoPoints,
    };
  }, [rows]);

  const { chartSeries, chartOptions } = useMemo(() => {
    const categories = computed.paretoPoints.map((p) => p.shortLabel);
    const counts = computed.paretoPoints.map((p) => p.count);
    const cumPcts = computed.paretoPoints.map((p) => p.cumPct);

    const pairLabel = pairType === 'dispensing' ? 'จัดคลาดเคลื่อน' : 'คีย์คลาดเคลื่อน';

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
            png: { filename: `Summary4_LASA_Pareto_${pairType}` },
            svg: { filename: `Summary4_LASA_Pareto_${pairType}` },
          },
        },
      },
      stroke: {
        width: [0, 2.8],
        curve: 'smooth',
      },
      plotOptions: {
        bar: {
          columnWidth: '52%',
          borderRadius: 6,
          borderRadiusApplication: 'end',
        },
      },
      colors: ['#0d9488', '#e11d48'],
      dataLabels: {
        enabled: true,
        enabledOnSeries: [0],
        offsetY: -8,
        style: {
          fontSize: '11px',
          fontWeight: 700,
          colors: ['#0f766e'],
        },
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
          style: {
            colors: '#475569',
            fontSize: '11px',
            fontFamily: 'Prompt, sans-serif',
          },
        },
      },
      yaxis: [
        {
          min: 0,
          title: {
            text: `จำนวนครั้ง (${pairLabel})`,
            style: { color: '#475569', fontSize: '11.5px', fontWeight: 600, fontFamily: 'Prompt, sans-serif' },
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
            style: { color: '#e11d48', fontSize: '11.5px', fontWeight: 600, fontFamily: 'Prompt, sans-serif' },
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
      grid: {
        borderColor: '#f1f5f9',
        strokeDashArray: 3,
      },
      legend: {
        position: 'top',
        horizontalAlign: 'left',
        fontFamily: 'Prompt, sans-serif',
        fontSize: '12px',
      },
      tooltip: {
        shared: true,
        intersect: false,
        x: {
          formatter: (_val, opts) => computed.paretoPoints[opts?.dataPointIndex]?.fullLabel || '',
        },
        y: [
          { formatter: (val) => `${Number(val || 0).toLocaleString()} ครั้ง` },
          { formatter: (val) => `${Number(val || 0).toFixed(1)}% สะสม` },
        ],
      },
    };

    return {
      chartSeries: [
        { name: 'จำนวนอุบัติการณ์ (ครั้ง)', type: 'column', data: counts },
        { name: 'สัดส่วนสะสม (%)', type: 'line', data: cumPcts },
      ],
      chartOptions: options,
    };
  }, [computed.paretoPoints, pairType]);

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
            <Iconify icon="lucide:pill" width={20} />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 700, fontSize: 15.5, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
              Pareto Top 10 คู่ยา LASA ({pairType === 'dispensing' ? 'จัดคลาดเคลื่อน' : 'คีย์คลาดเคลื่อน'})
            </Typography>
            <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
              แสดงคู่ยาที่พบคลาดเคลื่อนสูงสุด 10 อันดับแรกพร้อมเส้นสัดส่วนสะสม 80/20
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
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  จำนวนคู่ยาที่พบทั้งหมด
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.totalPairs.toLocaleString()} คู่
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  อุบัติการณ์รวมทั้งหมด
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0d9488', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.totalCount.toLocaleString()} ครั้ง
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #fecdd3' }}>
                <Typography sx={{ fontSize: 11.5, color: '#be123c', fontWeight: 600, fontFamily: '"Prompt", sans-serif' }}>
                  สัดส่วน Top 10 คู่ยาแรก
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#e11d48', fontFamily: '"Prompt", sans-serif' }}>
                  {computed.top10Share.toFixed(1)}%
                </Typography>
              </Box>
            </Grid>
          </Grid>

          <Box sx={{ p: 2, borderRadius: '14px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
            {isLoading ? null : computed.paretoPoints.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center', color: '#94a3b8' }}>
                <Typography variant="body2">ไม่มีข้อมูลคู่ยาคลาดเคลื่อนในช่วงเวลาที่เลือก</Typography>
              </Box>
            ) : (
              <ReactApexChart type="line" series={chartSeries} options={chartOptions} height={330} />
            )}
          </Box>
        </Box>
      </Collapse>
    </Card>
  );
}
