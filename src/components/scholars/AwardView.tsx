"use client";

import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { 
  Award, 
  Calendar, 
  Save, 
  CheckCircle, 
  Clock,
  CalendarDays,
  AlertTriangle,
  Mail,
  Send,
  AlertCircle,
  GraduationCap,
  Activity,
  Check
} from "lucide-react";
import { SCHOLAR_STATUSES, PHD_PROGRESS_STATUSES } from "@/lib/constants";

interface AwardViewProps {
  scholarId: string;
  currentUser: any;
  scholarDetails?: any;
  onScholarUpdate?: () => void;
  onAlertChange?: (hasAlert: boolean) => void;
}

export default function AwardView({
  scholarId,
  currentUser,
  scholarDetails,
  onScholarUpdate,
  onAlertChange
}: AwardViewProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Dates
  const [thesisDate, setThesisDate] = useState<string>("");
  const [defanceVivaDate, setDefanceVivaDate] = useState<string>("");

  // Statuses
  const [phdStatus, setPhdStatus] = useState<string>("");
  const [status, setStatus] = useState<string>("ACTIVE");

  const [lastSaved, setLastSaved] = useState<{ 
    thesisDate: string; 
    defanceVivaDate: string;
    phdStatus: string;
    status: string;
  } | null>(null);

  // Expiry & Alert State
  const [daysCompleted, setDaysCompleted] = useState<number>(0);
  const [daysRemaining, setDaysRemaining] = useState<number>(60);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [has50DaysAlert, setHas50DaysAlert] = useState<boolean>(false);
  const [assignedEmailSentAt, setAssignedEmailSentAt] = useState<string | null>(null);
  const [emailSentAt, setEmailSentAt] = useState<string | null>(null);
  const [scholarEmail, setScholarEmail] = useState<string>("");

  const isScholar = currentUser?.rawRole === "STUDENT" || currentUser?.rawRole === "SCHOLAR";
  const isRdcOrAdmin = !isScholar && ["SUPER_ADMIN", "RDC_ADMIN", "COORDINATOR"].includes(currentUser?.rawRole);

  const calculateDays = (dateStr: string, currentPhdStatus: string) => {
    if (!dateStr) {
      setDaysCompleted(0);
      setDaysRemaining(60);
      setIsExpired(false);
      setHas50DaysAlert(false);
      if (onAlertChange) onAlertChange(false);
      return;
    }
    const assignedTime = new Date(dateStr).getTime();
    if (isNaN(assignedTime)) return;

    const diffTime = Date.now() - assignedTime;
    const completed = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    const remaining = Math.max(0, 60 - completed);

    const isSubmitted = currentPhdStatus === "THESIS_SUBMITTED" || currentPhdStatus === "AWARDED";
    const expired = completed >= 60 && !isSubmitted;
    const alertActive = completed >= 50 && completed < 60 && !isSubmitted;

    setDaysCompleted(completed);
    setDaysRemaining(remaining);
    setIsExpired(expired);
    setHas50DaysAlert(alertActive);
    if (onAlertChange) onAlertChange(alertActive || expired);
  };

  const fetchAward = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/scholars/${scholarId}/award`);
      if (res.ok) {
        const data = await res.json();
        const tDate = data.award?.thesisDate || "";
        const vDate = data.award?.defanceVivaDate || data.award?.vivaDate || "";
        const pStatus = data.award?.phdStatus || "";
        const sStatus = data.award?.status || scholarDetails?.status || "ACTIVE";

        setThesisDate(tDate);
        setDefanceVivaDate(vDate);
        setPhdStatus(pStatus);
        setStatus(sStatus);
        setLastSaved({ 
          thesisDate: tDate, 
          defanceVivaDate: vDate,
          phdStatus: pStatus,
          status: sStatus
        });

        setScholarEmail(data.award?.scholarEmail || scholarDetails?.email || "");
        setAssignedEmailSentAt(data.award?.thesisAssignedEmailSentAt || null);
        setEmailSentAt(data.award?.thesisAlertEmailSentAt || null);
        calculateDays(tDate, pStatus);
      }
    } catch {
      toast.error("Failed to load Award details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (scholarId) {
      fetchAward();
    }
  }, [scholarId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRdcOrAdmin) {
      toast.error("You do not have permission to update Award details.");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(`/api/scholars/${scholarId}/award`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thesisDate,
          defanceVivaDate,
          phdStatus,
          status
        })
      });

      if (res.ok) {
        const data = await res.json();
        toast.success("Award details saved successfully!");
        setLastSaved({ thesisDate, defanceVivaDate, phdStatus, status });
        calculateDays(thesisDate, phdStatus);
        if (data.award?.thesisAssignedEmailSentAt) {
          setAssignedEmailSentAt(data.award.thesisAssignedEmailSentAt);
        }
        if (data.award?.thesisAlertEmailSentAt) {
          setEmailSentAt(data.award.thesisAlertEmailSentAt);
        }
        if (onScholarUpdate) {
          onScholarUpdate();
        }
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to save Award details");
      }
    } catch {
      toast.error("An error occurred while saving");
    } finally {
      setSaving(false);
    }
  };

  const handleSendAlertEmail = async () => {
    if (!scholarId) return;
    try {
      setSendingEmail(true);
      const res = await fetch(`/api/scholars/${scholarId}/award/send-alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || "Alert email sent to scholar successfully!");
        if (data.sentAt) setEmailSentAt(data.sentAt);
      } else {
        toast.error(data.error || "Failed to send alert email");
      }
    } catch {
      toast.error("An error occurred while dispatching email");
    } finally {
      setSendingEmail(false);
    }
  };

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    } catch {
      return dateStr;
    }
  };

  const getPhdStatusLabel = (val: string) => {
    const item = PHD_PROGRESS_STATUSES.find(s => s.value === val);
    return item ? item.label : val;
  };

  if (loading) {
    return (
      <div className="p-8 space-y-4 animate-pulse">
        <div className="h-6 bg-slate-200 rounded w-1/4"></div>
        <div className="h-32 bg-slate-100 rounded-[5px] border border-border"></div>
      </div>
    );
  }

  const isThesisSubmitted = phdStatus === "THESIS_SUBMITTED" || phdStatus === "AWARDED";
  const isConfigured = Boolean(lastSaved?.thesisDate || lastSaved?.defanceVivaDate || lastSaved?.phdStatus);

  return (
    <div className="p-6 md:p-8 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[5px] bg-primary-light flex items-center justify-center text-primary shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              Ph.D. Award Details
              {isThesisSubmitted ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                  <Check className="w-3.5 h-3.5 text-blue-600" />
                  Thesis Submitted
                </span>
              ) : isExpired ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 border border-red-300">
                  <AlertCircle className="w-3.5 h-3.5 text-red-600 animate-pulse" />
                  Thesis Date Expired (60+ Days - Not Submitted)
                </span>
              ) : has50DaysAlert ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                  Alert: 50+ Days & Not Submitted
                </span>
              ) : isConfigured ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle className="w-3 h-3 text-emerald-600" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Clock className="w-3 h-3 text-slate-500" />
                  Dates Pending
                </span>
              )}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Specify the official Thesis Date, Defance Viva Date, Progress/Ph.D Status, and Scholar Status.
            </p>
          </div>
        </div>

        {/* Manual Send Email Action for Authorized Users */}
        {isRdcOrAdmin && thesisDate && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sendingEmail}
              onClick={handleSendAlertEmail}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-semibold shadow-2xs transition-colors ${
                has50DaysAlert || isExpired
                  ? "bg-red-600 hover:bg-red-700 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
              }`}
              title={scholarEmail ? `Send email notification to ${scholarEmail}` : "Scholar has no email"}
            >
              <Send className="w-3.5 h-3.5" />
              {sendingEmail ? "Sending Email..." : has50DaysAlert ? "Send Warning Email to Scholar" : "Send Email Alert"}
            </button>
          </div>
        )}
      </div>

      {/* 50-Days Alert / 60-Days Expire Banner (Only shown if NOT Thesis Submitted) */}
      {!isThesisSubmitted && isExpired ? (
        <div className="p-4 rounded-[5px] bg-red-50 border border-red-300 flex items-start gap-3.5 shadow-2xs">
          <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0 mt-0.5">
            <AlertCircle className="w-5 h-5 text-red-600 animate-pulse" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-red-900">
                Thesis Date Expired (60 Days Exceeded - Not Thesis Submitted)
              </h4>
              <span className="px-2 py-0.5 rounded bg-red-200 text-red-900 text-[10px] font-extrabold uppercase tracking-wider">
                {daysCompleted} Days Completed
              </span>
            </div>
            <p className="text-xs text-red-700 mt-1 leading-relaxed">
              <strong>60 days</strong> have passed since Thesis Date was assigned ({formatDateDisplay(thesisDate)}) and the thesis has <strong>not been marked as Thesis Submitted</strong>. Immediate action is required.
            </p>
            {emailSentAt && (
              <p className="text-[11px] text-red-600 mt-2 flex items-center gap-1.5 font-medium">
                <Mail className="w-3.5 h-3.5" />
                Notification email delivered to scholar ({scholarEmail}) on {formatDateDisplay(emailSentAt)}.
              </p>
            )}
          </div>
        </div>
      ) : !isThesisSubmitted && has50DaysAlert ? (
        <div className="p-4 rounded-[5px] bg-amber-50 border border-amber-300 flex items-start gap-3.5 shadow-2xs">
          <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center text-amber-700 shrink-0 mt-0.5">
            <AlertTriangle className="w-5 h-5 text-amber-700 animate-pulse" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-amber-950">
                Thesis Date Alert: 50 Days Completed & Not Thesis Submitted
              </h4>
              <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase tracking-wider">
                {daysRemaining} Days Left to Expire
              </span>
            </div>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              <strong>{daysCompleted} days</strong> have completed since the Thesis Date was assigned ({formatDateDisplay(thesisDate)}) and the thesis is currently <strong>Not Thesis Submitted</strong>. An urgent reminder email was automatically dispatched to the scholar.
            </p>
            {emailSentAt && (
              <p className="text-[11px] text-amber-700 mt-2 flex items-center gap-1.5 font-medium">
                <Mail className="w-3.5 h-3.5" />
                Alert email sent to scholar ({scholarEmail}) on {formatDateDisplay(emailSentAt)}.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {/* Date & Status Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Thesis Date Preview Card */}
        <div className={`p-4 rounded-[5px] border flex items-center gap-3.5 ${
          !isThesisSubmitted && isExpired
            ? "border-red-300 bg-red-50/50"
            : !isThesisSubmitted && has50DaysAlert
            ? "border-amber-300 bg-amber-50/50"
            : "border-border bg-background"
        }`}>
          <div className={`w-9 h-9 rounded-[5px] flex items-center justify-center shrink-0 ${
            !isThesisSubmitted && isExpired ? "bg-red-100 text-red-600" : !isThesisSubmitted && has50DaysAlert ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-primary"
          }`}>
            <Calendar className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
                Thesis Date
              </span>
              {thesisDate && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  isThesisSubmitted
                    ? "bg-blue-100 text-blue-800"
                    : isExpired 
                    ? "bg-red-200 text-red-800" 
                    : has50DaysAlert 
                    ? "bg-amber-200 text-amber-900" 
                    : "bg-slate-100 text-slate-600"
                }`}>
                  {isThesisSubmitted ? "Submitted" : `${daysCompleted} / 60d`}
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-foreground mt-0.5 truncate">
              {formatDateDisplay(lastSaved?.thesisDate || thesisDate) || (
                <span className="text-muted font-normal italic">Not recorded</span>
              )}
            </p>
            {thesisDate && !isThesisSubmitted && (
              <span className="text-[11px] text-muted block truncate mt-0.5">
                {isExpired ? "Expired (60-day limit)" : `${daysRemaining} days left`}
              </span>
            )}
          </div>
        </div>

        {/* Defance Viva Date Preview Card */}
        <div className="p-4 rounded-[5px] border border-border bg-background flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-[5px] bg-slate-100 flex items-center justify-center text-primary shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
              Defance Viva Date
            </span>
            <p className="text-sm font-bold text-foreground mt-0.5 truncate">
              {formatDateDisplay(lastSaved?.defanceVivaDate || defanceVivaDate) || (
                <span className="text-muted font-normal italic">Not recorded</span>
              )}
            </p>
            <span className="text-[11px] text-muted block truncate mt-0.5">
              Oral Defense Examination
            </span>
          </div>
        </div>

        {/* Progress / Ph.D Status Card */}
        <div className="p-4 rounded-[5px] border border-border bg-background flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-[5px] bg-slate-100 flex items-center justify-center text-primary shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
              Progree/Ph.D Status
            </span>
            <div className="mt-1">
              {(lastSaved?.phdStatus || phdStatus) ? (
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                  (lastSaved?.phdStatus || phdStatus) === "AWARDED" 
                    ? "bg-purple-50 text-purple-700 border border-purple-200"
                    : (lastSaved?.phdStatus || phdStatus) === "THESIS_SUBMITTED"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : (lastSaved?.phdStatus || phdStatus) === "NA"
                    ? "bg-slate-100 text-slate-700 border border-slate-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}>
                  {getPhdStatusLabel(lastSaved?.phdStatus || phdStatus)}
                </span>
              ) : (
                <span className="text-muted text-xs italic">Not assigned</span>
              )}
            </div>
          </div>
        </div>

        {/* Status Card */}
        <div className="p-4 rounded-[5px] border border-border bg-background flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-[5px] bg-slate-100 flex items-center justify-center text-primary shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider block">
              Status
            </span>
            <div className="mt-1">
              <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                (lastSaved?.status || status) === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-100 text-slate-700 border border-slate-200"
              }`}>
                {(lastSaved?.status || status) === "ACTIVE" ? "Active" : "InActive"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Form with the fields - Only visible to RDC Admins & Admins */}
      {isRdcOrAdmin && (
        <form onSubmit={handleSave} className="bg-background rounded-[5px] border border-border p-5 md:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option 1: Thesis Date */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="thesisDate" className="block text-sm font-semibold text-foreground">
                Thesis Date
              </label>
              {thesisDate && (
                <span className={`text-[11px] font-semibold ${
                  isThesisSubmitted
                    ? "text-blue-600 font-bold"
                    : isExpired 
                    ? "text-red-600 font-bold" 
                    : has50DaysAlert 
                    ? "text-amber-700 font-bold" 
                    : "text-muted"
                }`}>
                  {isThesisSubmitted ? "Thesis Submitted" : `${daysCompleted} / 60 days completed`}
                </span>
              )}
            </div>
            <div className="relative">
              <input
                id="thesisDate"
                name="thesisDate"
                type="date"
                disabled={!isRdcOrAdmin || saving}
                value={thesisDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setThesisDate(val);
                  calculateDays(val, phdStatus);
                }}
                className={`w-full px-4 py-2.5 rounded-[5px] border text-foreground text-sm focus:outline-none focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed ${
                  !isThesisSubmitted && isExpired
                    ? "border-red-300 bg-red-50/30 focus:ring-red-400/20"
                    : !isThesisSubmitted && has50DaysAlert
                    ? "border-amber-300 bg-amber-50/30 focus:ring-amber-400/20"
                    : "border-border bg-surface focus:ring-primary/20"
                }`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] mt-1">
              <p className="text-muted">
                The date on which the Ph.D. thesis date was assigned.
              </p>
              <span className="text-slate-400">
                Expires 60 days after this date
              </span>
            </div>

            {/* In-field Alert Notice */}
            {!isThesisSubmitted && has50DaysAlert && (
              <div className={`mt-2 p-2.5 rounded-[5px] text-xs flex items-center gap-2 ${
                isExpired ? "bg-red-50 text-red-800 border border-red-200" : "bg-amber-50 text-amber-800 border border-amber-200"
              }`}>
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  {isExpired 
                    ? "Expired: 60 days period exceeded and thesis is not submitted." 
                    : `Alert: 50 days completed & Not Thesis Submitted (${daysRemaining} days left). Automatic email sent.`}
                </span>
              </div>
            )}
          </div>

          {/* Option 2: Defance Viva Date */}
          <div className="space-y-1.5">
            <label htmlFor="defanceVivaDate" className="block text-sm font-semibold text-foreground">
              Defance Viva Date
            </label>
            <div className="relative">
              <input
                id="defanceVivaDate"
                name="defanceVivaDate"
                type="date"
                disabled={!isRdcOrAdmin || saving}
                value={defanceVivaDate}
                onChange={(e) => setDefanceVivaDate(e.target.value)}
                className="w-full px-4 py-2.5 rounded-[5px] border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            <p className="text-[11px] text-muted">
              The date of the scholar&apos;s oral defense (Viva-Voce) examination.
            </p>
          </div>

          {/* Option 3: Progree/Ph.D Status */}
          <div className="space-y-1.5">
            <label htmlFor="phdStatus" className="block text-sm font-semibold text-foreground">
              Progree/Ph.D Status
            </label>
            <select
              id="phdStatus"
              name="phdStatus"
              disabled={!isRdcOrAdmin || saving}
              value={phdStatus}
              onChange={(e) => {
                const val = e.target.value;
                setPhdStatus(val);
                calculateDays(thesisDate, val);
              }}
              className="w-full px-4 py-2.5 rounded-[5px] border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              <option value="">-- Select Progree/Ph.D Status --</option>
              {PHD_PROGRESS_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted">
              Current progress stage: N/A, Withdraw, Thesis Submitted, or Awarded.
            </p>
          </div>

          {/* Option 4: Status */}
          <div className="space-y-1.5">
            <label htmlFor="scholarStatus" className="block text-sm font-semibold text-foreground">
              Status
            </label>
            <select
              id="scholarStatus"
              name="scholarStatus"
              disabled={!isRdcOrAdmin || saving}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-4 py-2.5 rounded-[5px] border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {SCHOLAR_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted">
              Scholar account status: Active or InActive.
            </p>
          </div>
        </div>

        {/* Submit Actions */}
        {isRdcOrAdmin && (
          <div className="pt-4 border-t border-border flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs text-muted flex items-center gap-3 flex-wrap">
              {assignedEmailSentAt && (
                <span className="flex items-center gap-1 text-slate-600">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  Assigned notice sent: {formatDateDisplay(assignedEmailSentAt)}
                </span>
              )}
              {emailSentAt && (
                <span className="flex items-center gap-1 text-amber-700">
                  <Mail className="w-3.5 h-3.5 text-amber-600" />
                  50-day warning sent: {formatDateDisplay(emailSentAt)}
                </span>
              )}
              {!assignedEmailSentAt && !emailSentAt && (
                <span>Automatic email notifications are triggered on date assignment and 50 days completion.</span>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[5px] bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ml-auto"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Award Details"}
            </button>
          </div>
        )}
      </form>
      )}

      {isScholar && (
        <div className="bg-slate-50 border border-slate-200 rounded-[5px] p-4 text-xs text-slate-600 flex items-center gap-2.5">
          <Award className="w-4 h-4 text-primary shrink-0" />
          <span>Official Ph.D. Award details, Thesis submission dates, and defense viva schedules are recorded and maintained by the Research &amp; Development Cell (RDC).</span>
        </div>
      )}
    </div>
  );
}
