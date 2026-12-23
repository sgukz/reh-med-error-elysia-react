import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import LoadingButton from '@mui/lab/LoadingButton';

import {
  ERROR_TYPE_META,
  OPD_KPI_ERROR_TYPES,
  IPD_KPI_ERROR_TYPES,
} from './dashboardErrorMeta';

KpiTargetDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  targets: PropTypes.array,
  onSave: PropTypes.func.isRequired,
};

export default function KpiTargetDialog({ open, onClose, targets = [], onSave }) {
  const [tab, setTab] = useState('OPD');
  const [formMap, setFormMap] = useState({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const next = {};
    const seedList = [
      ...OPD_KPI_ERROR_TYPES.map((et) => ({ ward_group: 'OPD', error_type: et, target_rate: 5, note: '' })),
      ...IPD_KPI_ERROR_TYPES.map((et) => ({ ward_group: 'IPD', error_type: et, target_rate: 5, note: '' })),
    ];
    seedList.forEach((item) => {
      next[`${item.ward_group}_${item.error_type}`] = {
        ward_group: item.ward_group,
        error_type: item.error_type,
        target_rate: String(item.target_rate),
        note: '',
      };
    });
    (targets || []).forEach((t) => {
      const key = `${t.ward_group}_${Number(t.error_type)}`;
      if (next[key]) {
        next[key] = {
          ward_group: t.ward_group,
          error_type: Number(t.error_type),
          target_rate: String(t.target_rate ?? 5),
          note: t.note ?? '',
        };
      }
    });
    setFormMap(next);
    setErrorMsg('');
  }, [open, targets]);

  const activeErrorTypes = tab === 'OPD' ? OPD_KPI_ERROR_TYPES : IPD_KPI_ERROR_TYPES;

  const handleChange = (wardGroup, errorType, field, value) => {
    const key = `${wardGroup}_${errorType}`;
    setFormMap((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value,
      },
    }));
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    const rows = [];
    const entries = Object.values(formMap);

    for (let i = 0; i < entries.length; i += 1) {
      const item = entries[i];
      const numRate = Number(item.target_rate);
      if (!Number.isFinite(numRate) || numRate <= 0 || numRate > 1000) {
        const meta = ERROR_TYPE_META[item.error_type];
        setErrorMsg(`เกณฑ์เป้าหมายของ ${item.ward_group} - ${meta?.en || item.error_type} ต้องมากกว่า 0 และไม่เกิน 1,000`);
        return;
      }
      const trimmedNote = String(item.note || '').trim();
      if (trimmedNote.length > 255) {
        setErrorMsg('ข้อความหมายเหตุต้องยาวไม่เกิน 255 ตัวอักษร');
        return;
      }
      rows.push({
        ward_group: item.ward_group,
        error_type: item.error_type,
        target_rate: Math.round(numRate * 100) / 100,
        note: trimmedNote || null,
      });
    }

    try {
      setSaving(true);
      await onSave(rows);
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.statusMessage || 'ไม่สามารถบันทึกเกณฑ์เป้าหมายได้ กรุณาลองใหม่';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 700 }}>
        ตั้งค่าเกณฑ์เป้าหมาย KPI ความคลาดเคลื่อนทางยา
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" sx={{ color: '#64748b', mb: 2, fontFamily: '"Prompt", sans-serif' }}>
          กำหนดเกณฑ์เป้าหมาย (&lt; ค่าเป้าหมาย ต่อ 1,000 {tab === 'OPD' ? 'ใบสั่งยา' : 'วันนอน'}) และหมายเหตุเพิ่มเติมสำหรับแต่ละประเภท
        </Typography>

        {errorMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMsg}
          </Alert>
        )}

        <Tabs
          value={tab}
          onChange={(_, val) => setTab(val)}
          sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="OPD" label="ผู้ป่วยนอก (OPD · 6 ประเภท)" sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 600 }} />
          <Tab value="IPD" label="ผู้ป่วยใน (IPD · 6 ประเภท)" sx={{ fontFamily: '"Prompt", sans-serif', fontWeight: 600 }} />
        </Tabs>

        <Stack spacing={2}>
          {activeErrorTypes.map((et) => {
            const key = `${tab}_${et}`;
            const row = formMap[key] || { target_rate: '5', note: '' };
            const meta = ERROR_TYPE_META[et];
            return (
              <Box
                key={key}
                sx={{
                  p: 1.75,
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  bgcolor: '#f8fafc',
                }}
              >
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={2}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                >
                  <Box sx={{ minWidth: 210 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: meta.color }} />
                      <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#0f172a', fontFamily: '"Prompt", sans-serif' }}>
                        {meta.en}
                      </Typography>
                    </Stack>
                    <Typography sx={{ fontSize: 12, color: '#64748b', pl: 2.25, fontFamily: '"Prompt", sans-serif' }}>
                      {meta.th}
                    </Typography>
                  </Box>

                  <TextField
                    size="small"
                    type="number"
                    label={`เป้าหมาย (< ต่อ 1,000)`}
                    value={row.target_rate}
                    onChange={(e) => handleChange(tab, et, 'target_rate', e.target.value)}
                    inputProps={{ step: '0.1', min: '0.01', max: '1000' }}
                    sx={{ width: { xs: '100%', sm: 170 }, bgcolor: '#fff' }}
                  />

                  <TextField
                    size="small"
                    label="หมายเหตุ (ถ้ามี เช่น ปรับตัวชี้วัดจากเดิม...)"
                    value={row.note}
                    onChange={(e) => handleChange(tab, et, 'note', e.target.value)}
                    inputProps={{ maxLength: 255 }}
                    fullWidth
                    sx={{ bgcolor: '#fff' }}
                  />
                </Stack>
              </Box>
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={saving} color="inherit">
          ยกเลิก
        </Button>
        <LoadingButton onClick={handleSubmit} loading={saving} variant="contained">
          บันทึกเกณฑ์เป้าหมาย
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}
