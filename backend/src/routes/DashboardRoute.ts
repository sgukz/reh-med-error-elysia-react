import { Elysia } from "elysia";
import { jwt } from "@elysiajs/jwt";
import { StatusCodes, getReasonPhrase } from "http-status-codes";
import moment from "moment";

//Config options
import config from "../configs/config";
import { DBSec } from '../plugins/db'

//Model
import DashboardModel from "../models/DashboardModel";
import MedErrorModel from "../models/MedErrorModel";

//Interface
import {
    SummaryFromMedError,
    SeverityGroupKey,
    YearlyTrendsQuery,
    KpiTargetInput,
    KpiTargetsUpsertBody,
} from '../Interfaces/DashboardInterface'
import _ from "lodash";
import 'moment/locale/th'; // นำเข้า locale ภาษาไทย
import { readAuthTokenFromHeaders } from '../plugins/auth';

// ตั้ง locale เป็นไทย
moment.locale('th');

const { allowed, origin } = config;
const ALLOWED_CLIENTS = new Set((allowed || "").split(",").map(c => c.trim()));
const ALLOWED_ORIGINS = new Set((origin || "").split(",").map(o => o.trim()));

const dashboard = new DashboardModel(DBSec);
const mederror = new MedErrorModel(DBSec);

const VALID_SEVERITY_GROUPS = new Set<SeverityGroupKey>(['ALL', 'B_TO_I', 'C_TO_I', 'E_TO_I']);
const OPD_ERROR_TYPES = [1, 6, 5, 2, 3, 4];
const IPD_ERROR_TYPES = [1, 6, 5, 2, 3, 4];

function getCurrentFiscalYearBE(): number {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth(); // 0 = Jan ... 9 = Oct
    return month >= 9 ? year + 544 : year + 543;
}

async function dashboardAuthGate(
    headers: Headers,
    jwtVerifier: { verify: (token: string) => Promise<any> },
    set: { status: number }
): Promise<{ ok: true; payload: any } | { ok: false; body: any }> {
    const token = readAuthTokenFromHeaders(headers);
    const clientId = headers.get("client-id");
    let originAllow = headers.get("origin");

    if (!originAllow) {
        const referer = headers.get("referer");
        if (referer) {
            try {
                originAllow = new URL(referer).origin;
            } catch {
                // ignore malformed referer
            }
        }
    }

    if (!originAllow || !ALLOWED_ORIGINS.has(originAllow)) {
        set.status = StatusCodes.FORBIDDEN;
        return { ok: false, body: { statusCode: StatusCodes.FORBIDDEN, statusMessage: `Not allow origin [${StatusCodes.FORBIDDEN}]` } };
    }

    if (!clientId || !ALLOWED_CLIENTS.has(clientId)) {
        set.status = StatusCodes.FORBIDDEN;
        return { ok: false, body: { statusCode: StatusCodes.FORBIDDEN, statusMessage: `Not allow client [${StatusCodes.FORBIDDEN}]` } };
    }

    if (!token) {
        set.status = StatusCodes.UNAUTHORIZED;
        return { ok: false, body: { statusCode: StatusCodes.UNAUTHORIZED, statusMessage: `Request missing Authorization Data` } };
    }

    const payload = await jwtVerifier.verify(token);
    if (!payload) {
        set.status = StatusCodes.UNAUTHORIZED;
        return { ok: false, body: { statusCode: StatusCodes.UNAUTHORIZED, statusMessage: `Identity verification failed` } };
    }

    return { ok: true, payload };
}

function validateKpiTargets(rows: any): { ok: true; rows: KpiTargetInput[] } | { ok: false; msg: string } {
    if (!Array.isArray(rows) || rows.length === 0) {
        return { ok: false, msg: 'rows must be a non-empty array' };
    }
    if (rows.length > 12) {
        return { ok: false, msg: 'rows must have at most 12 items' };
    }
    const normalized: KpiTargetInput[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i];
        const wardGroup = r?.ward_group === 'OPD' || r?.ward_group === 'IPD' ? r.ward_group : null;
        if (!wardGroup) {
            return { ok: false, msg: `rows[${i}].ward_group must be OPD or IPD` };
        }
        const errorType = Number(r?.error_type);
        if (!Number.isInteger(errorType) || errorType < 1 || errorType > 6) {
            return { ok: false, msg: `rows[${i}].error_type must be integer 1-6` };
        }
        const key = `${wardGroup}_${errorType}`;
        if (seen.has(key)) {
            return { ok: false, msg: `rows[${i}] duplicated (${key})` };
        }
        seen.add(key);

        const targetRate = Number(r?.target_rate);
        if (!Number.isFinite(targetRate) || targetRate <= 0 || targetRate > 1000) {
            return { ok: false, msg: `rows[${i}].target_rate must be between 0.01 and 1000` };
        }

        let note: string | null = null;
        if (r?.note !== undefined && r?.note !== null) {
            const trimmed = String(r.note).trim();
            if (trimmed.length > 255) {
                return { ok: false, msg: `rows[${i}].note must be at most 255 characters` };
            }
            note = trimmed.length > 0 ? trimmed : null;
        }

        normalized.push({
            ward_group: wardGroup,
            error_type: errorType,
            target_rate: Math.round(targetRate * 100) / 100,
            note,
        });
    }
    return { ok: true, rows: normalized };
}

const DashboardRoute = new Elysia({ prefix: `/dashboard` });

//Get doctor data from his
DashboardRoute.get('/mederror', async ({
    jwt,
    set,
    request,
    query
}: {
    jwt: { verify: (token: string) => Promise<string> };
    set: { status: number };
    request: Request
    query: SummaryFromMedError
}) => {
    try {
        const headers = request.headers
        const { firstDate, lastDate } = query as SummaryFromMedError
        const token = readAuthTokenFromHeaders(headers)
        const clientId = headers.get("client-id")
        let originAllow = headers.get("origin");

        if (!originAllow) {
            const referer = headers.get("referer");
            if (referer) {
                try {
                    originAllow = new URL(referer).origin;
                } catch (e) {
                }
            }
        }

        if (!originAllow || !ALLOWED_ORIGINS.has(originAllow)) {
            set.status = StatusCodes.FORBIDDEN;
            return { statusCode: StatusCodes.FORBIDDEN, statusMessage: `Not allow origin [${StatusCodes.FORBIDDEN}]` };
        }

        if (!clientId || !ALLOWED_CLIENTS.has(clientId)) {
            set.status = StatusCodes.OK;
            return { statusCode: StatusCodes.FORBIDDEN, statusMessage: `Not allow client [${StatusCodes.FORBIDDEN}]` };
        }

        if (!token) {
            set.status = StatusCodes.OK;
            return { statusCode: StatusCodes.BAD_REQUEST, statusMessage: `Request missing Authorization Data❌` };
        }

        const payload = await jwt.verify(token);
        if (!payload) {
            set.status = StatusCodes.OK;
            return { statusCode: StatusCodes.UNAUTHORIZED, statusMessage: `Identity verification failed❌` };
        } else {
            const GetFiscalYearFromMedError = await dashboard.getFiscalYearFromMedError();
            if (!_.isEmpty(GetFiscalYearFromMedError)) {
                const fiscalYearList = GetFiscalYearFromMedError.map(row => row.error_year.toString());
                const GetSummaryFromMedError = await dashboard.getSummaryFromMedError(firstDate, lastDate)
                const GetSummaryWithErrorType = await dashboard.getErrorSummary(firstDate, lastDate)
                if (!_.isEmpty(GetSummaryFromMedError)) {
                    const response = GetSummaryFromMedError.map(row => ({
                        fiscalYear: row.fiscal_year_buddhist,
                        total: Number(row.total_errors),
                        data: [
                            { label: 'Prescription Error', value: Number(row.prescription_error) },
                            { label: 'Dispensing Error', value: Number(row.dispensing_error) },
                            { label: 'Pre-Adminstration Error', value: Number(row.pre_admin_error) },
                            { label: 'Adminstration Error', value: Number(row.admin_error) },
                            { label: 'Processing Error', value: Number(row.processing_error) },
                            { label: 'Transcribing Error', value: Number(row.transcribing_error) }
                        ]
                    }));

                    return { statusCode: StatusCodes.OK, fiscalYearList: fiscalYearList, summaryList: response, summaryErrorTypeList: GetSummaryWithErrorType };
                } else {
                    return { statusCode: StatusCodes.OK, fiscalYearList: fiscalYearList, summaryList: [] };
                }
            }
        }

    } catch (error) {
        console.error("[Dashboard] /mederror error");
        set.status = StatusCodes.INTERNAL_SERVER_ERROR;
        return {
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
            statusMessage: getReasonPhrase(StatusCodes.INTERNAL_SERVER_ERROR),
        };
    }
});

// GET /dashboard/yearly-trends — ข้อมูลแนวโน้มรายปีงบประมาณ (Ribbon 6 ประเภท + KPI OPD/IPD)
DashboardRoute.get('/yearly-trends', async ({
    jwt,
    set,
    request,
    query,
}: any) => {
    try {
        const gate = await dashboardAuthGate(request.headers, jwt, set);
        if (!gate.ok) return gate.body;

        const q = (query || {}) as YearlyTrendsQuery;
        const parsedYears = Number(q.years ?? 7);
        const yearLimit = Number.isInteger(parsedYears) ? Math.min(Math.max(parsedYears, 2), 10) : 7;

        const rawSev = String(q.severityGroup || 'ALL').toUpperCase() as SeverityGroupKey;
        const severityGroup: SeverityGroupKey = VALID_SEVERITY_GROUPS.has(rawSev) ? rawSev : 'ALL';

        const currentFiscalYear = getCurrentFiscalYearBE();
        const rawFY = await dashboard.getFiscalYearFromMedError();
        const allYearsDesc = (rawFY || [])
            .map((r: any) => Number(r.error_year))
            .filter((y: number) => Number.isInteger(y) && y >= 2500 && y <= 2700);

        const selectedYears = allYearsDesc.slice(0, yearLimit).sort((a: number, b: number) => a - b);

        const [ribbonRows, wardRows, volumeRows, kpiTargets] = await Promise.all([
            dashboard.getYearlyRibbonSummary(selectedYears),
            dashboard.getYearlyWardGroupSummary(selectedYears, severityGroup),
            dashboard.getYearlyStatVolumes(selectedYears),
            dashboard.getKpiTargets(),
        ]);

        // Map ribbon data by fiscal year
        const ribbonMap = new Map<number, Record<number, number>>();
        selectedYears.forEach((fy) => {
            ribbonMap.set(fy, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 });
        });
        ribbonRows.forEach((r) => {
            const bucket = ribbonMap.get(r.fiscal_year);
            if (bucket && r.error_type >= 1 && r.error_type <= 6) {
                bucket[r.error_type] = r.error_count;
            }
        });

        const ribbon = selectedYears.map((fy) => {
            const counts = ribbonMap.get(fy) || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
            const total = Object.values(counts).reduce((sum, v) => sum + Number(v || 0), 0);
            return {
                fiscalYear: fy,
                isPartial: fy >= currentFiscalYear,
                total,
                counts,
            };
        });

        // Map stat_volume by fiscal year
        const opdVolumes: Record<number, number> = {};
        const ipdVolumes: Record<number, number> = {};
        selectedYears.forEach((fy) => {
            opdVolumes[fy] = 0;
            ipdVolumes[fy] = 0;
        });
        volumeRows.forEach((v) => {
            if (v.fiscal_year in opdVolumes) {
                opdVolumes[v.fiscal_year] = v.opd_prescriptions;
                ipdVolumes[v.fiscal_year] = v.ipd_patient_days;
            }
        });

        // Map ward counts: key = `${ward_group}_${error_type}_${fiscal_year}`
        const wardCountMap = new Map<string, number>();
        wardRows.forEach((r) => {
            wardCountMap.set(`${r.ward_group}_${r.error_type}_${r.fiscal_year}`, r.error_count);
        });

        // Map target records
        const targetMap = new Map<string, { targetRate: number; note: string | null }>();
        kpiTargets.forEach((t) => {
            targetMap.set(`${t.ward_group}_${t.error_type}`, {
                targetRate: t.target_rate,
                note: t.note,
            });
        });

        const buildWardKpi = (wardGroup: 'OPD' | 'IPD', errorTypes: number[], volumes: Record<number, number>) => {
            const series: Record<number, any> = {};
            errorTypes.forEach((et) => {
                const t = targetMap.get(`${wardGroup}_${et}`) || { targetRate: 5, note: null };
                const points = selectedYears.map((fy) => {
                    const count = wardCountMap.get(`${wardGroup}_${et}_${fy}`) || 0;
                    const vol = volumes[fy] || 0;
                    const rate = vol > 0 ? Math.round(((count * 1000) / vol) * 100) / 100 : null;
                    return {
                        fiscalYear: fy,
                        isPartial: fy >= currentFiscalYear,
                        count,
                        volume: vol,
                        rate,
                    };
                });
                series[et] = {
                    errorType: et,
                    targetRate: t.targetRate,
                    note: t.note,
                    points,
                };
            });
            return {
                unit: wardGroup === 'OPD' ? 'ต่อ 1,000 ใบสั่งยา' : 'ต่อ 1,000 วันนอน',
                volumeLabel: wardGroup === 'OPD' ? 'ใบสั่งยา' : 'วันนอน',
                volumes,
                errorTypes,
                series,
            };
        };

        set.status = StatusCodes.OK;
        return {
            statusCode: StatusCodes.OK,
            currentFiscalYear,
            severityGroup,
            fiscalYears: selectedYears,
            ribbon,
            kpi: {
                OPD: buildWardKpi('OPD', OPD_ERROR_TYPES, opdVolumes),
                IPD: buildWardKpi('IPD', IPD_ERROR_TYPES, ipdVolumes),
            },
            targets: kpiTargets,
        };
    } catch (error) {
        console.error("[Dashboard] /yearly-trends error");
        set.status = StatusCodes.INTERNAL_SERVER_ERROR;
        return {
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
            statusMessage: getReasonPhrase(StatusCodes.INTERNAL_SERVER_ERROR),
        };
    }
});

// PUT /dashboard/kpi-targets — แก้ไขเกณฑ์เป้าหมาย KPI (Admin rule=9 เท่านั้น)
DashboardRoute.put('/kpi-targets', async ({
    jwt,
    set,
    request,
    body,
}: any) => {
    try {
        const gate = await dashboardAuthGate(request.headers, jwt, set);
        if (!gate.ok) return gate.body;

        const loginname = gate.payload?.loginname || gate.payload?.username || gate.payload?.user_name;
        if (!loginname) {
            set.status = StatusCodes.FORBIDDEN;
            return { statusCode: StatusCodes.FORBIDDEN, statusMessage: 'Admin access required' };
        }
        const access = await mederror.getMedErrorAccess(loginname);
        const rule = Array.isArray(access) && access.length > 0 ? Number(access[0]?.rule) : null;
        if (rule !== 9) {
            set.status = StatusCodes.FORBIDDEN;
            return { statusCode: StatusCodes.FORBIDDEN, statusMessage: 'Admin access required' };
        }

        const payload = body as KpiTargetsUpsertBody;
        const check = validateKpiTargets(payload?.rows);
        if (!check.ok) {
            set.status = StatusCodes.BAD_REQUEST;
            return { statusCode: StatusCodes.BAD_REQUEST, statusMessage: check.msg };
        }

        const affected = await dashboard.upsertKpiTargets(check.rows, loginname);
        const targets = await dashboard.getKpiTargets();

        set.status = StatusCodes.OK;
        return {
            statusCode: StatusCodes.OK,
            affected,
            targets,
        };
    } catch (error) {
        console.error("[Dashboard] /kpi-targets PUT error");
        set.status = StatusCodes.INTERNAL_SERVER_ERROR;
        return {
            statusCode: StatusCodes.INTERNAL_SERVER_ERROR,
            statusMessage: getReasonPhrase(StatusCodes.INTERNAL_SERVER_ERROR),
        };
    }
});

export default DashboardRoute

