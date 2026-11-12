import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";

export interface NoticePdfData {
  /** Reference number (rendered as "Ref.No-{refNo}"). */
  refNo: string;
  /** Date string (rendered as "Date:{date}"). */
  date: string;
  /** Centered heading word. Defaults to "NOTICE". */
  heading?: string;
  /** Underlined subject line under the heading. */
  subject: string;
  /** Body text. Blank lines separate paragraphs. */
  body: string;
  /** Optional signatory name printed above the title. */
  signatoryName?: string;
  /** Signatory designation, e.g. "Pro Vice Chancellor". */
  signatoryTitle: string;
  /** Header band image (URL in browser, data URI/path in Node). */
  headerSrc: string;
  /** Optional signature image. */
  signatureSrc?: string;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 64,
    paddingBottom: 48,
    fontFamily: "Times-Roman",
    fontSize: 12,
    color: "#111111",
  },
  header: {
    width: "100%",
    marginBottom: 22,
  },
  refRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 22,
  },
  bold: {
    fontFamily: "Times-Bold",
    fontSize: 12.5,
  },
  noticeTitle: {
    fontFamily: "Times-Bold",
    fontSize: 15,
    textAlign: "center",
    textDecoration: "underline",
    marginBottom: 18,
  },
  subject: {
    fontFamily: "Times-Bold",
    fontSize: 13,
    textDecoration: "underline",
    lineHeight: 1.4,
    marginBottom: 20,
  },
  paragraph: {
    fontFamily: "Times-Bold",
    fontSize: 12.5,
    textAlign: "justify",
    lineHeight: 1.6,
    marginBottom: 14,
  },
  signatureBlock: {
    marginTop: 30,
  },
  signature: {
    width: 120,
    marginBottom: 4,
  },
  signatoryTitle: {
    fontFamily: "Times-Bold",
    fontSize: 13,
  },
});

export function NoticeDocument({
  refNo,
  date,
  heading = "NOTICE",
  subject,
  body,
  signatoryName,
  signatoryTitle,
  headerSrc,
  signatureSrc,
}: NoticePdfData) {
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+\n/g, " ").trim())
    .filter(Boolean);

  return (
    <Document title={subject || heading} author="CampusSync">
      <Page size="A4" style={styles.page}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={headerSrc} style={styles.header} />

        <View style={styles.refRow}>
          <Text style={styles.bold}>Ref.No-{refNo}</Text>
          <Text style={styles.bold}>Date:{date}</Text>
        </View>

        <Text style={styles.noticeTitle}>{heading}</Text>

        {subject ? <Text style={styles.subject}>{subject}</Text> : null}

        <View>
          {paragraphs.map((p, i) => (
            <Text key={i} style={styles.paragraph}>
              {p}
            </Text>
          ))}
        </View>

        <View style={styles.signatureBlock}>
          {signatureSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={signatureSrc} style={styles.signature} />
          ) : null}
          {signatoryName ? (
            <Text style={styles.bold}>{signatoryName}</Text>
          ) : null}
          <Text style={styles.signatoryTitle}>{signatoryTitle}</Text>
        </View>
      </Page>
    </Document>
  );
}
