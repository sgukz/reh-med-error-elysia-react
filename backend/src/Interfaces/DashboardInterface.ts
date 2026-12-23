export interface SummaryFromMedError {
    firstDate: Date;
    lastDate: Date;
}

export type SeverityGroupKey = 'ALL' | 'B_TO_I' | 'C_TO_I' | 'E_TO_I';

export interface YearlyTrendsQuery {
    years?: string | number;
    severityGroup?: string;
}

export interface KpiTargetInput {
    ward_group: 'OPD' | 'IPD';
    error_type: number;
    target_rate: number;
    note?: string | null;
}

export interface KpiTargetsUpsertBody {
    rows: KpiTargetInput[];
}
