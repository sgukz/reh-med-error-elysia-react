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
import Collapse from '@mui/material/Collapse';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';

import Iconify from '../../components/iconify';
import { ERROR_TYPE_META } from '../@dashboard/app/dashboardErrorMeta';

const ERROR_TYPE_LIST = [1, 6, 5, 2, 3, 4];

const DEFAULT_TARGETS = {
  OPD: { 1: 5, 6: 2, 5: 5, 2: 1, 3: 2, 4: 2 },
  IPD: { 1: 5, 6: 2, 5: 5, 2: 1, 3: 2, 4: 2 },
};

ReportSummary10Charts.propTypes = {
  fiscalYear: PropTypes.number.isRequired,
  months: PropTypes.array.isRequired,
  aggregates: PropTypes.object.isRequired,
  getCellValue: PropTypes.func.isRequired,
  kpiTargets: PropTypes.array,
  isLoading: PropTypes.bool,
};

export default function ReportSummary10Charts({
  fiscalYear,
  months,
  aggregates,
  getCellValue,
  kpiTargets = [],
  isLoading = false,
}) {
  const [showCharts, setShowCharts] = useState(true);
  const [wardGroup, setWardGroup] = useState('OPD');
  const [alertField, setAlertField] = useState('total'); // 'total' | 'had' | 'nonHad'
  const [selectedErrorType, setSelectedErrorType] = useState('ALL'); // 'ALL' | 1..6

  const volumeField = wardGroup === 'OPD' ? 'opd' : 'ipd';
  const unitLabel = wardGroup === 'OPD' ? 'ต่อ 1,000 ใบสั่งยา' : 'ต่อ 1,000 วันนอน';
  const volumeLabel = wardGroup === 'OPD' ? 'ใบสั่งยา' : 'วันนอน';

  // Map KPI targets from backend (fallback to defaults)
  const targetMap = useMemo(() => {
    const map = {
      OPD: { ...DEFAULT_TARGETS.OPD },
      IPD: { ...DEFAULT_TARGETS.IPD },
    };
    (kpiTargets || []).forEach((t) => {
      if ((t.ward_group === 'OPD' || t.ward_group === 'IPD') && Number.isFinite(Number(t.target_rate))) {
        map[t.ward_group][Number(t.error_type)] = Number(t.target_rate);
      }
    });
    return map;
  }, [kpiTargets]);

  // คำนวณข้อมูลรายเดือน 12 เดือน (ต.ค.–ก.ย.) + สรุป 6 ประเภททั้งปี
  const computed = useMemo(() => {
    const agg = aggregates?.[wardGroup];
    if (!agg) {
      return {
        totalVolume: 0,
        totalErrors: 0,
        annualRate: null,
        peakMonth: null,
        monthlyPoints: [],
        typeSummaries: [],
      };
    }

    let totalVolume = 0;
    let totalErrors = 0;

    const monthlyPoints = months.map((m) => {
      const vol = Number(getCellValue(m.year, m.month, volumeField) || 0);
      totalVolume += vol;

      let count = 0;
      if (selectedErrorType === 'ALL') {
        const mAgg = agg.perMonth.get(m.month) || { had: 0, nonHad: 0, total: 0 };
        count = Number(mAgg[alertField] || 0);
      } else {
        const c = agg.perCell.get(`${selectedErrorType}-${m.month}`) || { had: 0, nonHad: 0, total: 0 };
        count = Number(c[alertField] || 0);
      }
      totalErrors += count;

      const rate = vol > 0 ? Math.round(((count * 1000) / vol) * 100) / 100 : null;
      return {
        label: m.label,
        month: m.month,
        year: m.year,
        volume: vol,
        count,
        rate,
      };
    });

    const annualRate = totalVolume > 0 ? Math.round(((totalErrors * 1000) / totalVolume) * 100) / 100 : null;

    let peakMonth = null;
    monthlyPoints.forEach((pt) => {
      if (pt.rate !== null && (peakMonth === null || pt.rate > peakMonth.rate)) {
        peakMonth = pt;
      }
    });

    // สรุปอัตราเฉลี่ยทั้งปีของแต่ละ Error Type (6 ประเภท)
    const typeSummaries = ERROR_TYPE_LIST.map((etId) => {
      const tAgg = agg.perType.get(etId) || { had: 0, nonHad: 0, total: 0 };
      const count = Number(tAgg[alertField] || 0);
      const rate = totalVolume > 0 ? Math.round(((count * 1000) / totalVolume) * 100) / 100 : null;
      const target = targetMap[wardGroup][etId] ?? 5;
      return {
        id: etId,
        meta: ERROR_TYPE_META[etId],
        count,
        rate,
        target,
        isPass: rate === null ? null : rate < target,
      };
    });

    return {
      totalVolume,
      totalErrors,
      annualRate,
      peakMonth,
      monthlyPoints,
      typeSummaries,
    };
  }, [aggregates, wardGroup, months, getCellValue, volumeField, selectedErrorType, alertField, targetMap]);

  const activeTarget = selectedErrorType === 'ALL' ? null : (targetMap[wardGroup][selectedErrorType] ?? null);
  const activeColor = selectedErrorType === 'ALL'
    ? (wardGroup === 'OPD' ? '#0d9488' : '#303f9f')
    : (ERROR_TYPE_META[selectedErrorType]?.color || '#0d9488');

  const { comboSeries, comboOptions } = useMemo(() => {
    const categories = computed.monthlyPoints.map((p) => p.label);
    const volumes = computed.monthlyPoints.map((p) => p.volume);
    const rates = computed.monthlyPoints.map((p) => p.rate);

    const validRates = rates.filter((v) => v !== null);
    const maxRate = validRates.length > 0 ? Math.max(...validRates) : 0;
    const baseMax = activeTarget !== null ? Math.max(activeTarget * 1.25, maxRate * 1.3, 1) : Math.max(maxRate * 1.3, 1);
    const yMax = Math.ceil(baseMax * 10) / 10;
    const maxVol = Math.max(...volumes, 1);

    const annotations = activeTarget !== null
      ? {
          yaxis: [
            {
              y: activeTarget,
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
                text: `เป้าหมาย < ${activeTarget} ${unitLabel}`,
              },
            },
          ],
        }
      : { yaxis: [] };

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
            png: { filename: `Summary10_${wardGroup}_FY${fiscalYear}` },
            svg: { filename: `Summary10_${wardGroup}_FY${fiscalYear}` },
          },
        },
      },
      stroke: {
        width: [0, 3],
        curve: 'smooth',
      },
      plotOptions: {
        bar: {
          columnWidth: '54%',
          borderRadius: 6,
          borderRadiusApplication: 'end',
        },
      },
      colors: ['rgba(20, 184, 166, 0.18)', activeColor],
      dataLabels: {
        enabled: true,
        enabledOnSeries: [1],
        offsetY: -8,
        formatter: (val) => (val === null || val === undefined ? '' : Number(val).toFixed(2)),
        style: {
          fontSize: '11px',
          fontWeight: 700,
          colors: [activeColor],
        },
        background: { enabled: false },
      },
      markers: {
        size: [0, 5],
        colors: ['#ffffff'],
        strokeColors: activeColor,
        strokeWidth: 2.5,
        hover: { size: 7 },
      },
      xaxis: {
        categories,
        axisBorder: { color: '#e2e8f0' },
        axisTicks: { show: false },
        labels: {
          style: { colors: '#475569', fontSize: '12px', fontFamily: 'Prompt, sans-serif' },
        },
      },
      yaxis: [
        {
          opposite: true,
          show: true,
          min: 0,
          max: maxVol * 1.18,
          title: {
            text: `ปริมาณ${volumeLabel}`,
            style: { color: '#94a3b8', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
          },
          labels: {
            formatter: (val) => (val >= 1000 ? `${(val / 1000).toFixed(0)}K` : Math.round(val).toString()),
            style: { colors: '#94a3b8', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
          },
        },
        {
          min: 0,
          max: yMax,
          tickAmount: 4,
          title: {
            text: `อัตรา (${unitLabel})`,
            style: { color: '#475569', fontSize: '11px', fontWeight: 600, fontFamily: 'Prompt, sans-serif' },
          },
          labels: {
            formatter: (val) => (Number.isFinite(val) ? Number(val).toFixed(val < 1 ? 2 : 1).replace(/\.0$/, '') : ''),
            style: { colors: '#475569', fontSize: '11px', fontFamily: 'Prompt, sans-serif' },
          },
        },
      ],
      grid: {
        borderColor: '#f1f5f9',
        strokeDashArray: 3,
      },
      legend: {
        show: true,
        position: 'top',
        horizontalAlign: 'left',
        fontFamily: 'Prompt, sans-serif',
        fontSize: '12px',
      },
      annotations,
      tooltip: {
        shared: true,
        intersect: false,
        custom: ({ dataPointIndex }) => {
          const pt = computed.monthlyPoints[dataPointIndex];
          if (!pt) return '';
          const volStr = Number(pt.volume || 0).toLocaleString();
          const cntStr = Number(pt.count || 0).toLocaleString();
          if (pt.rate === null) {
            return `
              <div style="padding:10px 12px;font-family:Prompt,sans-serif;font-size:12px;background:#0f172a;color:#f8fafc;border-radius:10px;">
                <div style="font-weight:700;margin-bottom:4px;">เดือน ${pt.label} ${pt.year + 543}</div>
                <div>จำนวนอุบัติการณ์: <b>${cntStr} ครั้ง</b></div>
                <div style="color:#fbbf24;margin-top:4px;">ยังไม่ได้บันทึกปริมาณ${volumeLabel}ใน TABLE 0</div>
              </div>
            `;
          }
          let statusHtml = '';
          if (activeTarget !== null) {
            statusHtml = pt.rate < activeTarget
              ? ' (<span style="color:#34d399;font-weight:700;">ผ่านเกณฑ์</span>)'
              : ' (<span style="color:#f87171;font-weight:700;">เกินเป้าหมาย</span>)';
          }
          return `
            <div style="padding:10px 12px;font-family:Prompt,sans-serif;font-size:12px;background:#0f172a;color:#f8fafc;border-radius:10px;">
              <div style="font-weight:700;margin-bottom:4px;">เดือน ${pt.label} ${pt.year + 543}</div>
              <div>อัตรา: <b>${pt.rate.toFixed(2)}</b> ${unitLabel}${statusHtml}</div>
              <div>จำนวนอุบัติการณ์: <b>${cntStr} ครั้ง</b></div>
              <div>ปริมาณ${volumeLabel}: <b>${volStr}</b></div>
            </div>
          `;
        },
      },
    };

    return {
      comboSeries: [
        { name: `ปริมาณ${volumeLabel}`, type: 'column', data: volumes },
        { name: `อัตราความคลาดเคลื่อน (${unitLabel})`, type: 'line', data: rates },
      ],
      comboOptions: options,
    };
  }, [computed.monthlyPoints, activeTarget, activeColor, unitLabel, volumeLabel, wardGroup, fiscalYear]);

  const selectedTitle = selectedErrorType === 'ALL'
    ? 'รวมทุกประเภท Error (6 ประเภท)'
    : `${ERROR_TYPE_META[selectedErrorType]?.en} (${ERROR_TYPE_META[selectedErrorType]?.th})`;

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
      {/* Top Bar */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        alignItems={{ xs: 'flex-start', md: 'center' }}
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
            <Iconify icon="lucide:trending-up" width={20} />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 700, fontSize: 15.5, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
              กราฟแนวโน้มรายเดือน — ปีงบประมาณ {fiscalYear}
            </Typography>
            <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
              เปรียบเทียบปริมาณงานและอัตราความคลาดเคลื่อนรายเดือน (ต.ค.–ก.ย.) พร้อมดาวน์โหลดเป็น PNG/SVG
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={wardGroup}
            onChange={(_, val) => {
              if (val) setWardGroup(val);
            }}
            sx={{ bgcolor: '#fff' }}
          >
            <ToggleButton value="OPD" sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 600, px: 1.5 }}>
              OPD (ใบสั่งยา)
            </ToggleButton>
            <ToggleButton value="IPD" sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 600, px: 1.5 }}>
              IPD (วันนอน)
            </ToggleButton>
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={alertField}
            onChange={(_, val) => {
              if (val) setAlertField(val);
            }}
            sx={{ bgcolor: '#fff' }}
          >
            <ToggleButton value="total" sx={{ fontFamily: '"Prompt", sans-serif', fontSize: 12, px: 1.25 }}>
              รวม
            </ToggleButton>
            <ToggleButton value="had" sx={{ fontFamily: '"Prompt", sans-serif', fontSize: 12, px: 1.25 }}>
              HAD
            </ToggleButton>
            <ToggleButton value="nonHad" sx={{ fontFamily: '"Prompt", sans-serif', fontSize: 12, px: 1.25 }}>
              Non-HAD
            </ToggleButton>
          </ToggleButtonGroup>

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
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  ปริมาณ{volumeLabel}รวมทั้งปี ({wardGroup})
                </Typography>
                <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#0f172a', fontFamily: '"Prompt", sans-serif', mt: 0.25 }}>
                  {computed.totalVolume.toLocaleString()}
                </Typography>
              </Box>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  อัตราเฉลี่ยทั้งปี ({selectedErrorType === 'ALL' ? 'ทุกประเภท' : ERROR_TYPE_META[selectedErrorType]?.th})
                </Typography>
                <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mt: 0.25 }}>
                  <Typography sx={{ fontSize: 22, fontWeight: 800, color: activeColor, fontFamily: '"Prompt", sans-serif' }}>
                    {computed.annualRate !== null ? computed.annualRate.toFixed(2) : '-'}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                    {unitLabel} ({computed.totalErrors.toLocaleString()} ครั้ง)
                  </Typography>
                </Stack>
              </Box>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
                <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                  เดือนที่อัตราสูงสุด (Peak Month)
                </Typography>
                <Stack direction="row" alignItems="baseline" spacing={1} sx={{ mt: 0.25 }}>
                  <Typography sx={{ fontSize: 22, fontWeight: 800, color: '#dc2626', fontFamily: '"Prompt", sans-serif' }}>
                    {computed.peakMonth ? computed.peakMonth.label : '-'}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: '#64748b', fontFamily: '"Prompt", sans-serif' }}>
                    {computed.peakMonth
                      ? `${computed.peakMonth.rate.toFixed(2)} ${unitLabel} (${computed.peakMonth.count} ครั้ง)`
                      : 'ยังไม่มีข้อมูลตัวหาร'}
                  </Typography>
                </Stack>
              </Box>
            </Grid>
          </Grid>

          {/* Main 2-column Chart Area */}
          <Grid container spacing={2}>
            {/* Left: Monthly Combo Chart */}
            <Grid item xs={12} lg={8}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '14px',
                  bgcolor: '#fff',
                  border: '1px solid #e2e8f0',
                  height: '100%',
                }}
              >
                <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                    {selectedTitle}
                  </Typography>
                  {selectedErrorType !== 'ALL' && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setSelectedErrorType('ALL')}
                      sx={{ fontFamily: '"Prompt", sans-serif', fontSize: 12 }}
                    >
                      กลับไปดูรวมทุกประเภท
                    </Button>
                  )}
                </Stack>

                {!isLoading && (
                  <ReactApexChart type="line" series={comboSeries} options={comboOptions} height={300} />
                )}
              </Box>
            </Grid>

            {/* Right: 6-Type Annual Rate Selector List */}
            <Grid item xs={12} lg={4}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '14px',
                  bgcolor: '#fff',
                  border: '1px solid #e2e8f0',
                  height: '100%',
                }}
              >
                <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                  อัตราเฉลี่ยทั้งปีแยก 6 ประเภท
                </Typography>
                <Typography sx={{ fontSize: 11.5, color: '#64748b', mb: 1.5, fontFamily: '"Prompt", sans-serif' }}>
                  คลิกแต่ละประเภทเพื่อดูแนวโน้มรายเดือนเทียบเกณฑ์เป้าหมาย
                </Typography>

                <Stack spacing={1}>
                  {computed.typeSummaries.map((item) => {
                    const isSelected = selectedErrorType === item.id;
                    const barPct = item.rate !== null
                      ? Math.min((item.rate / Math.max(item.target * 1.4, 1)) * 100, 100)
                      : 0;
                    return (
                      <Box
                        key={item.id}
                        onClick={() => setSelectedErrorType(isSelected ? 'ALL' : item.id)}
                        sx={{
                          p: 1.25,
                          borderRadius: '10px',
                          cursor: 'pointer',
                          border: isSelected ? `1.5px solid ${item.meta.color}` : '1px solid #e2e8f0',
                          bgcolor: isSelected ? alpha(item.meta.color, 0.06) : '#f8fafc',
                          transition: 'all 150ms ease',
                          '&:hover': {
                            borderColor: item.meta.color,
                            bgcolor: alpha(item.meta.color, 0.05),
                          },
                        }}
                      >
                        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ minWidth: 0 }}>
                            <Box sx={{ width: 9, height: 9, borderRadius: '3px', bgcolor: item.meta.color, flexShrink: 0 }} />
                            <Typography
                              noWrap
                              sx={{ fontSize: 12.5, fontWeight: 600, color: '#1e293b', fontFamily: '"Prompt", sans-serif' }}
                            >
                              {item.meta.th}
                            </Typography>
                          </Stack>

                          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ flexShrink: 0 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                              {item.rate !== null ? item.rate.toFixed(2) : '-'}
                            </Typography>
                            <Chip
                              size="small"
                              label={item.isPass === null ? 'รอตัวหาร' : item.isPass ? `< ${item.target} ผ่าน` : `≥ ${item.target} เกิน`}
                              sx={{
                                height: 20,
                                fontSize: 10.5,
                                fontWeight: 700,
                                fontFamily: '"Prompt", sans-serif',
                                bgcolor: item.isPass === null
                                  ? 'rgba(148, 163, 184, 0.16)'
                                  : item.isPass
                                    ? 'rgba(16, 185, 129, 0.14)'
                                    : 'rgba(239, 68, 68, 0.14)',
                                color: item.isPass === null
                                  ? '#64748b'
                                  : item.isPass
                                    ? '#047857'
                                    : '#b91c1c',
                              }}
                            />
                          </Stack>
                        </Stack>

                        {/* Mini progress bar */}
                        <Box sx={{ mt: 0.75, height: 5, borderRadius: 99, bgcolor: '#e2e8f0', overflow: 'hidden' }}>
                          <Box
                            sx={{
                              width: `${barPct}%`,
                              height: '100%',
                              borderRadius: 99,
                              bgcolor: item.isPass === false ? '#ef4444' : item.meta.color,
                              transition: 'width 300ms ease',
                            }}
                          />
                        </Box>
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            </Grid>
          </Grid>
        </Box>
      </Collapse>
    </Card>
  );
}
