import { Knex } from "knex";
import { KpiTargetInput, SeverityGroupKey } from "../Interfaces/DashboardInterface";

export interface KpiTargetRecord {
  ward_group: 'OPD' | 'IPD';
  error_type: number;
  target_rate: number;
  note: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

export const DEFAULT_KPI_TARGETS: KpiTargetRecord[] = [
  { ward_group: 'OPD', error_type: 1, target_rate: 5, note: null, updated_by: null, updated_at: null },
  { ward_group: 'OPD', error_type: 6, target_rate: 2, note: null, updated_by: null, updated_at: null },
  { ward_group: 'OPD', error_type: 5, target_rate: 5, note: null, updated_by: null, updated_at: null },
  { ward_group: 'OPD', error_type: 2, target_rate: 1, note: null, updated_by: null, updated_at: null },
  { ward_group: 'OPD', error_type: 3, target_rate: 2, note: null, updated_by: null, updated_at: null },
  { ward_group: 'OPD', error_type: 4, target_rate: 2, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 1, target_rate: 5, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 6, target_rate: 2, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 5, target_rate: 5, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 2, target_rate: 1, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 3, target_rate: 2, note: null, updated_by: null, updated_at: null },
  { ward_group: 'IPD', error_type: 4, target_rate: 2, note: null, updated_by: null, updated_at: null },
];

export const SEVERITY_GROUP_LEVELS: Record<SeverityGroupKey, string[] | null> = {
  ALL: null,
  B_TO_I: ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  C_TO_I: ['C', 'D', 'E', 'F', 'G', 'H', 'I'],
  E_TO_I: ['E', 'F', 'G', 'H', 'I'],
};

export default class DashboardModel {
  private db: Knex;

  constructor(db: Knex) {
    this.db = db;
  }

  private getFiscalYearDateBounds(fiscalYearsBE: number[]): { firstDate: string; lastDate: string } {
    const minFY = Math.min(...fiscalYearsBE);
    const maxFY = Math.max(...fiscalYearsBE);
    const ceStart = minFY - 544;
    const ceEnd = maxFY - 543;
    return {
      firstDate: `${ceStart}-10-01`,
      lastDate: `${ceEnd}-09-30`,
    };
  }

  async getYearlyRibbonSummary(fiscalYearsBE: number[]) {
    if (!fiscalYearsBE.length) return [];
    const { firstDate, lastDate } = this.getFiscalYearDateBounds(fiscalYearsBE);

    const rows = await this.db('med_error')
      .select(
        this.db.raw(`
          CASE
            WHEN MONTH(error_date) >= 10 THEN YEAR(error_date) + 544
            ELSE YEAR(error_date) + 543
          END AS fiscal_year
        `),
        'error_type',
        this.db.raw('COUNT(*) AS error_count')
      )
      .whereBetween('error_date', [firstDate, lastDate])
      .whereIn('error_type', [1, 2, 3, 4, 5, 6])
      .groupByRaw(`
        CASE
          WHEN MONTH(error_date) >= 10 THEN YEAR(error_date) + 544
          ELSE YEAR(error_date) + 543
        END, error_type
      `)
      .orderBy('fiscal_year', 'asc');

    return rows.map((r: any) => ({
      fiscal_year: Number(r.fiscal_year),
      error_type: Number(r.error_type),
      error_count: Number(r.error_count || 0),
    }));
  }

  // นับ Error แยกตามปีงบประมาณ × ward_group (OPD/IPD) × error_type พร้อมตัวกรองความรุนแรง
  // Mapping อ้างอิง ReportModel.getReportSummary10:
  // IPD = dep_group_id IN (2,7,8,9), OPD = dep_group_id IN (1,5,6)
  async getYearlyWardGroupSummary(fiscalYearsBE: number[], severityGroup: SeverityGroupKey) {
    if (!fiscalYearsBE.length) return [];
    const { firstDate, lastDate } = this.getFiscalYearDateBounds(fiscalYearsBE);
    const levels = SEVERITY_GROUP_LEVELS[severityGroup];

    const query = this.db('med_error as m')
      .innerJoin('med_error_dept as d', 'm.error_ward', 'd.med_error_depcode')
      .select(
        this.db.raw(`
          CASE
            WHEN MONTH(m.error_date) >= 10 THEN YEAR(m.error_date) + 544
            ELSE YEAR(m.error_date) + 543
          END AS fiscal_year
        `),
        'm.error_type',
        this.db.raw(`
          CASE
            WHEN d.med_error_dep_group_id IN (2, 7, 8, 9) THEN 'IPD'
            WHEN d.med_error_dep_group_id IN (1, 5, 6) THEN 'OPD'
            ELSE 'OTHER'
          END AS ward_group
        `),
        this.db.raw('COUNT(*) AS error_count')
      )
      .whereBetween('m.error_date', [firstDate, lastDate])
      .whereIn('m.error_type', [1, 2, 3, 4, 5, 6])
      .whereIn('d.med_error_dep_group_id', [1, 2, 5, 6, 7, 8, 9]);

    if (levels && levels.length > 0) {
      query.whereIn('m.error_level', levels);
    }

    const rows = await query
      .groupByRaw(`
        CASE
          WHEN MONTH(m.error_date) >= 10 THEN YEAR(m.error_date) + 544
          ELSE YEAR(m.error_date) + 543
        END,
        m.error_type,
        CASE
          WHEN d.med_error_dep_group_id IN (2, 7, 8, 9) THEN 'IPD'
          WHEN d.med_error_dep_group_id IN (1, 5, 6) THEN 'OPD'
          ELSE 'OTHER'
        END
      `)
      .orderBy('fiscal_year', 'asc');

    return rows
      .filter((r: any) => r.ward_group === 'OPD' || r.ward_group === 'IPD')
      .map((r: any) => ({
        fiscal_year: Number(r.fiscal_year),
        error_type: Number(r.error_type),
        ward_group: r.ward_group as 'OPD' | 'IPD',
        error_count: Number(r.error_count || 0),
      }));
  }

  // รวมปริมาณใบสั่งยา OPD และวันนอน IPD รายปีงบประมาณจาก med_error_stat_volume
  async getYearlyStatVolumes(fiscalYearsBE: number[]) {
    if (!fiscalYearsBE.length) return [];
    const minFY = Math.min(...fiscalYearsBE);
    const maxFY = Math.max(...fiscalYearsBE);
    const ceStart = minFY - 544;
    const ceEnd = maxFY - 543;

    try {
      const rows = await this.db('med_error_stat_volume')
        .select(
          this.db.raw(`
            CASE
              WHEN stat_month >= 10 THEN stat_year + 544
              ELSE stat_year + 543
            END AS fiscal_year
          `),
          this.db.raw('SUM(COALESCE(opd_prescriptions, 0)) AS opd_prescriptions'),
          this.db.raw('SUM(COALESCE(ipd_patient_days, 0)) AS ipd_patient_days')
        )
        .whereBetween('stat_year', [ceStart, ceEnd])
        .groupByRaw(`
          CASE
            WHEN stat_month >= 10 THEN stat_year + 544
            ELSE stat_year + 543
          END
        `)
        .orderBy('fiscal_year', 'asc');

      return rows.map((r: any) => ({
        fiscal_year: Number(r.fiscal_year),
        opd_prescriptions: Number(r.opd_prescriptions || 0),
        ipd_patient_days: Number(r.ipd_patient_days || 0),
      }));
    } catch {
      return [];
    }
  }

  private async ensureKpiTargetTable() {
    await this.db.raw(`
      CREATE TABLE IF NOT EXISTS med_error_kpi_target (
        target_id   INT AUTO_INCREMENT PRIMARY KEY,
        ward_group  ENUM('OPD', 'IPD') NOT NULL,
        error_type  TINYINT NOT NULL,
        target_rate DECIMAL(8,2) NOT NULL DEFAULT 5.00,
        note        VARCHAR(255) DEFAULT NULL,
        updated_by  VARCHAR(100) DEFAULT NULL,
        updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_ward_error_type (ward_group, error_type)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  async getKpiTargets(): Promise<KpiTargetRecord[]> {
    const merged = new Map<string, KpiTargetRecord>();
    DEFAULT_KPI_TARGETS.forEach((d) => {
      merged.set(`${d.ward_group}_${d.error_type}`, { ...d });
    });

    try {
      const rows = await this.db('med_error_kpi_target')
        .select('ward_group', 'error_type', 'target_rate', 'note', 'updated_by', 'updated_at');

      rows.forEach((r: any) => {
        const key = `${r.ward_group}_${Number(r.error_type)}`;
        merged.set(key, {
          ward_group: r.ward_group === 'IPD' ? 'IPD' : 'OPD',
          error_type: Number(r.error_type),
          target_rate: Number(r.target_rate),
          note: r.note ?? null,
          updated_by: r.updated_by ?? null,
          updated_at: r.updated_at ? String(r.updated_at) : null,
        });
      });
    } catch {
      // กรณียังไม่ได้รัน migration — คืนค่า default เพื่อไม่ให้หน้า Dashboard พัง
    }

    return Array.from(merged.values());
  }

  async upsertKpiTargets(rows: KpiTargetInput[], updatedBy: string | null): Promise<number> {
    await this.ensureKpiTargetTable();
    let affected = 0;
    for (const r of rows) {
      await this.db.raw(
        `INSERT INTO med_error_kpi_target (ward_group, error_type, target_rate, note, updated_by)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           target_rate = VALUES(target_rate),
           note = VALUES(note),
           updated_by = VALUES(updated_by)`,
        [r.ward_group, Number(r.error_type), Number(r.target_rate), r.note ?? null, updatedBy || null]
      );
      affected += 1;
    }
    return affected;
  }

  async getFiscalYearFromMedError() {
    return this.db('med_error')
      .select(
        this.db.raw(`
          CASE 
            WHEN MONTH(error_date) >= 10 
              THEN YEAR(error_date) + 544
            ELSE YEAR(error_date) + 543
          END AS error_year
        `)
      )
      .groupByRaw(`
        CASE 
          WHEN MONTH(error_date) >= 10 
            THEN YEAR(error_date) + 544
          ELSE YEAR(error_date) + 543
        END
      `)
      .orderBy('error_year', 'desc');
  }

  async getSummaryFromMedError(firstDate: Date, lastDate: Date): Promise<any[]> {
    return this.db("med_error")
      .select(
        this.db.raw(`
      CASE 
        WHEN MONTH(error_date) >= 10 
          THEN YEAR(error_date) + 544
        ELSE YEAR(error_date) + 543
      END AS fiscal_year_buddhist
    `),
        this.db.raw('COUNT(*) AS total_errors'),
        this.db.raw('COUNT(CASE WHEN error_type = 1 THEN 1 END) AS prescription_error'),
        this.db.raw('COUNT(CASE WHEN error_type = 2 THEN 1 END) AS dispensing_error'),
        this.db.raw('COUNT(CASE WHEN error_type = 3 THEN 1 END) AS pre_admin_error'),
        this.db.raw('COUNT(CASE WHEN error_type = 4 THEN 1 END) AS admin_error'),
        this.db.raw('COUNT(CASE WHEN error_type = 5 THEN 1 END) AS processing_error'),
        this.db.raw('COUNT(CASE WHEN error_type = 6 THEN 1 END) AS transcribing_error')
      )
      .whereBetween('error_date', [firstDate, lastDate]) // ✅ Filter by date range
      .groupByRaw(`
    CASE 
      WHEN MONTH(error_date) >= 10 
        THEN YEAR(error_date) + 544
      ELSE YEAR(error_date) + 543
    END
  `)
      .orderBy('fiscal_year_buddhist', 'desc');
  }

  async getErrorSummary(
    startDate?: string | Date,
    endDate?: string | Date
  ) {
    // // ฟังก์ชันช่วยเพิ่มเงื่อนไข WHERE error_date BETWEEN startDate AND endDate
    // const applyDateFilter = (query: any) => {
    //   if (startDate && endDate) {
    //     query.whereBetween('error_date', [startDate, endDate]);
    //   }
    // };

    const subquery1 = this.db('med_error_level as el')
      .leftJoin('med_error as me', function () {
        this.on('me.error_level', '=', 'el.med_error_level_code');
        if (startDate && endDate) {
          this.andOnBetween('me.error_date', [startDate, endDate]);
        }
      })
      .leftJoin('med_error_type as et', 'me.error_type', 'et.error_type')
      .select('el.med_error_level_code as error_level')
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 1 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS prescription_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 1 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS prescription_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 1 THEN 1 END),0) AS prescription_total`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 2 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS dispensing_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 2 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS dispensing_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 2 THEN 1 END),0) AS dispensing_total`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 3 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS preadmin_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 3 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS preadmin_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 3 THEN 1 END),0) AS preadmin_total`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 4 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS admin_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 4 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS admin_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 4 THEN 1 END),0) AS admin_total`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 5 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS processing_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 5 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS processing_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 5 THEN 1 END),0) AS processing_total`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 6 AND me.error_alert = 'High Alert Drugs' THEN 1 END),0) AS transcribing_had`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 6 AND me.error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END),0) AS transcribing_nonhad`))
      .select(this.db.raw(`COALESCE(COUNT(CASE WHEN et.error_type = 6 THEN 1 END),0) AS transcribing_total`))
      .select(this.db.raw(`COALESCE(COUNT(me.error_id), 0) AS total_all`))
      .groupBy('el.med_error_level_code');

    // Subquery 2 (รวมทั้งหมด)
    const subquery2 = this.db('med_error as me')
      .modify((query) => {
        if (startDate && endDate) {
          query.whereBetween('me.error_date', [startDate, endDate]);
        }
      })
      .select(this.db.raw(`'TOTAL' as error_level`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 1 AND error_alert = 'High Alert Drugs' THEN 1 END) AS prescription_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 1 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS prescription_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 1 THEN 1 END) AS prescription_total`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 2 AND error_alert = 'High Alert Drugs' THEN 1 END) AS dispensing_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 2 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS dispensing_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 2 THEN 1 END) AS dispensing_total`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 3 AND error_alert = 'High Alert Drugs' THEN 1 END) AS preadmin_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 3 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS preadmin_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 3 THEN 1 END) AS preadmin_total`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 4 AND error_alert = 'High Alert Drugs' THEN 1 END) AS admin_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 4 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS admin_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 4 THEN 1 END) AS admin_total`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 5 AND error_alert = 'High Alert Drugs' THEN 1 END) AS processing_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 5 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS processing_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 5 THEN 1 END) AS processing_total`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 6 AND error_alert = 'High Alert Drugs' THEN 1 END) AS transcribing_had`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 6 AND error_alert = 'ไม่ใช่ High Alert Drugs' THEN 1 END) AS transcribing_nonhad`))
      .select(this.db.raw(`COUNT(CASE WHEN error_type = 6 THEN 1 END) AS transcribing_total`))
      .select(this.db.raw(`COUNT(*) AS total_all`));

    // Union ทั้งสอง subquery
    const unionQuery = this.db
      .select('*').from(subquery1.as('t1'))
      .unionAll([subquery2], true)  // true เพื่อ wrap subquery2 ด้วยวงเล็บ
      .orderByRaw(`CASE WHEN error_level = 'TOTAL' THEN 999 ELSE ASCII(error_level) END`);

    // const results = await unionQuery;

    // return results as ResultRow[];
    return unionQuery
  }

}