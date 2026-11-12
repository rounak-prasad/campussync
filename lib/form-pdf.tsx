import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";

// ============================================================================
// 1. EXAMINATION SITTING / SEATING ARRANGEMENT SHEET (CGU Format)
// Matches the 8-column room-grouped format with ROOM NO., PROGRAM,
// SUBJECT/COURSE, CODE, FROM, TO, NO. OF STUDENTS, and room TOTAL + Grand Total
// ============================================================================

export interface SittingRow {
  id?: string;
  roomNo: string;
  program: string;
  subject: string;
  code: string;
  fromRoll: string;
  toRoll: string;
  count: number;
}

export interface SittingArrangementPdfData {
  institutionName: string;
  titleLine1: string;
  titleLine2: string;
  examTime: string;
  sitting: string;
  examDate: string;
  subjectColLabel?: "SUBJECT" | "COURSE";
  codeColLabel?: "CODE" | "COURSE CODE";
  countColLabel?: "NO." | "NO. OF STUDENTS";
  rows: SittingRow[];
  signatoryTitle: string;
  signatureDate?: string;
  signatureSrc?: string;
}

interface RoomGroup {
  roomNo: string;
  total: number;
  rows: SittingRow[];
}

export function groupSittingByRoom(rows: SittingRow[]): RoomGroup[] {
  const groups: RoomGroup[] = [];
  for (const r of rows) {
    const room = (r.roomNo || "—").trim();
    const last = groups[groups.length - 1];
    const c = Number.isFinite(Number(r.count)) ? Number(r.count) : 0;
    if (last && last.roomNo.toUpperCase() === room.toUpperCase()) {
      last.rows.push({ ...r, count: c });
      last.total += c;
    } else {
      groups.push({ roomNo: room, total: c, rows: [{ ...r, count: c }] });
    }
  }
  return groups;
}

const sittingStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingHorizontal: 28,
    paddingBottom: 42,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#111111",
  },
  instTitle: {
    fontFamily: "Times-Bold",
    fontSize: 13.5,
    textAlign: "center",
    marginBottom: 2,
  },
  subTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    textAlign: "center",
    marginBottom: 1.5,
  },
  timeText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    textAlign: "center",
    marginTop: 2,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  metaText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
  },
  table: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: "#222222",
  },
  headerRow: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 1,
    borderColor: "#222222",
    minHeight: 22,
    alignItems: "center",
  },
  th: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    textAlign: "center",
    paddingVertical: 4,
    paddingHorizontal: 3,
    borderRightWidth: 1,
    borderColor: "#222222",
  },
  roomGroupRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "#222222",
  },
  roomCell: {
    width: "10%",
    borderRightWidth: 1,
    borderColor: "#222222",
    justifyContent: "center",
    alignItems: "center",
    padding: 3,
  },
  roomMiddleCol: {
    width: "82%",
    flexDirection: "column",
  },
  subRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderColor: "#444444",
    minHeight: 18,
    alignItems: "center",
  },
  subRowLast: {
    flexDirection: "row",
    minHeight: 18,
    alignItems: "center",
  },
  tdProg: {
    width: "14.63%", // 12 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 3,
    textAlign: "center",
    fontSize: 8,
  },
  tdSubj: {
    width: "34.15%", // 28 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 4,
    textAlign: "center",
    fontSize: 8,
  },
  tdCode: {
    width: "12.20%", // 10 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 3,
    textAlign: "center",
    fontSize: 8,
  },
  tdFrom: {
    width: "15.85%", // 13 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 3,
    textAlign: "center",
    fontSize: 8,
  },
  tdTo: {
    width: "15.85%", // 13 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 3,
    textAlign: "center",
    fontSize: 8,
  },
  tdCount: {
    width: "7.32%", // 6 / 82
    borderRightWidth: 1,
    borderColor: "#222222",
    paddingVertical: 3,
    paddingHorizontal: 2,
    textAlign: "center",
    fontSize: 8,
  },
  totalCell: {
    width: "8%",
    borderRightWidth: 1,
    borderColor: "#222222",
    justifyContent: "center",
    alignItems: "center",
    padding: 3,
  },
  boldCellText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    textAlign: "center",
  },
  grandTotalRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "#222222",
    minHeight: 20,
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  signatureWrap: {
    marginTop: 22,
    alignItems: "flex-end",
    paddingRight: 20,
  },
  sigImg: {
    width: 105,
    marginBottom: 2,
  },
  sigTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
  },
  sigDate: {
    fontSize: 8.5,
    marginTop: 2,
  },
  pageFooter: {
    position: "absolute",
    bottom: 18,
    right: 28,
    fontFamily: "Times-Roman",
    fontSize: 9,
  },
});

export function SittingArrangementDocument(props: SittingArrangementPdfData) {
  const {
    institutionName,
    titleLine1,
    titleLine2,
    examTime,
    sitting,
    examDate,
    subjectColLabel = "SUBJECT",
    codeColLabel = "CODE",
    countColLabel = "NO.",
    rows,
    signatoryTitle,
    signatureDate,
    signatureSrc,
  } = props;

  const groups = groupSittingByRoom(rows);
  const grandTotal = groups.reduce((acc, g) => acc + g.total, 0);

  return (
    <Document title={`${titleLine1} - ${examDate}`} author="CampusSync">
      <Page size="A4" style={sittingStyles.page}>
        <Text style={sittingStyles.instTitle}>{institutionName}</Text>
        {titleLine1 ? <Text style={sittingStyles.subTitle}>{titleLine1}</Text> : null}
        {titleLine2 ? <Text style={sittingStyles.subTitle}>{titleLine2}</Text> : null}
        {examTime ? (
          <Text style={sittingStyles.timeText}>Time:- {examTime}</Text>
        ) : null}

        <View style={sittingStyles.metaRow}>
          <Text style={sittingStyles.metaText}>Sitting:- {sitting}</Text>
          <Text style={sittingStyles.metaText}>
            Date of Examination: {examDate}
          </Text>
        </View>

        <View style={sittingStyles.table}>
          {/* Table Header (repeats on every page) */}
          <View style={sittingStyles.headerRow} fixed>
            <Text style={[sittingStyles.th, { width: "10%" }]}>ROOM{"\n"}NO.</Text>
            <Text style={[sittingStyles.th, { width: "12%" }]}>PROGRAM</Text>
            <Text style={[sittingStyles.th, { width: "28%" }]}>
              {subjectColLabel}
            </Text>
            <Text style={[sittingStyles.th, { width: "10%" }]}>
              {codeColLabel}
            </Text>
            <Text style={[sittingStyles.th, { width: "13%" }]}>FROM</Text>
            <Text style={[sittingStyles.th, { width: "13%" }]}>TO</Text>
            <Text style={[sittingStyles.th, { width: "6%" }]}>
              {countColLabel}
            </Text>
            <Text style={[sittingStyles.th, { width: "8%" }]}>Total</Text>
          </View>

          {/* Room-Grouped Rows */}
          {groups.map((g, gi) => (
            <View key={gi} style={sittingStyles.roomGroupRow} wrap={false}>
              <View style={sittingStyles.roomCell}>
                <Text style={sittingStyles.boldCellText}>{g.roomNo}</Text>
              </View>
              <View style={sittingStyles.roomMiddleCol}>
                {g.rows.map((r, ri) => {
                  const isLast = ri === g.rows.length - 1;
                  return (
                    <View
                      key={ri}
                      style={
                        isLast ? sittingStyles.subRowLast : sittingStyles.subRow
                      }
                    >
                      <Text style={sittingStyles.tdProg}>{r.program}</Text>
                      <Text style={sittingStyles.tdSubj}>{r.subject}</Text>
                      <Text style={sittingStyles.tdCode}>{r.code}</Text>
                      <Text style={sittingStyles.tdFrom}>{r.fromRoll}</Text>
                      <Text style={sittingStyles.tdTo}>{r.toRoll}</Text>
                      <Text style={sittingStyles.tdCount}>{r.count}</Text>
                    </View>
                  );
                })}
              </View>
              <View style={sittingStyles.totalCell}>
                <Text style={sittingStyles.boldCellText}>{g.total}</Text>
              </View>
            </View>
          ))}

          {/* Grand Total Row */}
          <View style={sittingStyles.grandTotalRow} wrap={false}>
            <Text
              style={[
                sittingStyles.boldCellText,
                {
                  width: "86%",
                  textAlign: "right",
                  paddingRight: 8,
                  borderRightWidth: 1,
                  borderColor: "#222222",
                },
              ]}
            >
              GRAND TOTAL
            </Text>
            <Text
              style={[
                sittingStyles.boldCellText,
                {
                  width: "6%",
                  borderRightWidth: 1,
                  borderColor: "#222222",
                },
              ]}
            >
              {grandTotal}
            </Text>
            <Text
              style={[
                sittingStyles.boldCellText,
                {
                  width: "8%",
                  borderRightWidth: 1,
                  borderColor: "#222222",
                },
              ]}
            >
              {grandTotal}
            </Text>
          </View>
        </View>

        {/* Signatory Block */}
        <View style={sittingStyles.signatureWrap} wrap={false}>
          {signatureSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={signatureSrc} style={sittingStyles.sigImg} />
          ) : null}
          <Text style={sittingStyles.sigTitle}>{signatoryTitle}</Text>
          {signatureDate ? (
            <Text style={sittingStyles.sigDate}>{signatureDate}</Text>
          ) : null}
        </View>

        <Text
          style={sittingStyles.pageFooter}
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}

// ============================================================================
// 2. EXAMINATION SCHEDULE / TIMETABLE SHEET (FM - EX - 02 Format)
// Matches the 9-page PDF: DRAFT header, Ref No, Date, FM - EX - 02,
// Date + Sem grouped table with Branch and Time/Subject-Code columns
// ============================================================================

export interface ExamScheduleRow {
  id?: string;
  examDate: string;
  semester: string;
  branch: string;
  subjectWithCode: string;
}

export interface ExamSchedulePdfData {
  statusBanner?: string; // e.g. "DRAFT" or ""
  institutionName: string;
  refNo: string; // e.g. "CGU/EXAM/187/2026"
  issueDate: string; // e.g. "08.10.2026"
  formCode: string; // e.g. "FM - EX - 02"
  scheduleTitle: string;
  sessionTimeHeader: string; // e.g. "Time: 10:00AM to 01:00PM"
  rows: ExamScheduleRow[];
  copyTo: string;
  signatoryTitle: string;
  signatureDate?: string;
  signatureSrc?: string;
}

interface SemGroup {
  semester: string;
  rows: ExamScheduleRow[];
}

interface DateScheduleGroup {
  examDate: string;
  semGroups: SemGroup[];
}

export function groupScheduleByDateAndSem(
  rows: ExamScheduleRow[]
): DateScheduleGroup[] {
  const dateGroups: DateScheduleGroup[] = [];
  for (const r of rows) {
    const d = (r.examDate || "—").trim();
    const s = (r.semester || "—").trim();
    let dg = dateGroups[dateGroups.length - 1];
    if (!dg || dg.examDate !== d) {
      dg = { examDate: d, semGroups: [] };
      dateGroups.push(dg);
    }
    let sg = dg.semGroups[dg.semGroups.length - 1];
    if (!sg || sg.semester !== s) {
      sg = { semester: s, rows: [] };
      dg.semGroups.push(sg);
    }
    sg.rows.push(r);
  }
  return dateGroups;
}

const schedStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingHorizontal: 32,
    paddingBottom: 44,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#111111",
  },
  draftBanner: {
    fontFamily: "Helvetica-Bold",
    fontSize: 13,
    textAlign: "center",
    textDecoration: "underline",
    marginBottom: 4,
  },
  instTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
    textAlign: "center",
    marginBottom: 6,
  },
  refRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  refText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
  },
  formCodeText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    textDecoration: "underline",
    textAlign: "right",
    marginTop: 2,
  },
  schedTitle: {
    fontFamily: "Times-Bold",
    fontSize: 11.5,
    textAlign: "center",
    marginBottom: 8,
  },
  table: {
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderColor: "#111111",
  },
  headerRow: {
    flexDirection: "row",
    borderBottomWidth: 2,
    borderColor: "#111111",
    minHeight: 22,
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  th: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    textAlign: "center",
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRightWidth: 1,
    borderColor: "#111111",
  },
  dateBlock: {
    flexDirection: "row",
    borderBottomWidth: 1.5,
    borderColor: "#111111",
  },
  dateCell: {
    width: "14%",
    borderRightWidth: 1,
    borderColor: "#111111",
    justifyContent: "center",
    alignItems: "center",
    padding: 4,
  },
  semContainer: {
    width: "86%",
    flexDirection: "column",
  },
  semBlock: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "#222222",
  },
  semBlockLast: {
    flexDirection: "row",
  },
  semCell: {
    width: "8.14%", // 7 / 86
    borderRightWidth: 1,
    borderColor: "#111111",
    justifyContent: "center",
    alignItems: "center",
    padding: 3,
  },
  rowsContainer: {
    width: "91.86%", // 79 / 86
    flexDirection: "column",
  },
  courseRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderColor: "#333333",
    minHeight: 22,
    alignItems: "center",
  },
  courseRowLast: {
    flexDirection: "row",
    minHeight: 22,
    alignItems: "center",
  },
  branchCell: {
    width: "32.91%", // 26 / 79
    borderRightWidth: 1,
    borderColor: "#111111",
    paddingVertical: 4,
    paddingHorizontal: 5,
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
  },
  subjectCell: {
    width: "67.09%", // 53 / 79
    borderRightWidth: 1,
    borderColor: "#111111",
    paddingVertical: 4,
    paddingHorizontal: 6,
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
  },
  boldText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    textAlign: "center",
  },
  footerWrap: {
    marginTop: 22,
  },
  sigRight: {
    alignItems: "flex-end",
    paddingRight: 16,
    marginBottom: 8,
  },
  copyToText: {
    fontSize: 8.5,
    lineHeight: 1.4,
    color: "#222222",
  },
  pageFooter: {
    position: "absolute",
    bottom: 18,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 9,
  },
});

export function ExamScheduleDocument(props: ExamSchedulePdfData) {
  const {
    statusBanner,
    institutionName,
    refNo,
    issueDate,
    formCode,
    scheduleTitle,
    sessionTimeHeader,
    rows,
    copyTo,
    signatoryTitle,
    signatureDate,
    signatureSrc,
  } = props;

  const dateGroups = groupScheduleByDateAndSem(rows);

  return (
    <Document title={scheduleTitle} author="CampusSync">
      <Page size="A4" style={schedStyles.page}>
        {statusBanner ? (
          <Text style={schedStyles.draftBanner}>{statusBanner}</Text>
        ) : null}
        <Text style={schedStyles.instTitle}>{institutionName}</Text>

        <View style={schedStyles.refRow}>
          <Text style={schedStyles.refText}>{refNo}</Text>
          <View>
            <Text style={schedStyles.refText}>DATE:- {issueDate}</Text>
            {formCode ? (
              <Text style={schedStyles.formCodeText}>{formCode}</Text>
            ) : null}
          </View>
        </View>

        <Text style={schedStyles.schedTitle}>{scheduleTitle}</Text>

        <View style={schedStyles.table}>
          <View style={schedStyles.headerRow} fixed>
            <Text style={[schedStyles.th, { width: "14%" }]}>Date</Text>
            <Text style={[schedStyles.th, { width: "7%" }]}>Sem</Text>
            <Text style={[schedStyles.th, { width: "26%" }]}>Branch</Text>
            <Text style={[schedStyles.th, { width: "53%" }]}>
              {sessionTimeHeader}
            </Text>
          </View>

          {dateGroups.map((dg, dgi) => (
            <View key={dgi} style={schedStyles.dateBlock} wrap={false}>
              <View style={schedStyles.dateCell}>
                <Text style={schedStyles.boldText}>{dg.examDate}</Text>
              </View>
              <View style={schedStyles.semContainer}>
                {dg.semGroups.map((sg, sgi) => {
                  const isLastSem = sgi === dg.semGroups.length - 1;
                  return (
                    <View
                      key={sgi}
                      style={
                        isLastSem
                          ? schedStyles.semBlockLast
                          : schedStyles.semBlock
                      }
                    >
                      <View style={schedStyles.semCell}>
                        <Text style={schedStyles.boldText}>{sg.semester}</Text>
                      </View>
                      <View style={schedStyles.rowsContainer}>
                        {sg.rows.map((r, ri) => {
                          const isLastRow = ri === sg.rows.length - 1;
                          return (
                            <View
                              key={ri}
                              style={
                                isLastRow
                                  ? schedStyles.courseRowLast
                                  : schedStyles.courseRow
                              }
                            >
                              <Text style={schedStyles.branchCell}>
                                {r.branch}
                              </Text>
                              <Text style={schedStyles.subjectCell}>
                                {r.subjectWithCode}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        <View style={schedStyles.footerWrap} wrap={false}>
          <View style={schedStyles.sigRight}>
            {signatureSrc ? (
              // eslint-disable-next-line jsx-a11y/alt-text
              <Image src={signatureSrc} style={sittingStyles.sigImg} />
            ) : null}
            <Text style={sittingStyles.sigTitle}>{signatoryTitle}</Text>
            {signatureDate ? (
              <Text style={sittingStyles.sigDate}>{signatureDate}</Text>
            ) : null}
          </View>
          {copyTo ? <Text style={schedStyles.copyToText}>{copyTo}</Text> : null}
        </View>

        <Text
          style={schedStyles.pageFooter}
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}


// ============================================================================
// 3. AIRTABLE-STYLE GROUPED STUDENT ALLOCATION, CHART & ROSTER PDF REPORT
// Renders visual group distribution bar charts, a pivot summary table, and
// per-group student rosters with custom columns (Semester, Section, Lab Batch,
// Proctor Group, Workshop Track, Venue/Room, Mentor, Attendance, etc.)
// ============================================================================

export interface StudentGroupRecord {
  id: string;
  rollNo: string;
  name: string;
  branch: string;
  semester: string;
  section: string;
  residence: string;
  homeState: string;
  attendancePct: number;
  feeStatus: string;
  customGroup: string;
  venue: string;
  mentor: string;
  extra?: Record<string, string>;
}

export interface GroupedStudentBucket {
  groupKey: string;
  groupLabel: string;
  subGroupSummary?: string;
  count: number;
  sharePct: number;
  fromRoll: string;
  toRoll: string;
  avgAttendance: number;
  hostellerCount: number;
  venueSummary: string;
  mentorSummary: string;
  students: StudentGroupRecord[];
}

export interface GroupedStudentPdfData {
  institutionName: string;
  reportTitle: string;
  reportSubtitle: string;
  groupByLabel: string;
  issueDate: string;
  includeChartAndSummary: boolean;
  customColumns: string[];
  buckets: GroupedStudentBucket[];
  signatoryTitle: string;
  signatureDate?: string;
  signatureSrc?: string;
}

const groupedPdfStyles = StyleSheet.create({
  page: {
    paddingTop: 26,
    paddingHorizontal: 26,
    paddingBottom: 40,
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#111827",
  },
  instTitle: {
    fontFamily: "Times-Bold",
    fontSize: 13.5,
    textAlign: "center",
    marginBottom: 2,
  },
  reportTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
    textAlign: "center",
    marginBottom: 2,
    color: "#1e3a8a",
  },
  reportSubtitle: {
    fontSize: 8.5,
    textAlign: "center",
    marginBottom: 6,
    color: "#374151",
  },
  metaBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginBottom: 10,
  },
  metaItem: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    color: "#1f2937",
  },
  sectionHeading: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    marginBottom: 4,
    color: "#0f172a",
  },
  chartBox: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    padding: 8,
    marginBottom: 12,
    backgroundColor: "#ffffff",
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  chartLabel: {
    width: "28%",
    fontFamily: "Helvetica-Bold",
    fontSize: 7.5,
    paddingRight: 4,
  },
  chartBarTrack: {
    width: "44%",
    height: 9,
    backgroundColor: "#e2e8f0",
    borderRadius: 2,
    overflow: "hidden",
    marginRight: 6,
  },
  chartBarFill: {
    height: 9,
    backgroundColor: "#2563eb",
  },
  chartStats: {
    width: "28%",
    fontSize: 7.5,
    color: "#334155",
  },
  groupCard: {
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#334155",
  },
  groupHeader: {
    backgroundColor: "#1e293b",
    color: "#ffffff",
    paddingVertical: 4,
    paddingHorizontal: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  groupHeaderTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: "#ffffff",
  },
  groupHeaderMeta: {
    fontSize: 7.5,
    color: "#e2e8f0",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 1,
    borderColor: "#334155",
    minHeight: 16,
    alignItems: "center",
  },
  th: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    paddingVertical: 2.5,
    paddingHorizontal: 3,
    borderRightWidth: 0.75,
    borderColor: "#64748b",
    textAlign: "center",
  },
  tr: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderColor: "#cbd5e1",
    minHeight: 15,
    alignItems: "center",
  },
  td: {
    fontSize: 7,
    paddingVertical: 2,
    paddingHorizontal: 3,
    borderRightWidth: 0.75,
    borderColor: "#cbd5e1",
    textAlign: "center",
  },
  tdLeft: {
    fontSize: 7,
    paddingVertical: 2,
    paddingHorizontal: 3,
    borderRightWidth: 0.75,
    borderColor: "#cbd5e1",
    textAlign: "left",
  },
  signatureWrap: {
    marginTop: 14,
    alignItems: "flex-end",
    paddingRight: 16,
  },
  sigImg: {
    width: 95,
    marginBottom: 2,
  },
  sigTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
  },
  pageFooter: {
    position: "absolute",
    bottom: 16,
    right: 26,
    fontSize: 8,
    color: "#475569",
  },
});

export function GroupedStudentReportDocument(props: GroupedStudentPdfData) {
  const {
    institutionName,
    reportTitle,
    reportSubtitle,
    groupByLabel,
    issueDate,
    includeChartAndSummary,
    customColumns,
    buckets,
    signatoryTitle,
    signatureDate,
    signatureSrc,
  } = props;

  const totalStudents = buckets.reduce((acc, b) => acc + b.count, 0);
  const extraCols = customColumns.slice(0, 2); // Up to 2 custom columns in A4 portrait

  return (
    <Document title={reportTitle} author="CampusSync">
      <Page size="A4" style={groupedPdfStyles.page}>
        <Text style={groupedPdfStyles.instTitle}>{institutionName}</Text>
        <Text style={groupedPdfStyles.reportTitle}>{reportTitle}</Text>
        {reportSubtitle ? (
          <Text style={groupedPdfStyles.reportSubtitle}>{reportSubtitle}</Text>
        ) : null}

        <View style={groupedPdfStyles.metaBar}>
          <Text style={groupedPdfStyles.metaItem}>
            Grouped By: {groupByLabel}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>
            Total Groups: {buckets.length}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>
            Total Students: {totalStudents}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>Date: {issueDate}</Text>
        </View>

        {includeChartAndSummary && buckets.length > 0 && (
          <View style={groupedPdfStyles.chartBox} wrap={false}>
            <Text style={groupedPdfStyles.sectionHeading}>
              Group Distribution Chart & Roll Range Summary
            </Text>
            {buckets.map((b, bi) => (
              <View key={bi} style={groupedPdfStyles.chartRow}>
                <Text style={groupedPdfStyles.chartLabel}>
                  {b.groupLabel} ({b.count})
                </Text>
                <View style={groupedPdfStyles.chartBarTrack}>
                  <View
                    style={[
                      groupedPdfStyles.chartBarFill,
                      { width: `${Math.max(4, Math.min(100, b.sharePct))}%` },
                    ]}
                  />
                </View>
                <Text style={groupedPdfStyles.chartStats}>
                  {b.sharePct.toFixed(0)}% · Roll: {b.fromRoll}–{b.toRoll}
                  {b.venueSummary ? ` · ${b.venueSummary}` : ""}
                </Text>
              </View>
            ))}
          </View>
        )}

        {buckets.map((b, bi) => (
          <View key={bi} style={groupedPdfStyles.groupCard}>
            <View style={groupedPdfStyles.groupHeader} wrap={false}>
              <Text style={groupedPdfStyles.groupHeaderTitle}>
                {bi + 1}. {b.groupLabel} ({b.count} Students)
              </Text>
              <Text style={groupedPdfStyles.groupHeaderMeta}>
                Rolls: {b.fromRoll} to {b.toRoll}
                {b.venueSummary ? ` · Venue: ${b.venueSummary}` : ""}
                {b.mentorSummary ? ` · Mentor: ${b.mentorSummary}` : ""}
              </Text>
            </View>

            <View style={groupedPdfStyles.tableHeader} fixed>
              <Text style={[groupedPdfStyles.th, { width: "6%" }]}>#</Text>
              <Text style={[groupedPdfStyles.th, { width: "16%" }]}>
                Roll No.
              </Text>
              <Text
                style={[
                  groupedPdfStyles.th,
                  { width: extraCols.length > 0 ? "22%" : "28%" },
                ]}
              >
                Student Name
              </Text>
              <Text style={[groupedPdfStyles.th, { width: "9%" }]}>Branch</Text>
              <Text style={[groupedPdfStyles.th, { width: "6%" }]}>Sem</Text>
              <Text style={[groupedPdfStyles.th, { width: "6%" }]}>Sec</Text>
              <Text
                style={[
                  groupedPdfStyles.th,
                  { width: extraCols.length > 0 ? "13%" : "16%" },
                ]}
              >
                Group / Batch
              </Text>
              <Text
                style={[
                  groupedPdfStyles.th,
                  { width: extraCols.length > 0 ? "10%" : "13%" },
                ]}
              >
                Venue / Room
              </Text>
              {extraCols.map((colName) => (
                <Text
                  key={colName}
                  style={[
                    groupedPdfStyles.th,
                    { width: `${12 / extraCols.length}%` },
                  ]}
                >
                  {colName}
                </Text>
              ))}
            </View>

            {b.students.map((st, si) => (
              <View key={st.id || si} style={groupedPdfStyles.tr} wrap={false}>
                <Text style={[groupedPdfStyles.td, { width: "6%" }]}>
                  {si + 1}
                </Text>
                <Text style={[groupedPdfStyles.td, { width: "16%" }]}>
                  {st.rollNo}
                </Text>
                <Text
                  style={[
                    groupedPdfStyles.tdLeft,
                    { width: extraCols.length > 0 ? "22%" : "28%" },
                  ]}
                >
                  {st.name}
                </Text>
                <Text style={[groupedPdfStyles.td, { width: "9%" }]}>
                  {st.branch}
                </Text>
                <Text style={[groupedPdfStyles.td, { width: "6%" }]}>
                  {st.semester}
                </Text>
                <Text style={[groupedPdfStyles.td, { width: "6%" }]}>
                  {st.section}
                </Text>
                <Text
                  style={[
                    groupedPdfStyles.td,
                    { width: extraCols.length > 0 ? "13%" : "16%" },
                  ]}
                >
                  {st.customGroup || b.groupLabel}
                </Text>
                <Text
                  style={[
                    groupedPdfStyles.td,
                    { width: extraCols.length > 0 ? "10%" : "13%" },
                  ]}
                >
                  {st.venue || "—"}
                </Text>
                {extraCols.map((colName) => (
                  <Text
                    key={colName}
                    style={[
                      groupedPdfStyles.td,
                      { width: `${12 / extraCols.length}%` },
                    ]}
                  >
                    {st.extra?.[colName] || st.mentor || "—"}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        ))}

        <View style={groupedPdfStyles.signatureWrap} wrap={false}>
          {signatureSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={signatureSrc} style={groupedPdfStyles.sigImg} />
          ) : null}
          <Text style={groupedPdfStyles.sigTitle}>{signatoryTitle}</Text>
          {signatureDate ? (
            <Text style={{ fontSize: 8, marginTop: 2 }}>{signatureDate}</Text>
          ) : null}
        </View>

        <Text
          style={groupedPdfStyles.pageFooter}
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}


// ============================================================================
// 4. DYNAMIC AIRTABLE UNIVERSITY TABLE & GROUPED CHART PDF DOCUMENT
// Prints any user-configured columns[], rows[], and group buckets dynamically
// ============================================================================

export interface DynamicAirtableColumn {
  id: string;
  name: string;
  type: "text" | "select" | "number" | "checkbox" | "date";
  options?: string[];
}

export interface DynamicAirtableGroupBucket {
  groupLabel: string;
  count: number;
  sharePct: number;
  rows: Record<string, string | number | boolean>[];
}

export interface DynamicAirtablePdfData {
  institutionName: string;
  sheetTitle: string;
  sheetSubtitle?: string;
  groupByColumnName: string;
  issueDate: string;
  includeChart: boolean;
  columns: DynamicAirtableColumn[];
  buckets: DynamicAirtableGroupBucket[];
  signatoryTitle: string;
  signatureSrc?: string;
}

export function DynamicAirtablePdfDocument(props: DynamicAirtablePdfData) {
  const {
    institutionName,
    sheetTitle,
    sheetSubtitle,
    groupByColumnName,
    issueDate,
    includeChart,
    columns,
    buckets,
    signatoryTitle,
    signatureSrc,
  } = props;

  const totalRows = buckets.reduce((acc, b) => acc + b.count, 0);
  const visibleCols = columns.slice(0, 9); // Up to 9 dynamic columns fit cleanly
  const colWidthPct = `${(94 / Math.max(1, visibleCols.length)).toFixed(2)}%`;

  return (
    <Document title={sheetTitle} author="CampusSync Airtable Studio">
      <Page size="A4" orientation={visibleCols.length > 6 ? "landscape" : "portrait"} style={groupedPdfStyles.page}>
        <Text style={groupedPdfStyles.instTitle}>{institutionName}</Text>
        <Text style={groupedPdfStyles.reportTitle}>{sheetTitle}</Text>
        {sheetSubtitle ? (
          <Text style={groupedPdfStyles.reportSubtitle}>{sheetSubtitle}</Text>
        ) : null}

        <View style={groupedPdfStyles.metaBar}>
          <Text style={groupedPdfStyles.metaItem}>
            Grouped By: {groupByColumnName}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>
            Groups: {buckets.length}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>
            Total Records: {totalRows}
          </Text>
          <Text style={groupedPdfStyles.metaItem}>Date: {issueDate}</Text>
        </View>

        {includeChart && buckets.length > 0 && groupByColumnName !== "None (All Rows)" && (
          <View style={groupedPdfStyles.chartBox} wrap={false}>
            <Text style={groupedPdfStyles.sectionHeading}>
              Group Breakdown Chart ({groupByColumnName})
            </Text>
            {buckets.map((b, bi) => (
              <View key={bi} style={groupedPdfStyles.chartRow}>
                <Text style={groupedPdfStyles.chartLabel}>
                  {b.groupLabel} ({b.count})
                </Text>
                <View style={groupedPdfStyles.chartBarTrack}>
                  <View
                    style={[
                      groupedPdfStyles.chartBarFill,
                      { width: `${Math.max(4, Math.min(100, b.sharePct))}%` },
                    ]}
                  />
                </View>
                <Text style={groupedPdfStyles.chartStats}>
                  {b.count} records ({b.sharePct.toFixed(1)}%)
                </Text>
              </View>
            ))}
          </View>
        )}

        {buckets.map((b, bi) => (
          <View key={bi} style={groupedPdfStyles.groupCard}>
            <View style={groupedPdfStyles.groupHeader} wrap={false}>
              <Text style={groupedPdfStyles.groupHeaderTitle}>
                {groupByColumnName === "None (All Rows)"
                  ? `${sheetTitle} (${b.count} Records)`
                  : `${bi + 1}. ${groupByColumnName}: ${b.groupLabel} (${b.count} Records · ${b.sharePct.toFixed(0)}%)`}
              </Text>
            </View>

            <View style={groupedPdfStyles.tableHeader} fixed>
              <Text style={[groupedPdfStyles.th, { width: "6%" }]}>#</Text>
              {visibleCols.map((col) => (
                <Text
                  key={col.id}
                  style={[groupedPdfStyles.th, { width: colWidthPct }]}
                >
                  {col.name}
                </Text>
              ))}
            </View>

            {b.rows.map((row, ri) => (
              <View key={ri} style={groupedPdfStyles.tr} wrap={false}>
                <Text style={[groupedPdfStyles.td, { width: "6%" }]}>
                  {ri + 1}
                </Text>
                {visibleCols.map((col) => {
                  const raw = row[col.id];
                  const val =
                    col.type === "checkbox"
                      ? raw === true || raw === "true" || raw === "Yes"
                        ? "Yes"
                        : "No"
                      : String(raw ?? "");
                  return (
                    <Text
                      key={col.id}
                      style={[groupedPdfStyles.td, { width: colWidthPct }]}
                    >
                      {val || "—"}
                    </Text>
                  );
                })}
              </View>
            ))}
          </View>
        ))}

        <View style={groupedPdfStyles.signatureWrap} wrap={false}>
          {signatureSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={signatureSrc} style={groupedPdfStyles.sigImg} />
          ) : null}
          <Text style={groupedPdfStyles.sigTitle}>{signatoryTitle}</Text>
          <Text style={{ fontSize: 8, marginTop: 2 }}>{issueDate}</Text>
        </View>

        <Text
          style={groupedPdfStyles.pageFooter}
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}
