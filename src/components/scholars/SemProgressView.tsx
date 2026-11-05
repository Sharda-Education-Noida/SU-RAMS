"use client";

import React, { useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { 
  ClipboardList, 
  Plus, 
  FileText, 
  Upload, 
  CheckCircle, 
  AlertCircle, 
  Calendar, 
  Trash2, 
  Edit, 
  FileCheck,
  Check,
  ExternalLink,
  Award,
  X,
  Eye,
  Download,
  Receipt,
  MessageSquare,
  GraduationCap,
  Sparkles,
  Lightbulb,
  ArrowRight,
  ArrowLeft
} from "lucide-react";

interface SemReport {
  id?: string;
  semesterNo: number;
  semesterName: string;
  academicSession: string;
  registrationDate: string;
  registrationFormUrl: string;
  registrationFormName?: string;
  progressReportUrl: string;
  fileName?: string;
  feeReceiptUrl?: string;
  evaluation: "SATISFACTORY" | "UNSATISFACTORY" | "NEEDS_IMPROVEMENT" | "PENDING";
  remarks: string;
  verificationStatus: "PENDING_VERIFICATION" | "APPROVED" | "REJECTED";
  uploadedAt?: string;
}

export default function SemProgressView({ 
  scholarId, 
  currentUser,
  onReportsChange
}: { 
  scholarId: string; 
  currentUser: any; 
  onReportsChange?: () => void;
}) {
  const [reports, setReports] = useState<SemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Multi-step state: 1: Basic Information, 2: Documents, 3: Remarks & Submit
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // File Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<"progressReport" | "registrationForm" | "feeReceipt" | null>(null);
  const [uploadTarget, setUploadTarget] = useState<"progressReport" | "registrationForm" | "feeReceipt" | null>(null);
  const [uploading, setUploading] = useState(false);

  // Delete modal state
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // View Remarks Modal State (never auto-closes on click or mouse move)
  const [viewRemarksModal, setViewRemarksModal] = useState<{
    semesterName: string;
    academicSession?: string;
    evaluation?: string;
    remarks: string;
  } | null>(null);

  // Tooltip State for long text
  const [hoverTooltip, setHoverTooltip] = useState<{ text: string; x: number; y: number; isBelow?: boolean } | null>(null);

  const showTooltip = (e: React.MouseEvent, text?: string | null) => {
    if (!text || text === "-" || text.trim() === "") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const showBelow = rect.top < 60;
    setHoverTooltip({
      text,
      x: rect.left + rect.width / 2,
      y: showBelow ? rect.bottom + 8 : rect.top - 8,
      isBelow: showBelow
    });
  };

  const hideTooltip = () => {
    setHoverTooltip(null);
  };

  // Form State
  const [formData, setFormData] = useState<{
    semesterNo: number;
    academicSession: string;
    registrationDate: string;
    registrationFormUrl: string;
    registrationFormName: string;
    progressReportUrl: string;
    progressReportName: string;
    feeReceiptUrl: string;
    evaluation: "SATISFACTORY" | "UNSATISFACTORY" | "NEEDS_IMPROVEMENT" | "PENDING";
    remarks: string;
  }>({
    semesterNo: 1,
    academicSession: "2026 - 2027",
    registrationDate: new Date().toISOString().split("T")[0],
    registrationFormUrl: "",
    registrationFormName: "",
    progressReportUrl: "",
    progressReportName: "",
    feeReceiptUrl: "",
    evaluation: "SATISFACTORY",
    remarks: ""
  });

  const isScholar = currentUser?.rawRole === "STUDENT" || currentUser?.rawRole === "SCHOLAR";
  const isCoordinator = !isScholar && ["COORDINATOR", "ADMIN", "SUPER_ADMIN"].includes(currentUser?.rawRole);
  const isRdcAdmin = !isScholar && ["RDC_ADMIN", "SUPER_ADMIN", "ADMIN"].includes(currentUser?.rawRole);
  const isSupervisor = !isScholar && ["SUPERVISOR", "CO_SUPERVISOR", "ADMIN", "SUPER_ADMIN"].includes(currentUser?.rawRole);
  const canManageReports = isCoordinator || isRdcAdmin || isSupervisor;

  const fetchReports = async () => {
    try {
      const res = await fetch(`/api/scholars/${scholarId}/sem-progress`);
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports || []);
        onReportsChange?.();
      }
    } catch {
      toast.error("Failed to load semester progress reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (scholarId) fetchReports();
  }, [scholarId]);

  const handleOpenNew = () => {
    // Pick the first unrecorded semester between 1 and 8
    const existingSemesters = new Set(reports.map(r => r.semesterNo));
    let nextSem = 1;
    for (let i = 1; i <= 8; i++) {
      if (!existingSemesters.has(i)) {
        nextSem = i;
        break;
      }
    }

    setEditingId(null);
    setStep(1);
    setFormData({
      semesterNo: nextSem,
      academicSession: `${new Date().getFullYear()} - ${new Date().getFullYear() + 1}`,
      registrationDate: new Date().toISOString().split("T")[0],
      registrationFormUrl: "",
      registrationFormName: "",
      progressReportUrl: "",
      progressReportName: "",
      feeReceiptUrl: "",
      evaluation: "SATISFACTORY",
      remarks: ""
    });
    setModalOpen(true);
  };

  const handleEdit = (report: SemReport) => {
    setEditingId(report.id || null);
    setStep(1);
    setFormData({
      semesterNo: report.semesterNo,
      academicSession: report.academicSession || `${new Date().getFullYear()} - ${new Date().getFullYear() + 1}`,
      registrationDate: report.registrationDate,
      registrationFormUrl: report.registrationFormUrl,
      registrationFormName: report.registrationFormName || "Registration_Form.pdf",
      progressReportUrl: report.progressReportUrl,
      progressReportName: report.fileName || "Progress_Report.pdf",
      feeReceiptUrl: report.feeReceiptUrl || "",
      evaluation: report.evaluation,
      remarks: report.remarks
    });
    setModalOpen(true);
  };

  const triggerUpload = (target: "progressReport" | "registrationForm" | "feeReceipt") => {
    uploadTargetRef.current = target;
    setUploadTarget(target);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = uploadTargetRef.current || uploadTarget;
    if (!file || !target) return;

    setUploading(true);
    const body = new FormData();
    body.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      const uploadedUrl = data.url || data.filePath;
      if (!uploadedUrl) throw new Error("No file path returned");

      if (target === "progressReport") {
        setFormData(prev => ({ 
          ...prev, 
          progressReportUrl: uploadedUrl, 
          progressReportName: file.name 
        }));
        toast.success("Progress report uploaded successfully");
      } else if (target === "registrationForm") {
        setFormData(prev => ({ 
          ...prev, 
          registrationFormUrl: uploadedUrl, 
          registrationFormName: file.name 
        }));
        toast.success("Registration form uploaded successfully");
      } else if (target === "feeReceipt") {
        setFormData(prev => ({ 
          ...prev, 
          feeReceiptUrl: uploadedUrl 
        }));
        toast.success("Fee receipt uploaded successfully");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to upload document");
    } finally {
      setUploading(false);
      uploadTargetRef.current = null;
      setUploadTarget(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (step < 3) {
      setStep((step + 1) as any);
      return;
    }
    setSubmitting(true);

    try {
      const payload = {
        id: editingId,
        semesterNo: formData.semesterNo,
        semesterName: `Semester ${formData.semesterNo}`,
        academicSession: formData.academicSession,
        registrationDate: formData.registrationDate,
        registrationFormUrl: formData.registrationFormUrl,
        registrationFormName: formData.registrationFormName,
        progressReportUrl: formData.progressReportUrl,
        fileName: formData.progressReportName,
        feeReceiptUrl: formData.feeReceiptUrl,
        evaluation: formData.evaluation,
        remarks: formData.remarks
      };

      const res = await fetch(`/api/scholars/${scholarId}/sem-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error("Failed to save report");

      toast.success(editingId ? "Semester report updated successfully" : "Semester report created successfully");
      setModalOpen(false);
      fetchReports();
    } catch (error: any) {
      toast.error(error.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/scholars/${scholarId}/sem-progress?reportId=${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        toast.success("Report removed");
        fetchReports();
      } else {
        toast.error("Failed to delete report");
      }
    } catch {
      toast.error("Error deleting report");
    } finally {
      setDeleteConfirmId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-medium">Loading Semester Progress Reports...</span>
      </div>
    );
  }
  const satisfactoryCount = reports.filter(r => r.evaluation === "SATISFACTORY").length;

  return (
    <div className="p-6 md:p-8 flex-1 space-y-6">
      {/* Hidden file input */}
      <input 
        ref={fileInputRef} 
        type="file" 
        accept=".pdf,.png,.jpg,.jpeg" 
        className="hidden" 
        onChange={handleFileChange} 
      />

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-50/60 via-slate-50/40 to-transparent p-5 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white text-primary flex items-center justify-center shadow-xs border border-blue-100/80 shrink-0">
            <ClipboardList className="w-6 h-6 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-base font-bold text-slate-900 tracking-tight">
                Semester Progress Report
              </h4>
              <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-blue-100/70 text-blue-700 border border-blue-200/60">
                Biannual Review
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-normal">
              Semester Registration Form, Research Milestones &amp; Biannual Evaluation
            </p>
          </div>
        </div>

        {(isCoordinator || isRdcAdmin || isSupervisor) && (
          <button
            onClick={handleOpenNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white text-xs font-semibold rounded-xl shadow-xs hover:bg-primary-hover hover:shadow transition-all shrink-0 active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Add Semester Report
          </button>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-slate-300 transition-colors flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-center text-primary shrink-0">
            <GraduationCap className="w-5 h-5 text-primary" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Registered</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{reports.length} <span className="text-xs font-normal text-slate-400">Semesters</span></div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-slate-300 transition-colors flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50/80 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <Award className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Satisfactory Rating</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{satisfactoryCount} <span className="text-xs font-normal text-slate-400">/ {reports.length}</span></div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs hover:border-slate-300 transition-colors flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
            <FileCheck className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Documents Uploaded</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{reports.filter(r => r.progressReportUrl || r.registrationFormUrl).length} <span className="text-xs font-normal text-slate-400">/ {reports.length}</span></div>
          </div>
        </div>
      </div>

      {/* Table Section */}
      {reports.length > 0 ? (
        <div className="border border-slate-200/80 rounded-xl overflow-hidden bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3.5 w-28">Semester</th>
                  <th className="py-3 px-3.5">Session</th>
                  <th className="py-3 px-3.5">Reg. Form</th>
                  <th className="py-3 px-3.5">Progress Report</th>
                  <th className="py-3 px-3.5">Fee Receipt</th>
                  <th className="py-3 px-3.5 text-center">Evaluation</th>
                  <th className="py-3 px-3.5">Remarks</th>
                  {canManageReports && <th className="py-3 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((report, idx) => (
                    <tr 
                      key={report.id || idx}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      {/* Semester */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">Semester {report.semesterNo}</span>
                      </td>

                      {/* Session */}
                      <td className="py-3 px-3.5 max-w-[130px]">
                        <div 
                          onMouseEnter={(e) => showTooltip(e, report.academicSession)}
                          onMouseLeave={hideTooltip}
                          className="truncate cursor-default text-slate-600 font-normal"
                          title={report.academicSession || "-"}
                        >
                          {report.academicSession || "-"}
                        </div>
                      </td>

                      {/* Registration Form */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {report.registrationFormUrl ? (
                          <div className="flex items-center gap-1.5">
                            <a 
                              href={report.registrationFormUrl} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary hover:text-primary-hover hover:underline"
                              title="View Registration Form"
                             aria-label="View Registration Form">
                              <FileText className="w-3.5 h-3.5 text-primary" /> View Form <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                            </a>
                            <a
                              href={report.registrationFormUrl}
                              download={report.registrationFormName || "Registration_Form.pdf"}
                              className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="Download Registration Form"
                             aria-label="Download Registration Form">
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Not Uploaded</span>
                        )}
                      </td>

                      {/* Progress Report */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {report.progressReportUrl ? (
                          <div className="flex items-center gap-1.5">
                            <a 
                              href={report.progressReportUrl} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                              title="View Progress Report"
                             aria-label="View Progress Report">
                              <FileCheck className="w-3.5 h-3.5 text-emerald-600" /> View Report <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                            </a>
                            <a
                              href={report.progressReportUrl}
                              download={report.fileName || "Progress_Report.pdf"}
                              className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="Download Progress Report"
                             aria-label="Download Progress Report">
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Not Uploaded</span>
                        )}
                      </td>

                      {/* Fee Receipt */}
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        {report.feeReceiptUrl ? (
                          <div className="flex items-center gap-1.5">
                            <a 
                              href={report.feeReceiptUrl} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                              title="View Fee Receipt"
                             aria-label="View Fee Receipt">
                              <Receipt className="w-3.5 h-3.5 text-slate-500" /> Receipt
                            </a>
                            <a
                              href={report.feeReceiptUrl}
                              download="Fee_Receipt"
                              className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="Download Fee Receipt"
                             aria-label="Download Fee Receipt">
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>

                      {/* Evaluation */}
                      <td className="py-3 px-3.5 text-center whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider ${
                          report.evaluation === "SATISFACTORY" 
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200" 
                            : report.evaluation === "UNSATISFACTORY"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}>
                          {report.evaluation}
                        </span>
                      </td>

                      {/* Remarks (Clickable to view full remarks modal without auto-closing) */}
                      <td className="py-3 px-3.5 max-w-[180px]">
                        {report.remarks && report.remarks !== "-" && report.remarks.trim() !== "" ? (
                          <button
                            type="button"
                            onClick={() => setViewRemarksModal({
                              semesterName: report.semesterName,
                              academicSession: report.academicSession,
                              evaluation: report.evaluation,
                              remarks: report.remarks
                            })}
                            onMouseEnter={(e) => showTooltip(e, report.remarks)}
                            onMouseLeave={hideTooltip}
                            className="group flex items-center gap-1.5 text-left text-slate-600 hover:text-blue-700 transition-colors w-full cursor-pointer py-1 px-1 rounded-lg hover:bg-blue-50/60"
                            title="Click to view full remarks"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-blue-500/80 group-hover:text-blue-600 shrink-0" />
                            <span className="truncate text-xs font-normal group-hover:underline">
                              {report.remarks}
                            </span>
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>

                      {/* Actions */}
                      {canManageReports && (
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {(isCoordinator || isRdcAdmin || isSupervisor) && (
                              <button
                                onClick={() => handleEdit(report)}
                                className="p-1.5 text-slate-400 hover:text-primary transition-colors rounded-lg hover:bg-slate-100"
                                title="Edit Report"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {(isCoordinator || isRdcAdmin) && report.id && (
                              <button
                                onClick={() => setDeleteConfirmId(report.id!)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors rounded-lg hover:bg-rose-50"
                                title="Delete Report"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-12 border border-dashed border-slate-200 rounded-2xl bg-white text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-primary mx-auto mb-3.5 shadow-2xs">
            <ClipboardList className="w-7 h-7 text-primary" />
          </div>
          <h5 className="text-sm font-semibold text-slate-900">No Semester Progress Reports Yet</h5>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5 font-normal">
            Record semester registration forms, research milestones, and bi-annual progress reports for this scholar.
          </p>
          {(isCoordinator || isRdcAdmin || isSupervisor) && (
            <button
              onClick={handleOpenNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white text-xs font-semibold rounded-xl shadow-xs hover:bg-primary-hover hover:shadow transition-all"
            >
              <Plus className="w-4 h-4" /> Add Semester 1 Report
            </button>
          )}
        </div>
      )}

      {/* MULTI-STEP WIZARD MODAL (MATCHING REFERENCE UI) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-slate-50/90 rounded-3xl shadow-2xl w-full max-w-4xl p-6 sm:p-8 border border-white/80 animate-in zoom-in-95 duration-200 my-auto relative">
            {/* Modal Close Button */}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              title="Close Dialog"
            >
              <X className="w-5 h-5" />
            </button>
            
            {/* Top Multi-step Stepper */}
            <div className="flex items-center justify-center max-w-lg mx-auto mb-7 px-4">
              {/* Step 1: Basic Information */}
              <button 
                type="button"
                onClick={() => setStep(1)}
                className="flex flex-col items-center cursor-pointer group outline-none"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                    step === 1
                      ? "bg-blue-600 text-white ring-4 ring-blue-100"
                      : step > 1
                      ? "bg-blue-600 text-white"
                      : "bg-white border-2 border-slate-300 text-slate-500 group-hover:border-blue-400 group-hover:text-blue-600"
                  }`}
                >
                  {step > 1 ? <Check className="w-4 h-4" /> : "1"}
                </div>
                <span className={`text-[12px] mt-2 font-semibold transition-colors ${step === 1 ? "text-blue-600" : "text-slate-500 group-hover:text-blue-600"}`}>
                  Basic Information
                </span>
              </button>

              {/* Connecting Line 1-2 */}
              <div className={`flex-1 h-0.5 mx-3 -mt-6 transition-colors ${step > 1 ? "bg-blue-600" : "bg-blue-200"}`} />

              {/* Step 2: Documents */}
              <button 
                type="button"
                onClick={() => setStep(2)}
                className="flex flex-col items-center cursor-pointer group outline-none"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                    step === 2
                      ? "bg-blue-600 text-white ring-4 ring-blue-100"
                      : step > 2
                      ? "bg-blue-600 text-white"
                      : "bg-white border-2 border-slate-300 text-slate-500 group-hover:border-blue-400 group-hover:text-blue-600"
                  }`}
                >
                  {step > 2 ? <Check className="w-4 h-4" /> : "2"}
                </div>
                <span className={`text-[12px] mt-2 font-semibold transition-colors ${step === 2 ? "text-blue-600" : "text-slate-500 group-hover:text-blue-600"}`}>
                  Documents
                </span>
              </button>

              {/* Connecting Line 2-3 */}
              <div className={`flex-1 h-0.5 mx-3 -mt-6 transition-colors ${step > 2 ? "bg-blue-600" : "bg-slate-200"}`} />

              {/* Step 3: Remarks & Submit */}
              <button 
                type="button"
                onClick={() => setStep(3)}
                className="flex flex-col items-center cursor-pointer group outline-none"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                    step === 3
                      ? "bg-blue-600 text-white ring-4 ring-blue-100"
                      : "bg-white border-2 border-slate-300 text-slate-500 group-hover:border-blue-400 group-hover:text-blue-600"
                  }`}
                >
                  3
                </div>
                <span className={`text-[12px] mt-2 font-semibold transition-colors ${step === 3 ? "text-blue-600" : "text-slate-500 group-hover:text-blue-600"}`}>
                  Remarks &amp; Submit
                </span>
              </button>
            </div>

            {/* Main Content: Left Form Area + Right Quick Info Sidebar */}
            <div className="flex flex-col lg:flex-row gap-5">
              
              {/* Left Form Card */}
              <div className="flex-1 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (step === 3) {
                      handleSubmit(e);
                    } else {
                      setStep((step + 1) as any);
                    }
                  }}
                  onKeyDown={(e) => {
                    // Prevent accidental form submit & auto-close on Enter in single-line inputs
                    if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "TEXTAREA") {
                      e.preventDefault();
                      if (step < 3) setStep((step + 1) as any);
                    }
                  }}
                  className="space-y-5"
                >
                  {/* Banner Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shadow-2xs shrink-0">
                        <FileText className="w-5 h-5 text-blue-600" />
                      </div>
                      <div>
                        <h3 className="text-[15px] font-bold text-slate-900 tracking-tight">
                          {editingId ? "Edit Semester Progress Report" : "New Semester Progress Report & Registration"}
                        </h3>
                        <p className="text-[12px] text-slate-500 font-normal mt-0.5">
                          Record biannual research progress, registration form &amp; fees
                        </p>
                      </div>
                    </div>

                    {/* Right Academic Session Pill */}
                    <div className="flex items-center gap-2.5 px-3 py-1.5 bg-blue-50/70 border border-blue-100 rounded-xl">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <div>
                        <div className="text-[9px] font-semibold text-blue-600 uppercase tracking-wider leading-none">Academic Session</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">{formData.academicSession || "2026 - 2027"}</div>
                      </div>
                    </div>
                  </div>

                  {/* STEP 1: BASIC INFORMATION */}
                  {step === 1 && (
                    <div className="space-y-4 animate-in fade-in duration-200">
                      <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs">
                        <div className="w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          <FileText className="w-2.5 h-2.5" />
                        </div>
                        <span className="text-slate-800 font-bold text-xs">Basic Information</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Semester <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={formData.semesterNo}
                            onChange={(e) => {
                              const sNo = Number(e.target.value);
                              const existing = reports.find(r => r.semesterNo === sNo);
                              if (existing && (!editingId || editingId !== existing.id)) {
                                setEditingId(existing.id || null);
                                setFormData({
                                  semesterNo: sNo,
                                  academicSession: existing.academicSession || `${new Date().getFullYear()} - ${new Date().getFullYear() + 1}`,
                                  registrationDate: existing.registrationDate || new Date().toISOString().split("T")[0],
                                  registrationFormUrl: existing.registrationFormUrl || "",
                                  registrationFormName: existing.registrationFormName || "Registration_Form.pdf",
                                  progressReportUrl: existing.progressReportUrl || "",
                                  progressReportName: existing.fileName || "Progress_Report.pdf",
                                  feeReceiptUrl: existing.feeReceiptUrl || "",
                                  evaluation: existing.evaluation || "SATISFACTORY",
                                  remarks: existing.remarks || ""
                                });
                              } else {
                                setFormData({ ...formData, semesterNo: sNo });
                              }
                            }}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-xs font-medium text-slate-800 transition-all outline-none cursor-pointer shadow-2xs"
                            required
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8].map(s => {
                              const isRecorded = reports.some(r => r.semesterNo === s && r.id !== editingId);
                              return (
                                <option key={s} value={s}>
                                  Semester {s} {isRecorded ? "✓ (Recorded)" : ""}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Academic Session
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 2026 - 2027"
                            value={formData.academicSession}
                            onChange={(e) => setFormData({ ...formData, academicSession: e.target.value })}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-xs font-medium text-slate-800 transition-all placeholder:text-slate-400 outline-none shadow-2xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Registration Date
                          </label>
                          <input
                            type="date"
                            value={formData.registrationDate}
                            onChange={(e) => setFormData({ ...formData, registrationDate: e.target.value })}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-xs font-medium text-slate-800 transition-all outline-none shadow-2xs"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Progress Evaluation
                          </label>
                          <select
                            value={formData.evaluation}
                            onChange={(e) => setFormData({ ...formData, evaluation: e.target.value as any })}
                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-xs font-medium text-slate-800 transition-all cursor-pointer outline-none shadow-2xs"
                          >
                            <option value="SATISFACTORY">Satisfactory</option>
                            <option value="UNSATISFACTORY">Unsatisfactory</option>
                            <option value="NEEDS_IMPROVEMENT">Needs Improvement</option>
                            <option value="PENDING">Pending Review</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: DOCUMENTS */}
                  {step === 2 && (
                    <div className="space-y-3.5 animate-in fade-in duration-200">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs">
                          <div className="w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px]">
                            <FileCheck className="w-2.5 h-2.5" />
                          </div>
                          <span className="text-slate-800 font-bold text-xs">Required Documents</span>
                        </div>
                        {uploading && (
                          <span className="text-[11px] font-medium text-blue-600 animate-pulse flex items-center gap-1">
                            <div className="w-2.5 h-2.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /> Uploading...
                          </span>
                        )}
                      </div>

                      {/* 1. Registration Form Card */}
                      <div className={`p-4 rounded-xl border transition-all ${
                        formData.registrationFormUrl 
                          ? "bg-emerald-50/40 border-emerald-200 shadow-2xs" 
                          : "bg-slate-50/60 border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                      }`}>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              formData.registrationFormUrl 
                                ? "bg-emerald-100 text-emerald-700 border-emerald-200" 
                                : "bg-blue-50 text-blue-600 border-blue-100"
                            }`}>
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-800 text-xs">Semester Registration Form</span>
                                <span className="text-[10px] font-medium px-2 py-0.2 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Required</span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                                {formData.registrationFormUrl ? (
                                  <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                    <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                    {formData.registrationFormName || "Registration_Form.pdf"}
                                  </span>
                                ) : (
                                  "Upload signed semester registration document"
                                )}
                              </p>
                            </div>
                          </div>

                          {/* Action Buttons: View, Download, Re-upload (Icon only) or Upload */}
                          <div className="shrink-0">
                            {formData.registrationFormUrl ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={formData.registrationFormUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="View Registration Form"
                                 aria-label="View Registration Form">
                                  <Eye className="w-4 h-4 text-blue-600" />
                                </a>
                                <a
                                  href={formData.registrationFormUrl}
                                  download={formData.registrationFormName || "Registration_Form.pdf"}
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Download Registration Form"
                                 aria-label="Download Registration Form">
                                  <Download className="w-4 h-4 text-emerald-600" />
                                </a>
                                <button
                                  type="button"
                                  disabled={uploading}
                                  onClick={() => triggerUpload("registrationForm")}
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Re-upload Registration Form"
                                >
                                  <Upload className="w-4 h-4 text-slate-500" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={uploading}
                                onClick={() => triggerUpload("registrationForm")}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all active:scale-[0.98]"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 2. Progress Report Card */}
                      <div className={`p-4 rounded-xl border transition-all ${
                        formData.progressReportUrl 
                          ? "bg-emerald-50/40 border-emerald-200 shadow-2xs" 
                          : "bg-slate-50/60 border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                      }`}>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              formData.progressReportUrl 
                                ? "bg-emerald-100 text-emerald-700 border-emerald-200" 
                                : "bg-indigo-50 text-indigo-600 border-indigo-100"
                            }`}>
                              <FileCheck className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-800 text-xs">Semester Progress Report</span>
                                <span className="text-[10px] font-medium px-2 py-0.2 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Required</span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                                {formData.progressReportUrl ? (
                                  <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                    <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                    {formData.progressReportName || "Progress_Report.pdf"}
                                  </span>
                                ) : (
                                  "Upload detailed bi-annual progress report (PDF)"
                                )}
                              </p>
                            </div>
                          </div>

                          {/* Action Buttons: View, Download, Re-upload (Icon only) or Upload */}
                          <div className="shrink-0">
                            {formData.progressReportUrl ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={formData.progressReportUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="View Progress Report"
                                 aria-label="View Progress Report">
                                  <Eye className="w-4 h-4 text-blue-600" />
                                </a>
                                <a
                                  href={formData.progressReportUrl}
                                  download={formData.progressReportName || "Progress_Report.pdf"}
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Download Progress Report"
                                 aria-label="Download Progress Report">
                                  <Download className="w-4 h-4 text-emerald-600" />
                                </a>
                                <button
                                  type="button"
                                  disabled={uploading}
                                  onClick={() => triggerUpload("progressReport")}
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Re-upload Progress Report"
                                >
                                  <Upload className="w-4 h-4 text-slate-500" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={uploading}
                                onClick={() => triggerUpload("progressReport")}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all active:scale-[0.98]"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 3. Fee Receipt Card */}
                      <div className={`p-4 rounded-xl border transition-all ${
                        formData.feeReceiptUrl 
                          ? "bg-emerald-50/40 border-emerald-200 shadow-2xs" 
                          : "bg-slate-50/60 border-slate-200/90 hover:border-slate-300 hover:bg-slate-50"
                      }`}>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              formData.feeReceiptUrl 
                                ? "bg-emerald-100 text-emerald-700 border-emerald-200" 
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}>
                              <Receipt className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-800 text-xs">Semester Fee Receipt</span>
                                <span className="text-[10px] font-medium px-2 py-0.2 rounded-full bg-slate-100 text-slate-600 border border-slate-200">Optional</span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                                {formData.feeReceiptUrl ? (
                                  <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                    <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                    Fee Receipt Uploaded
                                  </span>
                                ) : (
                                  "Proof of semester fee payment receipt (PDF/Image)"
                                )}
                              </p>
                            </div>
                          </div>

                          {/* Action Buttons: View, Download, Re-upload (Icon only) or Upload */}
                          <div className="shrink-0">
                            {formData.feeReceiptUrl ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={formData.feeReceiptUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="View Fee Receipt"
                                 aria-label="View Fee Receipt">
                                  <Eye className="w-4 h-4 text-blue-600" />
                                </a>
                                <a
                                  href={formData.feeReceiptUrl}
                                  download="Fee_Receipt"
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Download Fee Receipt"
                                 aria-label="Download Fee Receipt">
                                  <Download className="w-4 h-4 text-emerald-600" />
                                </a>
                                <button
                                  type="button"
                                  disabled={uploading}
                                  onClick={() => triggerUpload("feeReceipt")}
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition-all shadow-2xs hover:scale-105 active:scale-95"
                                  title="Re-upload Fee Receipt"
                                >
                                  <Upload className="w-4 h-4 text-slate-500" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={uploading}
                                onClick={() => triggerUpload("feeReceipt")}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white shadow-xs transition-all active:scale-[0.98]"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 3: REMARKS & FINAL SUBMIT */}
                  {step === 3 && (
                    <div className="space-y-4 animate-in fade-in duration-200">
                      <div className="flex items-center gap-2 text-blue-600 font-semibold text-xs">
                        <div className="w-4 h-4 rounded bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          <MessageSquare className="w-2.5 h-2.5" />
                        </div>
                        <span className="text-slate-800 font-bold text-xs">Step 3: Supervisor / Committee Remarks</span>
                      </div>

                      {/* Remarks Input - Prominently open for input */}
                      <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 shadow-2xs">
                        <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                          Supervisor / Committee Remarks
                          <span className="text-[11px] font-normal text-slate-400 ml-1">(Milestones, evaluation notes, recommendations)</span>
                        </label>
                        <textarea
                          rows={4}
                          autoFocus
                          placeholder="Enter remarks regarding research milestones achieved, recommendations or next targets..."
                          value={formData.remarks}
                          onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-xs text-slate-800 font-normal transition-all placeholder:text-slate-400 outline-none resize-none leading-relaxed shadow-2xs"
                        />
                      </div>

                      {/* Overview Review Box */}
                      <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 text-xs space-y-2">
                        <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Submission Summary</div>
                        <div className="grid grid-cols-2 gap-2 text-[12px]">
                          <div><span className="text-slate-500">Semester:</span> <strong className="text-slate-800">Semester {formData.semesterNo}</strong></div>
                          <div><span className="text-slate-500">Session:</span> <strong className="text-slate-800">{formData.academicSession || "N/A"}</strong></div>
                          <div><span className="text-slate-500">Registration Date:</span> <strong className="text-slate-800">{formData.registrationDate}</strong></div>
                          <div><span className="text-slate-500">Evaluation:</span> <strong className="text-emerald-700">{formData.evaluation}</strong></div>
                          <div><span className="text-slate-500">Registration Form:</span> <strong className={formData.registrationFormUrl ? "text-emerald-700" : "text-amber-700"}>{formData.registrationFormUrl ? "✓ Uploaded" : "Pending"}</strong></div>
                          <div><span className="text-slate-500">Progress Report:</span> <strong className={formData.progressReportUrl ? "text-emerald-700" : "text-amber-700"}>{formData.progressReportUrl ? "✓ Uploaded" : "Pending"}</strong></div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Navigation Buttons (Bottom) */}
                  <div className="flex items-center justify-between pt-5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        if (step > 1) setStep((step - 1) as any);
                        else setModalOpen(false);
                      }}
                      className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> {step === 1 ? "Cancel" : "Back"}
                    </button>

                    <div>
                      {step < 3 ? (
                        <button
                          key="btn-next-step"
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setStep((step + 1) as any);
                          }}
                          className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs hover:shadow transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          {step === 1 ? "Next: Documents →" : "Next: Add Remarks →"}
                        </button>
                      ) : (
                        <button
                          key="btn-final-submit"
                          type="button"
                          disabled={submitting || uploading}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleSubmit(e);
                          }}
                          className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs hover:shadow transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle className="w-4 h-4" />
                          {submitting ? "Saving..." : editingId ? "Update Semester Report" : "Save Semester Report"}
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>

              {/* Right Sidebar Card: Quick Info (Matching Image) */}
              <div className="w-full lg:w-72 shrink-0 bg-gradient-to-b from-blue-50/50 via-slate-50/40 to-blue-50/30 p-5 rounded-2xl border border-blue-100/70 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2 text-blue-600 font-bold text-xs">
                    <Lightbulb className="w-4 h-4 text-blue-600" />
                    <span>Quick Info</span>
                  </div>
                  <p className="text-[12px] text-slate-500 leading-relaxed font-normal">
                    {step === 1 && "Please fill in all the details carefully. You can save and continue later if needed."}
                    {step === 2 && "Upload your signed semester registration form and detailed bi-annual research progress report."}
                    {step === 3 && "Review summary details and add supervisor evaluation remarks before saving."}
                  </p>
                </div>

                {/* Checklist Graphic / Illustration matching the uploaded screenshot */}
                <div className="mt-6 flex flex-col items-center justify-center p-3 bg-white/90 rounded-2xl border border-blue-100 shadow-2xs">
                  <div className="relative w-28 h-32 flex items-center justify-center">
                    <svg className="w-24 h-28" viewBox="0 0 100 120" fill="none" xmlns="http://www.w3.org/2000/svg">
                      {/* Soft ambient background */}
                      <rect x="15" y="15" width="70" height="95" rx="12" fill="#EFF6FF" />
                      {/* Clipboard body */}
                      <rect x="20" y="20" width="60" height="85" rx="8" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="2.5" />
                      {/* Clipboard top clip */}
                      <rect x="36" y="14" width="28" height="12" rx="4" fill="#3B82F6" />
                      <circle cx="50" cy="18" r="2.5" fill="#FFFFFF" />
                      {/* Check row 1 */}
                      <path d="M30 42L34 46L42 38" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <line x1="48" y1="42" x2="68" y2="42" stroke="#93C5FD" strokeWidth="2.5" strokeLinecap="round"/>
                      {/* Check row 2 */}
                      <path d="M30 60L34 64L42 56" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <line x1="48" y1="60" x2="68" y2="60" stroke="#93C5FD" strokeWidth="2.5" strokeLinecap="round"/>
                      {/* Check row 3 */}
                      <path d="M30 78L34 82L42 74" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      <line x1="48" y1="78" x2="68" y2="78" stroke="#93C5FD" strokeWidth="2.5" strokeLinecap="round"/>
                      {/* Pencil */}
                      <rect x="76" y="65" width="5" height="22" rx="1.5" transform="rotate(-15 76 65)" fill="#8B5CF6" />
                      {/* Green Check Circle Badge */}
                      <circle cx="74" cy="85" r="11" fill="#10B981" />
                      <path d="M70 85L73 88L78 82" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-1 text-center">
                    {step === 1 ? "Step 1 of 3: Basic Info" : step === 2 ? "Step 2 of 3: Documents" : "Step 3 of 3: Finalize"}
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mb-3">
              <Trash2 className="w-5 h-5 text-rose-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">Delete Semester Report?</h3>
            <p className="text-xs text-slate-500 mb-6 font-normal">
              Are you sure you want to delete this semester report? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-4 py-2 bg-rose-600 text-white text-xs font-semibold rounded-xl hover:bg-rose-700 shadow-xs"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Remarks Modal (Never auto-closes on click or mouse move) */}
      {viewRemarksModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setViewRemarksModal(null)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 border border-slate-200 animate-in zoom-in-95 duration-200 relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {viewRemarksModal.semesterName} Remarks
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                    {viewRemarksModal.academicSession && (
                      <span>Session: {viewRemarksModal.academicSession}</span>
                    )}
                    {viewRemarksModal.evaluation && (
                      <span className={`px-2 py-0.2 rounded-full font-semibold uppercase text-[9px] ${
                        viewRemarksModal.evaluation === "SATISFACTORY"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}>
                        {viewRemarksModal.evaluation}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewRemarksModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Remarks Content */}
            <div className="mt-4 p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 text-xs text-slate-800 leading-relaxed font-normal whitespace-pre-wrap max-h-72 overflow-y-auto select-text">
              {viewRemarksModal.remarks}
            </div>

            {/* Footer */}
            <div className="flex justify-end pt-4 mt-2">
              <button
                type="button"
                onClick={() => setViewRemarksModal(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Tooltip for Truncated Text */}
      {hoverTooltip && (
        <div
          style={{ left: `${hoverTooltip.x}px`, top: `${hoverTooltip.y}px` }}
          className={`fixed -translate-x-1/2 z-[9999] pointer-events-none px-3 py-1.5 bg-slate-900/95 text-white text-xs font-medium rounded-lg shadow-2xl max-w-sm whitespace-normal break-words border border-slate-700 animate-in fade-in duration-150 ${
            hoverTooltip.isBelow ? "translate-y-0" : "-translate-y-full"
          }`}
        >
          {hoverTooltip.text}
          {hoverTooltip.isBelow ? (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-[-1px] border-4 border-transparent border-b-slate-900/95" />
          ) : (
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-[-1px] border-4 border-transparent border-t-slate-900/95" />
          )}
        </div>
      )}
    </div>
  );
}
