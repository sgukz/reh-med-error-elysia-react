// ข้อมูลเมตาของประเภทความคลาดเคลื่อนทางยา 6 ประเภท (REH)
// ใช้ร่วมกันระหว่าง AppYearlyErrorRibbon และ AppKpiPerformanceSection

export const ERROR_TYPE_META = {
  1: {
    id: 1,
    en: 'Prescribing Error',
    th: 'สั่งใช้ยา',
    color: '#4f46e5',
    ribbonFill: 'rgba(79, 70, 229, 0.20)',
    ribbonHover: 'rgba(79, 70, 229, 0.42)',
  },
  2: {
    id: 2,
    en: 'Dispensing Error',
    th: 'จ่ายยา',
    color: '#d97706',
    ribbonFill: 'rgba(217, 119, 6, 0.22)',
    ribbonHover: 'rgba(217, 119, 6, 0.45)',
  },
  3: {
    id: 3,
    en: 'Pre-Administration Error',
    th: 'ก่อนบริหารยา',
    color: '#0284c7',
    ribbonFill: 'rgba(2, 132, 199, 0.20)',
    ribbonHover: 'rgba(2, 132, 199, 0.42)',
  },
  4: {
    id: 4,
    en: 'Administration Error',
    th: 'บริหารยา',
    color: '#0d9488',
    ribbonFill: 'rgba(13, 148, 136, 0.22)',
    ribbonHover: 'rgba(13, 148, 136, 0.44)',
  },
  5: {
    id: 5,
    en: 'Pre-Dispensing Error',
    th: 'ก่อนจ่ายยา',
    color: '#e11d48',
    ribbonFill: 'rgba(225, 29, 72, 0.20)',
    ribbonHover: 'rgba(225, 29, 72, 0.44)',
  },
  6: {
    id: 6,
    en: 'Transcribing Error',
    th: 'คัดลอกคำสั่ง',
    color: '#9333ea',
    ribbonFill: 'rgba(147, 51, 234, 0.20)',
    ribbonHover: 'rgba(147, 51, 234, 0.42)',
  },
};

export const ERROR_TYPE_IDS = [5, 2, 1, 6, 3, 4];

export const OPD_KPI_ERROR_TYPES = [1, 6, 5, 2, 3, 4];
export const IPD_KPI_ERROR_TYPES = [1, 6, 5, 2, 3, 4];

export const SEVERITY_GROUP_OPTIONS = [
  { value: 'ALL', label: 'ทั้งหมด (A–I)' },
  { value: 'B_TO_I', label: 'ระดับ B–I' },
  { value: 'C_TO_I', label: 'ถึงผู้ป่วย (C–I)' },
  { value: 'E_TO_I', label: 'รุนแรง (E–I)' },
];

export function formatCompactCount(num) {
  const n = Number(num || 0);
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1)}K`;
  }
  return n.toLocaleString();
}
