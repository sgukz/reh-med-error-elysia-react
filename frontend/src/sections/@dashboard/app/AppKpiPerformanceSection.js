import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import ReactApexChart from 'react-apexcharts';
import { alpha } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';

import Iconify from '../../../components/iconify';
import KpiTargetDialog from './KpiTargetDialog';
import {
  ERROR_TYPE_META,
  OPD_KPI_ERROR_TYPES,
  IPD_KPI_ERROR_TYPES,
  SEVERITY_GROUP_OPTIONS,
} from './dashboardErrorMeta';

KpiCard.propTypes = {
  errorType: PropTypes.number.isRequired,
  wardGroup: PropTypes.oneOf(['OPD', 'IPD']).isRequired,
  seriesData: PropTypes.object,
  unit: PropTypes.string,
  volumeLabel: PropTypes.string,
};

function KpiCard({ errorType, wardGroup, seriesData, unit, volumeLabel }) {
  const meta = ERROR_TYPE_META[errorType] || { en: `Type ${errorType}`, th: '', color: '#0d9488' };
  const targetRate = Number(seriesData?.targetRate ?? 5);
  const note = seriesData?.note || null;
  const points = useMemo(() => (Array.isArray(seriesData?.points) ? seriesData.points : []), [seriesData]);

  // หาปีล่าสุดที่มีข้อมูลอัตรา (volume > 0)
  const latestValid = useMemo(() => {
    for (let i = points.length - 1; i >= 0; i -= 1) {
      if (points[i]?.rate !== null && points[i]?.rate !== undefined) {
        return points[i];
      }
    }
    return null;
  }, [points]);

  const isPass = latestValid ? latestValid.rate < targetRate : null;

  const { chartSeries, chartOptions } = useMemo(() => {
    const categories = points.map((p) => (p.isPartial ? `${p.fiscalYear}*` : String(p.fiscalYear)));
    const volumeValues = points.map((p) => Number(p.volume || 0));
    const rateValues = points.map((p) => (p.rate !== null && p.rate !== undefined ? Number(p.rate) : null));

    const validRates = rateValues.filter((v) => v !== null);
    const maxRate = validRates.length > 0 ? Math.max(...validRates) : 0;
    const yMax = Math.ceil(Math.max(targetRate * 1.25, maxRate * 1.35, 1) * 10) / 10;

    const maxVol = Math.max(...volumeValues, 1);
    const pctText = wardGroup === 'OPD'
      ? ` (<${Number((targetRate / 10).toFixed(2))}%)`
      : '';
    const targetLabel = `< ${targetRate} ครั้ง${unit}${pctText}`;

    const options = {
      chart: {
        type: 'line',
        toolbar: { show: false },
        zoom: { enabled: false },
        fontFamily: 'Prompt, sans-serif',
        animations: { enabled: true, speed: 400 },
      },
      stroke: {
        width: [0, 2.8],
        curve: 'straight',
      },
      plotOptions: {
        bar: {
          columnWidth: '58%',
          borderRadius: 6,
          borderRadiusApplication: 'end',
        },
      },
      colors: ['rgba(20, 184, 166, 0.16)', meta.color],
      dataLabels: {
        enabled: true,
        enabledOnSeries: [1],
        offsetY: -8,
        formatter: (val) => (val === null || val === undefined ? '' : Number(val).toFixed(2)),
        style: {
          fontSize: '11px',
          fontWeight: 700,
          colors: [meta.color],
        },
        background: {
          enabled: false,
        },
      },
      markers: {
        size: [0, 5],
        colors: ['#ffffff'],
        strokeColors: meta.color,
        strokeWidth: 2.5,
        hover: { size: 7 },
      },
      xaxis: {
        categories,
        axisBorder: { color: '#e2e8f0' },
        axisTicks: { show: false },
        labels: {
          style: {
            colors: '#64748b',
            fontSize: '11.5px',
            fontFamily: 'Prompt, sans-serif',
          },
        },
      },
      yaxis: [
        {
          // Series 0 (Volume bars) — ซ่อนแกนเพื่อให้แท่งทำหน้าที่เป็นฉากหลังแสดงปริมาณงาน
          opposite: true,
          show: false,
          min: 0,
          max: maxVol * 1.18,
        },
        {
          // Series 1 (Rate line) — แกนหลักด้านซ้าย
          min: 0,
          max: yMax,
          tickAmount: 4,
          title: {
            text: 'Rate of Med error',
            style: {
              color: '#64748b',
              fontSize: '11px',
              fontWeight: 500,
              fontFamily: 'Prompt, sans-serif',
            },
          },
          labels: {
            formatter: (val) => (Number.isFinite(val) ? Number(val).toFixed(val < 1 ? 2 : 1).replace(/\.0$/, '') : ''),
            style: {
              colors: '#64748b',
              fontSize: '11px',
              fontFamily: 'Prompt, sans-serif',
            },
          },
        },
      ],
      grid: {
        borderColor: '#f1f5f9',
        strokeDashArray: 3,
      },
      legend: { show: false },
      annotations: {
        yaxis: [
          {
            y: targetRate,
            yAxisIndex: 1,
            borderColor: '#b91c1c',
            borderWidth: 2,
            strokeDashArray: 5,
            label: {
              borderColor: '#b91c1c',
              position: 'left',
              textAnchor: 'start',
              offsetX: 8,
              offsetY: -8,
              style: {
                color: '#ffffff',
                background: '#b91c1c',
                fontSize: '11px',
                fontWeight: 600,
                fontFamily: 'Prompt, sans-serif',
                padding: { left: 8, right: 8, top: 3, bottom: 3 },
              },
              text: targetLabel,
            },
          },
        ],
      },
      tooltip: {
        shared: true,
        intersect: false,
        custom: ({ dataPointIndex }) => {
          const pt = points[dataPointIndex];
          if (!pt) return '';
          const fyText = pt.isPartial ? `ปีงบประมาณ ${pt.fiscalYear} (ยังไม่ครบปี)` : `ปีงบประมาณ ${pt.fiscalYear}`;
          const countText = `${Number(pt.count || 0).toLocaleString()} ครั้ง`;
          const volNum = Number(pt.volume || 0);
          if (volNum <= 0 || pt.rate === null) {
            return `
              <div style="padding:10px 12px;font-family:Prompt,sans-serif;font-size:12px;background:#0f172a;color:#f8fafc;border-radius:10px;">
                <div style="font-weight:700;margin-bottom:4px;">${fyText}</div>
                <div>จำนวนอุบัติการณ์: <b>${countText}</b></div>
                <div style="color:#fbbf24;margin-top:4px;">ยังไม่ได้บันทึกปริมาณ${volumeLabel} (ตาราง Summary 10)</div>
              </div>
            `;
          }
          const passBadge = pt.rate < targetRate
            ? '<span style="color:#34d399;font-weight:700;">ผ่านเกณฑ์</span>'
            : '<span style="color:#f87171;font-weight:700;">เกินเป้าหมาย</span>';
          return `
            <div style="padding:10px 12px;font-family:Prompt,sans-serif;font-size:12px;background:#0f172a;color:#f8fafc;border-radius:10px;">
              <div style="font-weight:700;margin-bottom:4px;">${fyText}</div>
              <div>อัตรา: <b>${Number(pt.rate).toFixed(2)}</b> ${unit} (${passBadge})</div>
              <div>จำนวนอุบัติการณ์: <b>${countText}</b></div>
              <div>ปริมาณ${volumeLabel}: <b>${volNum.toLocaleString()}</b></div>
            </div>
          `;
        },
      },
    };

    return {
      chartSeries: [
        { name: `ปริมาณ${volumeLabel}`, type: 'column', data: volumeValues },
        { name: 'อัตราความคลาดเคลื่อน', type: 'line', data: rateValues },
      ],
      chartOptions: options,
    };
  }, [points, targetRate, meta.color, wardGroup, unit, volumeLabel]);

  return (
    <Card
      sx={{
        p: 2.5,
        height: '100%',
        borderRadius: '18px',
        bgcolor: 'rgba(255, 255, 255, 0.92)',
        border: '1px solid rgba(226, 232, 240, 0.9)',
        borderTop: `3px solid ${meta.color}`,
        boxShadow: '0 8px 24px -10px rgba(15, 23, 42, 0.08)',
        fontFamily: '"Prompt", sans-serif',
      }}
    >
      {/* Top row */}
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
        <Box>
          <Typography
            sx={{
              fontFamily: '"Prompt", sans-serif',
              fontWeight: 700,
              fontSize: 17,
              color: meta.color,
              lineHeight: 1.2,
            }}
          >
            {meta.en}
          </Typography>
          <Typography
            sx={{
              fontFamily: '"Prompt", sans-serif',
              fontSize: 12.5,
              color: '#64748b',
              mt: 0.4,
            }}
          >
            {meta.th} · {wardGroup === 'OPD' ? 'ผู้ป่วยนอก' : 'ผู้ป่วยใน'} · เป้าหมาย &lt; {targetRate}
          </Typography>
        </Box>

        <Stack alignItems="flex-end" spacing={0.25}>
          <Typography
            sx={{
              fontFamily: '"Prompt", sans-serif',
              fontWeight: 800,
              fontSize: 26,
              lineHeight: 1,
              color: isPass === null ? '#94a3b8' : isPass ? '#059669' : '#dc2626',
            }}
          >
            {latestValid ? Number(latestValid.rate).toFixed(2) : '-'}
          </Typography>
          <Typography sx={{ fontSize: 11.5, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
            {latestValid ? `ปี ${latestValid.fiscalYear}${latestValid.isPartial ? '*' : ''}` : 'ยังไม่มีตัวหาร'}
          </Typography>
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.5}
            sx={{
              mt: 0.25,
              px: 1,
              py: 0.2,
              borderRadius: '999px',
              bgcolor: isPass === null
                ? 'rgba(148, 163, 184, 0.14)'
                : isPass
                  ? 'rgba(16, 185, 129, 0.12)'
                  : 'rgba(239, 68, 68, 0.12)',
            }}
          >
            <Box
              sx={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: isPass === null ? '#94a3b8' : isPass ? '#10b981' : '#ef4444',
              }}
            />
            <Typography
              sx={{
                fontSize: 11.5,
                fontWeight: 700,
                color: isPass === null ? '#64748b' : isPass ? '#047857' : '#b91c1c',
                fontFamily: '"Prompt", sans-serif',
              }}
            >
              {isPass === null ? 'รอข้อมูลตัวหาร' : isPass ? 'ผ่าน' : 'ไม่ผ่าน'}
            </Typography>
          </Stack>
        </Stack>
      </Stack>

      {/* Optional Note Pill */}
      {note && (
        <Box
          sx={{
            mt: 1.5,
            display: 'inline-block',
            px: 1.25,
            py: 0.4,
            borderRadius: '8px',
            bgcolor: alpha(meta.color, 0.08),
            color: '#334155',
            fontSize: 11.5,
            fontFamily: '"Prompt", sans-serif',
          }}
        >
          {note}
        </Box>
      )}

      {/* Combo Chart */}
      <Box sx={{ mt: 1 }}>
        <ReactApexChart type="line" series={chartSeries} options={chartOptions} height={225} />
      </Box>
    </Card>
  );
}

AppKpiPerformanceSection.propTypes = {
  kpiData: PropTypes.object,
  targets: PropTypes.array,
  severityGroup: PropTypes.string.isRequired,
  onSeverityGroupChange: PropTypes.func.isRequired,
  isAdmin: PropTypes.bool,
  onSaveTargets: PropTypes.func,
  loading: PropTypes.bool,
};

export default function AppKpiPerformanceSection({
  kpiData,
  targets = [],
  severityGroup,
  onSeverityGroupChange,
  isAdmin = false,
  onSaveTargets,
  loading = false,
}) {
  const [wardGroup, setWardGroup] = useState('OPD');
  const [dialogOpen, setDialogOpen] = useState(false);

  const activeKpi = kpiData?.[wardGroup] || null;
  const errorTypes = wardGroup === 'OPD' ? OPD_KPI_ERROR_TYPES : IPD_KPI_ERROR_TYPES;
  const unit = activeKpi?.unit || (wardGroup === 'OPD' ? 'ต่อ 1,000 ใบสั่งยา' : 'ต่อ 1,000 วันนอน');
  const volumeLabel = activeKpi?.volumeLabel || (wardGroup === 'OPD' ? 'ใบสั่งยา' : 'วันนอน');

  return (
    <Box sx={{ fontFamily: '"Prompt", sans-serif' }}>
      {/* Section Banner Header */}
      <Box
        sx={{
          mb: 2.5,
          px: { xs: 2, sm: 3 },
          py: 2,
          borderRadius: '18px',
          background: 'linear-gradient(135deg, #0f766e 0%, #0d9488 55%, #1d4ed8 100%)',
          color: '#ffffff',
          boxShadow: '0 10px 24px -10px rgba(15, 118, 110, 0.45)',
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          alignItems={{ xs: 'flex-start', md: 'center' }}
          justifyContent="space-between"
          spacing={2}
        >
          <Box>
            <Typography
              variant="h6"
              sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 700, letterSpacing: '0.01em' }}
            >
              Performance : Medication Error, {wardGroup}
            </Typography>
            <Typography sx={{ fontSize: 12.5, opacity: 0.9, fontFamily: '"Prompt", sans-serif' }}>
              อัตราความคลาดเคลื่อนทางยา{unit} แยกรายประเภทเทียบเกณฑ์เป้าหมาย
            </Typography>
          </Box>

          <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.25}>
            {/* OPD / IPD Toggle */}
            <ToggleButtonGroup
              size="small"
              exclusive
              value={wardGroup}
              onChange={(_, val) => {
                if (val) setWardGroup(val);
              }}
              sx={{
                bgcolor: 'rgba(255, 255, 255, 0.16)',
                borderRadius: '10px',
                p: 0.35,
                '& .MuiToggleButton-root': {
                  border: 0,
                  borderRadius: '8px !important',
                  color: 'rgba(255,255,255,0.85)',
                  fontFamily: '"Prompt", sans-serif',
                  fontWeight: 600,
                  fontSize: 12.5,
                  px: 1.75,
                  py: 0.5,
                  '&.Mui-selected': {
                    bgcolor: '#ffffff',
                    color: '#0f766e',
                    '&:hover': { bgcolor: '#f8fafc' },
                  },
                },
              }}
            >
              <ToggleButton value="OPD">OPD (ผู้ป่วยนอก)</ToggleButton>
              <ToggleButton value="IPD">IPD (ผู้ป่วยใน)</ToggleButton>
            </ToggleButtonGroup>

            {/* Severity Filter */}
            <FormControl size="small">
              <Select
                value={severityGroup}
                onChange={(e) => onSeverityGroupChange(e.target.value)}
                sx={{
                  minWidth: 150,
                  bgcolor: 'rgba(255, 255, 255, 0.95)',
                  borderRadius: '10px',
                  fontFamily: '"Prompt", sans-serif',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#0f172a',
                  '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
                }}
              >
                {SEVERITY_GROUP_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value} sx={{ fontFamily: '"Prompt", sans-serif', fontSize: 13 }}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Admin Target Config Button */}
            {isAdmin && (
              <Button
                size="medium"
                variant="contained"
                startIcon={<Iconify icon="lucide:sliders-horizontal" width={17} />}
                onClick={() => setDialogOpen(true)}
                sx={{
                  bgcolor: '#f59e0b',
                  color: '#ffffff',
                  fontFamily: '"Prompt", sans-serif',
                  fontWeight: 700,
                  fontSize: 13,
                  px: 2,
                  py: 0.8,
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.35)',
                  boxShadow: '0 4px 14px rgba(245, 158, 11, 0.45)',
                  '&:hover': {
                    bgcolor: '#d97706',
                    boxShadow: '0 6px 18px rgba(217, 119, 6, 0.5)',
                  },
                }}
              >
                ตั้งค่าเป้าหมาย KPI
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>

      {/* KPI Cards Grid */}
      {loading ? (
        <Grid container spacing={2.5}>
          {errorTypes.map((et) => (
            <Grid item xs={12} md={6} key={et}>
              <Skeleton variant="rounded" height={330} sx={{ borderRadius: '18px' }} />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Grid container spacing={2.5}>
          {errorTypes.map((et) => (
            <Grid item xs={12} md={6} key={`${wardGroup}-${et}`}>
              <KpiCard
                errorType={et}
                wardGroup={wardGroup}
                seriesData={activeKpi?.series?.[et]}
                unit={unit}
                volumeLabel={volumeLabel}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {/* Admin Edit Dialog */}
      {isAdmin && (
        <KpiTargetDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          targets={targets}
          onSave={onSaveTargets}
        />
      )}
    </Box>
  );
}
