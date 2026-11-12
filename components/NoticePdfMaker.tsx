"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Download, FileDown, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";

const HEADER_SRC = "/notice/header.png";
const SIGNATURE_SRC = "/notice/signature.png";

function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function safeFilename(s: string): string {
  const base = (s || "notice").replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "");
  return `${base.slice(0, 60) || "notice"}.pdf`;
}

export function NoticePdfMaker() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [refNo, setRefNo] = React.useState(searchParams.get("ref") ?? "");
  const [date, setDate] = React.useState(searchParams.get("date") || todayStr());
  const [heading, setHeading] = React.useState("NOTICE");
  const [subject, setSubject] = React.useState(searchParams.get("subject") ?? "");
  const [body, setBody] = React.useState(searchParams.get("body") ?? "");
  const [signatoryName, setSignatoryName] = React.useState("");
  const [signatoryTitle, setSignatoryTitle] = React.useState("Pro Vice Chancellor");
  const [includeSignature, setIncludeSignature] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const onGenerate = async () => {
    if (!subject.trim() && !body.trim()) {
      toast({
        title: "Add a subject or body first",
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const [{ pdf }, { NoticeDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/notice-pdf"),
      ]);
      const origin = window.location.origin;
      const element = React.createElement(NoticeDocument, {
        refNo: refNo.trim(),
        date: date.trim(),
        heading: heading.trim() || "NOTICE",
        subject: subject.trim(),
        body,
        signatoryName: signatoryName.trim() || undefined,
        signatoryTitle: signatoryTitle.trim(),
        headerSrc: `${origin}${HEADER_SRC}`,
        signatureSrc: includeSignature ? `${origin}${SIGNATURE_SRC}` : undefined,
      });
      const blob = await pdf(element).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = safeFilename(subject);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: "PDF generated", description: "Your notice has been downloaded." });
    } catch (err) {
      toast({
        title: "Could not generate PDF",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,520px)]">
      {/* ---- Form ---- */}
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="refNo">Reference No.</Label>
            <Input
              id="refNo"
              value={refNo}
              onChange={(e) => setRefNo(e.target.value)}
              placeholder="CGU/AC/10/20/26"
            />
            <p className="text-xs text-muted-foreground">Printed as “Ref.No-{refNo || "…"}”.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="03.06.2026"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="heading">Heading</Label>
          <Input
            id="heading"
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            placeholder="NOTICE"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="subject">Subject</Label>
          <Input
            id="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Schedule of Summer Quarter/Back Paper Examinations – June 2026"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="body">Body</Label>
          <Textarea
            id="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Type the notice body. Leave a blank line between paragraphs."
            className="min-h-[220px]"
          />
          <p className="text-xs text-muted-foreground">
            Separate paragraphs with a blank line. Text is justified, like the official format.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="signatoryName">Signatory name (optional)</Label>
            <Input
              id="signatoryName"
              value={signatoryName}
              onChange={(e) => setSignatoryName(e.target.value)}
              placeholder="(leave blank to omit)"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="signatoryTitle">Signatory designation</Label>
            <Input
              id="signatoryTitle"
              value={signatoryTitle}
              onChange={(e) => setSignatoryTitle(e.target.value)}
              placeholder="Pro Vice Chancellor"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-md border p-3">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={includeSignature}
            onChange={(e) => setIncludeSignature(e.target.checked)}
          />
          <span className="text-sm">Include the official signature image</span>
        </label>

        <Button onClick={onGenerate} disabled={busy}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <FileDown className="mr-2 h-4 w-4" />
          )}
          Generate PDF
        </Button>
      </div>

      {/* ---- Live preview ---- */}
      <div className="lg:sticky lg:top-20 lg:h-fit">
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          Live preview
        </p>
        <Card className="overflow-hidden">
          <CardContent className="bg-white p-8 text-black">
            <div className="font-serif">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={HEADER_SRC} alt="College header" className="mb-5 w-full" />

              <div className="mb-5 flex items-start justify-between text-[13px] font-bold">
                <span>Ref.No-{refNo || "…"}</span>
                <span>Date:{date || "…"}</span>
              </div>

              <h2 className="mb-4 text-center text-lg font-bold underline">
                {heading || "NOTICE"}
              </h2>

              {subject && (
                <h3 className="mb-4 text-[14px] font-bold underline">{subject}</h3>
              )}

              <div className="space-y-3">
                {paragraphs.length > 0 ? (
                  paragraphs.map((p, i) => (
                    <p
                      key={i}
                      className="text-[13px] font-bold leading-relaxed"
                      style={{ textAlign: "justify" }}
                    >
                      {p}
                    </p>
                  ))
                ) : (
                  <p className="text-[13px] italic text-gray-400">
                    Body preview appears here…
                  </p>
                )}
              </div>

              <div className="mt-8">
                {includeSignature && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={SIGNATURE_SRC}
                    alt="Signature"
                    className="mb-1 w-[120px]"
                  />
                )}
                {signatoryName && (
                  <div className="text-[13px] font-bold">{signatoryName}</div>
                )}
                <div className="text-[14px] font-bold">{signatoryTitle}</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <Download className="h-3 w-3" />
          The downloaded PDF uses crisp serif text and the official header &amp;
          signature.
        </p>
      </div>
    </div>
  );
}
