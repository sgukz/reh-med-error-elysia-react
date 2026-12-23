-- ตารางเก็บเกณฑ์เป้าหมาย KPI อัตราความคลาดเคลื่อนทางยา แยก OPD (ต่อ 1,000 ใบสั่งยา) และ IPD (ต่อ 1,000 วันนอน)
-- ใช้ในหน้า Dashboard (/dashboard/app) — Admin (rule=9) แก้ไขเกณฑ์และหมายเหตุได้
-- UNIQUE (ward_group, error_type) เพื่อให้ INSERT ... ON DUPLICATE KEY UPDATE ทำงานแบบ idempotent

CREATE TABLE IF NOT EXISTS med_error_kpi_target (
    target_id   INT AUTO_INCREMENT PRIMARY KEY,
    ward_group  ENUM('OPD', 'IPD') NOT NULL COMMENT 'กลุ่มผู้ป่วย OPD หรือ IPD',
    error_type  TINYINT NOT NULL            COMMENT 'ประเภทความคลาดเคลื่อน 1-6',
    target_rate DECIMAL(8,2) NOT NULL DEFAULT 5.00 COMMENT 'เกณฑ์เป้าหมาย (< ค่านี้ ต่อ 1,000 ใบสั่งยา/วันนอน)',
    note        VARCHAR(255) DEFAULT NULL   COMMENT 'หมายเหตุเพิ่มเติม เช่น ปรับตัวชี้วัดจากเดิม...',
    updated_by  VARCHAR(100) DEFAULT NULL   COMMENT 'ผู้อัปเดต (loginname)',
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ward_error_type (ward_group, error_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='เกณฑ์เป้าหมาย KPI ความคลาดเคลื่อนทางยา OPD/IPD';

-- Seed ค่าเริ่มต้น (idempotent ด้วย INSERT IGNORE)
INSERT IGNORE INTO med_error_kpi_target (ward_group, error_type, target_rate, note) VALUES
    ('OPD', 1, 5.00, NULL),
    ('OPD', 6, 2.00, NULL),
    ('OPD', 5, 5.00, NULL),
    ('OPD', 2, 1.00, NULL),
    ('OPD', 3, 2.00, NULL),
    ('OPD', 4, 2.00, NULL),
    ('IPD', 1, 5.00, NULL),
    ('IPD', 6, 2.00, NULL),
    ('IPD', 5, 5.00, NULL),
    ('IPD', 2, 1.00, NULL),
    ('IPD', 3, 2.00, NULL),
    ('IPD', 4, 2.00, NULL);
