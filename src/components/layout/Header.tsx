"use client";

import { 
  Bell, 
  Upload, 
  FileSpreadsheet, 
  Download, 
  X, 
  CheckCircle, 
  Check,
  Calendar,
  Trophy,
  CheckCircle2,
  AlertTriangle,
  RotateCcw
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useLayoutStore } from "@/store/useLayoutStore";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import * as XLSX from "xlsx";

function detectDelimiter(firstLine: string): string {
  const tabs = (firstLine.match(/\t/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  if (tabs > commas && tabs > semicolons) return "\t";
  if (semicolons > commas && semicolons > tabs) return ";";
  return ",";
}

function parseCsvLine(line: string, delimiter: string = ","): string[] {
  // Strip enclosing quotes around the whole line if user pasted Excel line
  let cleanLine = line.trim();
  if (cleanLine.startsWith('"') && cleanLine.endsWith('"') && (cleanLine.match(/"/g) || []).length === 2 && cleanLine.includes(delimiter)) {
    cleanLine = cleanLine.slice(1, -1);
  }

  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < cleanLine.length; i++) {
    const char = cleanLine[i];
    if (char === '"') {
      if (inQuotes && cleanLine[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim().replace(/^["']|["']$/g, ""));
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim().replace(/^["']|["']$/g, ""));
  return result;
}

function parseCsv(text: string): Record<string, string>[] {
  // Strip BOM if present
  const cleanText = text.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = parseCsvLine(lines[0], delimiter).map((h) => h.replace(/["\r]/g, "").trim());
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i], delimiter);
    if (values.length === 0 || (values.length === 1 && values[0] === "")) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] !== undefined ? values[idx].replace(/["\r]/g, "").trim() : "";
    });
    rows.push(row);
  }
  return rows;
}

export default function Header() {
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const { title, subtitle, primaryAction } = useLayoutStore();
  const pathname = usePathname();
  const isScholarDetailPage = pathname.startsWith("/scholars/") && pathname !== "/scholars";

  // Current user role tracking
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setCurrentUser(data))
      .catch(() => setCurrentUser(null));
  }, []);

  const isScholar = currentUser?.rawRole === "STUDENT" || currentUser?.rawRole === "SCHOLAR";
  const canUploadBulk = Boolean(
    currentUser &&
    ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "DEAN", "VC"].includes(currentUser.rawRole) &&
    !isScholar
  );

  // CSV Upload Modal State
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  // "schedule" = Exam Date/Time upload | "results" = Marks/Grade upload
  const [csvTab, setCsvTab] = useState<"schedule" | "results">("schedule");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<Record<string, string>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Upload result summary (shown after processing)
  const [uploadResult, setUploadResult] = useState<{
    matchedCount: number;
    matchedScholars: any[];
    skippedCount: number;
    skippedIds: string[];
    message: string;
  } | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleFileSelect = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'xlsx', 'xls'].includes(ext)) {
      toast.error("Please upload a valid Excel (.xlsx, .xls) or CSV file");
      return;
    }
    setCsvFile(file);
    setUploadResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true, dateNF: 'yyyy-mm-dd' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        toast.error("Spreadsheet contains no sheets.");
        return;
      }

      const worksheet = workbook.Sheets[firstSheetName];
      const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "", raw: false });

      if (rawRows.length > 0) {
        const sanitizedRows: Record<string, string>[] = rawRows.map(r => {
          const rowObj: Record<string, string> = {};
          for (const [k, v] of Object.entries(r)) {
            rowObj[String(k).trim()] = v != null ? String(v).trim() : "";
          }
          return rowObj;
        });

        setHeaders(Object.keys(sanitizedRows[0]));
        setParsedRows(sanitizedRows);
        toast.success(`${file.name}: ${sanitizedRows.length} record(s) loaded.`);
      } else {
        setHeaders([]);
        setParsedRows([]);
        toast.error("File is empty or missing data rows.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to parse file. Please verify it is a valid Excel or CSV file.");
    }
  };

  const downloadSampleExcel = () => {
    let sampleData: any[] = [];
    let fileName = "";

    if (csvTab === "schedule") {
      fileName = "exam_schedule_sample.xlsx";
      sampleData = [
        { "System ID": "3443345", "Subject Code": "PHD101", "Exam Date": "2026-11-20", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD601", "Exam Date": "2026-11-22", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD602", "Exam Date": "2026-11-24", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD211", "Exam Date": "2026-11-26", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD620", "Exam Date": "2026-11-28", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
      ];
    } else {
      fileName = "exam_results_sample.xlsx";
      sampleData = [
        { "System ID": "3443345", "Subject Code": "PHD101", "Marks Obtained": 85, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Excellent" },
        { "System ID": "3443345", "Subject Code": "PHD601", "Marks Obtained": 78, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Good" },
        { "System ID": "3443345", "Subject Code": "PHD602", "Marks Obtained": 82, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Very Good" },
        { "System ID": "3443345", "Subject Code": "PHD211", "Marks Obtained": 74, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Good" },
        { "System ID": "3443345", "Subject Code": "PHD620", "Marks Obtained": 88, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Outstanding" },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, csvTab === "schedule" ? "Exam Schedule" : "Exam Results");
    XLSX.writeFile(wb, fileName);
    toast.success(`Sample Excel downloaded: ${fileName}`);
  };

  const downloadSampleCsv = () => {
    let sampleData: any[] = [];
    let fileName = "";

    if (csvTab === "schedule") {
      fileName = "exam_schedule_sample.csv";
      sampleData = [
        { "System ID": "3443345", "Subject Code": "PHD101", "Exam Date": "2026-11-20", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD601", "Exam Date": "2026-11-22", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD602", "Exam Date": "2026-11-24", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD211", "Exam Date": "2026-11-26", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
        { "System ID": "3443345", "Subject Code": "PHD620", "Exam Date": "2026-11-28", "Exam Time": "10:00 AM - 01:00 PM", "Exam Type": "Regular" },
      ];
    } else {
      fileName = "exam_results_sample.csv";
      sampleData = [
        { "System ID": "3443345", "Subject Code": "PHD101", "Marks Obtained": 85, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Excellent" },
        { "System ID": "3443345", "Subject Code": "PHD601", "Marks Obtained": 78, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Good" },
        { "System ID": "3443345", "Subject Code": "PHD602", "Marks Obtained": 82, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Very Good" },
        { "System ID": "3443345", "Subject Code": "PHD211", "Marks Obtained": 74, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Good" },
        { "System ID": "3443345", "Subject Code": "PHD620", "Marks Obtained": 88, "Maximum Marks": 100, "Result": "Pass", "Remarks": "Outstanding" },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const csvContent = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Sample CSV downloaded: ${fileName}`);
  };

  const handleProcessUpload = async () => {
    if (!csvFile) {
      toast.error("Please select a CSV file first");
      return;
    }

    if (parsedRows.length === 0) {
      toast.error("No data rows found in CSV to update");
      return;
    }

    setUploading(true);
    try {
      const endpoint =
        csvTab === "results"
          ? "/api/exams/bulk-update-results-csv"
          : "/api/exams/bulk-update-csv";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: parsedRows })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update exam records");

      // Dispatch event so any mounted ExamsView re-fetches instantly without a page reload
      window.dispatchEvent(new CustomEvent("exam-csv-updated"));

      if (data.matchedCount > 0) {
        toast.success(data.message || `Updated ${data.matchedCount} scholar(s) successfully!`);
      } else {
        toast.error(data.message || "No matched scholars found in database.");
      }

      setUploadResult({
        matchedCount: data.matchedCount || 0,
        matchedScholars: data.matchedScholars || [],
        skippedCount: data.skippedCount || 0,
        skippedIds: data.skippedIds || [],
        message: data.message || ""
      });
    } catch (err: any) {
      toast.error(err.message || "Error updating exam records");
    } finally {
      setUploading(false);
    }
  };

  const resetModalState = () => {
    setCsvModalOpen(false);
    setCsvFile(null);
    setParsedRows([]);
    setHeaders([]);
    setUploadResult(null);
    setCsvTab("schedule");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleTabChange = (tab: "schedule" | "results") => {
    setCsvTab(tab);
    setCsvFile(null);
    setParsedRows([]);
    setHeaders([]);
    setUploadResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-white/80 backdrop-blur-md border-b border-border flex items-center justify-between px-6">
        {/* Left Section: Dynamic Page Title and Subtitle */}
        <div className="flex flex-col justify-center h-full">
          {title && <h1 className="text-lg font-bold text-foreground leading-tight">{title}</h1>}
          {subtitle && <p className="text-xs text-muted leading-tight mt-0.5">{subtitle}</p>}
        </div>

        {/* Right Section: Dynamic Actions, Notifications & Exam Schedule CSV Upload Button */}
        <div className="flex items-center gap-3">
          
          {/* Dynamic Page Action (e.g., Add Button) */}
          {primaryAction && (
            <div className="mr-1">
              {primaryAction}
            </div>
          )}

          {/* Notifications */}
          {!isScholarDetailPage && (
            <div className="relative" ref={notificationsRef}>
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                aria-label="Toggle notifications menu"
                className="relative p-2 text-muted hover:text-foreground transition-colors rounded-full hover:bg-surface-hover cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-danger rounded-full ring-2 ring-white" />
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-border-light overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 z-50">
                  <div className="px-4 py-3 border-b border-border-light flex justify-between items-center bg-background">
                    <h3 className="font-semibold text-sm text-foreground">Notifications</h3>
                    <button className="text-xs text-primary hover:text-primary-hover font-medium">Mark all as read</button>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="px-4 py-3 border-b border-border-light hover:bg-surface-hover transition-colors cursor-pointer">
                        <p className="text-sm font-medium text-foreground">New system update</p>
                        <p className="text-xs text-muted mt-0.5">Version 2.4.1 is now available for deployment.</p>
                        <p className="text-[10px] text-muted-light mt-1.5 font-medium">2 hours ago</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Right of Bell Icon: Upload Exam Schedule & Results Button (Hidden for Scholars/Students) */}
          {canUploadBulk && (
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded-lg shadow-2xs hover:bg-primary-hover hover:shadow transition-all cursor-pointer active:scale-95"
              title="Upload Excel or CSV to update Exam Date, Time or Results by Scholar System ID"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Upload Excel / CSV</span>
            </button>
          )}
        </div>
      </header>

      {/* CSV Upload Modal — Exam Schedule + Exam Results */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-2xl border border-border animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[90vh]">

            {/* Modal Header */}
            <div className="p-5 border-b border-border flex items-center justify-between bg-surface-hover/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0">
                  <FileSpreadsheet className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Upload Excel / CSV</h3>
                  <p className="text-xs text-muted mt-0.5">
                    {csvTab === "schedule"
                      ? "Auto-update exam dates & times by Scholar System ID using Excel (.xlsx, .xls) or CSV (.csv)."
                      : "Auto-update exam results (marks & grade) by Scholar System ID using Excel (.xlsx, .xls) or CSV (.csv)."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetModalState}
                className="p-1.5 text-muted hover:text-foreground rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab Switcher */}
            {!uploadResult && (
              <div className="flex border-b border-border bg-surface-hover/30">
                <button
                  type="button"
                  onClick={() => handleTabChange("schedule")}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold transition-all cursor-pointer ${
                    csvTab === "schedule"
                      ? "text-primary border-b-2 border-primary bg-white"
                      : "text-muted hover:text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  Exam Schedule
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange("results")}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold transition-all cursor-pointer ${
                    csvTab === "results"
                      ? "text-primary border-b-2 border-primary bg-white"
                      : "text-muted hover:text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                  Exam Results
                </button>
              </div>
            )}

            {/* Modal Content */}
            <div className="p-5 flex-1 overflow-y-auto space-y-4">

              {uploadResult ? (
                /* Post-Upload Summary View */
                <div className="space-y-4 py-1">
                  <div className="text-center space-y-1 pb-1">
                    <div className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center ${
                      uploadResult.matchedCount > 0 ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
                    }`}>
                      {uploadResult.matchedCount > 0 ? <CheckCircle2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                    </div>
                    <h4 className="text-base font-bold text-foreground">
                      {uploadResult.matchedCount > 0 ? "Update Completed" : "No Matching Scholars"}
                    </h4>
                    <p className="text-xs text-muted max-w-md mx-auto">
                      {uploadResult.message}
                    </p>
                  </div>

                  {/* Matched Scholars - Updated */}
                  {uploadResult.matchedCount > 0 && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                          <Check className="w-4 h-4 text-emerald-600" />
                          Matched &amp; Updated in Database ({uploadResult.matchedCount})
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                          Active in System
                        </span>
                      </div>
                      <div className="divide-y divide-emerald-200/60 bg-white rounded-lg border border-emerald-200/60 overflow-hidden max-h-48 overflow-y-auto">
                        {uploadResult.matchedScholars.map((s: any, idx: number) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between text-xs hover:bg-emerald-50/30">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                {s.systemId}
                              </span>
                              <span className="font-medium text-foreground">{s.name}</span>
                            </div>
                            <span className="text-muted text-[11px] font-medium">
                              {s.examDate ? `${s.examDate} • ${s.examTime}` : `${s.marks} (${s.result})`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Skipped Unmatched Scholars */}
                  {uploadResult.skippedCount > 0 && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                          Unmatched Scholars Skipped ({uploadResult.skippedCount})
                        </span>
                        <span className="text-[10px] font-medium text-muted bg-slate-200/60 px-2 py-0.5 rounded-full">
                          Ignored (Not in Database)
                        </span>
                      </div>
                      <p className="text-[11px] text-muted leading-relaxed">
                        These System IDs were present in your CSV but do not exist in the scholars database, so only the matched scholars above were updated:
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1 max-h-28 overflow-y-auto">
                        {uploadResult.skippedIds.map((id: string, idx: number) => (
                          <span key={idx} className="px-2 py-0.5 bg-slate-200/80 text-slate-700 rounded text-[11px] font-mono font-medium">
                            {id}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Info Banner & Download Sample */}
                  {csvTab === "schedule" ? (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 flex items-center justify-between flex-wrap gap-2.5">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-xs text-slate-700 font-medium">
                          Required columns:{" "}
                          <strong className="text-primary">System ID</strong>,{" "}
                          <strong className="text-primary">Exam Date</strong>,{" "}
                          <strong className="text-primary">Exam Time</strong>{" "}
                          <span className="text-muted">(Optional: Subject Code, Exam Type)</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={downloadSampleExcel}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200/80 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                          Sample Excel (.xlsx)
                        </button>
                        <button
                          type="button"
                          onClick={downloadSampleCsv}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Sample CSV (.csv)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between flex-wrap gap-2.5">
                      <div className="flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="text-xs text-slate-700 font-medium">
                          Required columns:{" "}
                          <strong className="text-amber-700">System ID</strong>,{" "}
                          <strong className="text-amber-700">Marks Obtained</strong>,{" "}
                          <strong className="text-amber-700">Maximum Marks</strong>,{" "}
                          <strong className="text-amber-700">Result</strong>{" "}
                          <span className="text-muted">(Optional: Subject Code, Remarks)</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={downloadSampleExcel}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200/80 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                          Sample Excel (.xlsx)
                        </button>
                        <button
                          type="button"
                          onClick={downloadSampleCsv}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200/80 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Sample CSV (.csv)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Hidden file input supporting both Excel and CSV */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv, .xlsx, .xls, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileSelect(file);
                    }}
                  />

                  {/* Dropzone */}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleFileSelect(file);
                    }}
                    className={`p-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${
                      csvFile
                        ? "border-emerald-400 bg-emerald-50/40"
                        : csvTab === "results"
                        ? "border-border hover:border-amber-400/60 hover:bg-amber-50/30 bg-surface"
                        : "border-border hover:border-primary/50 hover:bg-surface-hover/60 bg-surface"
                    }`}
                  >
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${
                      csvFile
                        ? "bg-emerald-100"
                        : csvTab === "results"
                        ? "bg-amber-50 text-amber-600"
                        : "bg-primary/10 text-primary"
                    }`}>
                      {csvFile
                        ? <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
                        : csvTab === "results"
                        ? <Trophy className="w-6 h-6 text-amber-600" />
                        : <Upload className="w-6 h-6 text-primary" />}
                    </div>

                    <div className="text-center">
                      {csvFile ? (
                        <div>
                          <p className="text-xs font-bold text-foreground flex items-center justify-center gap-1.5">
                            <CheckCircle className="w-4 h-4 text-emerald-600" /> {csvFile.name}
                          </p>
                          <p className="text-[11px] text-muted mt-0.5">
                            {(csvFile.size / 1024).toFixed(1)} KB &bull; Click or drag to replace
                          </p>
                        </div>
                      ) : csvTab === "results" ? (
                        <div>
                          <p className="text-xs font-bold text-foreground">
                            Click to upload or drag &amp; drop Exam Results (Excel or CSV)
                          </p>
                          <p className="text-[11px] text-muted mt-0.5">
                            Supports .xlsx, .xls and .csv &bull; System ID, Subject Code, Marks Obtained, Maximum Marks, Result
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs font-bold text-foreground">
                            Click to upload or drag &amp; drop Exam Schedule (Excel or CSV)
                          </p>
                          <p className="text-[11px] text-muted mt-0.5">
                            Supports .xlsx, .xls and .csv &bull; System ID, Subject Code, Exam Date (YYYY-MM-DD), Exam Time
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Data Preview Table */}
                  {parsedRows.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Preview ({parsedRows.length} {csvTab === "results" ? "Result" : "Exam"} Records Detected)
                        </span>
                        <span className="text-[11px] text-muted">Showing first {Math.min(5, parsedRows.length)} rows</span>
                      </div>

                      <div className="border border-border rounded-lg overflow-hidden bg-background shadow-2xs max-h-52 overflow-x-auto">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="bg-surface-hover/80 text-muted uppercase font-bold text-[9px] border-b border-border">
                            <tr>
                              <th className="py-2 px-3 text-center w-10">#</th>
                              {headers.map((h, i) => (
                                <th key={i} className="py-2 px-3 whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {parsedRows.slice(0, 5).map((row, idx) => (
                              <tr key={idx} className="hover:bg-surface-hover/40 transition-colors">
                                <td className="py-1.5 px-3 text-center text-muted font-mono">{idx + 1}</td>
                                {headers.map((h, i) => {
                                  const val = row[h] || "-";
                                  const isResult = h.toLowerCase().includes("result");
                                  const resultColor =
                                    val === "PASS" ? "text-emerald-600 font-bold" :
                                    val === "FAIL" ? "text-red-500 font-bold" :
                                    val === "RE_EXAM_REQUIRED" ? "text-amber-600 font-bold" : "";
                                  return (
                                    <td key={i} className={`py-1.5 px-3 whitespace-nowrap font-medium ${isResult && resultColor ? resultColor : "text-foreground"}`}>
                                      {val}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-border flex items-center justify-between bg-surface-hover/30">
              {uploadResult ? (
                <>
                  <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    {uploadResult.matchedCount} updated in database
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadResult(null);
                        setCsvFile(null);
                        setParsedRows([]);
                        setHeaders([]);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Upload Another File
                    </button>
                    <button
                      type="button"
                      onClick={resetModalState}
                      className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary-hover transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      Done
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold text-muted">
                    {csvFile ? (
                      <span className="text-foreground font-bold">{parsedRows.length} records ready to process</span>
                    ) : (
                      "No file selected"
                    )}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetModalState}
                      disabled={uploading}
                      className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleProcessUpload}
                      disabled={!csvFile || parsedRows.length === 0 || uploading}
                      className={`px-5 py-2 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer ${
                        csvTab === "results"
                          ? "bg-amber-500 hover:bg-amber-600"
                          : "bg-primary hover:bg-primary-hover"
                      }`}
                    >
                      {uploading ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Updating Database...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          {csvTab === "results" ? "Upload Results" : "Upload Schedule"}{parsedRows.length > 0 ? ` (${parsedRows.length})` : ""}
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>

          </div>
        </div>
      )}
    </>
  );
}
