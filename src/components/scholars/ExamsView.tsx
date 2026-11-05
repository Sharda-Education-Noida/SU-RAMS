"use client";

import React, { useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { Calendar, Clock, BookOpen, Plus, Trash2 } from "lucide-react";

function formatExamDate(dateInput: any): string {
  if (!dateInput) return "-";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function to24Hour(timeStr: string): string {
  if (!timeStr) return "";
  const trimmed = timeStr.trim();
  const match24 = trimmed.match(/^([01]?[0-9]|2[0-3]):([0-5][0-9])/);
  if (match24 && !/am|pm/i.test(trimmed)) {
    return `${match24[1].padStart(2, "0")}:${match24[2]}`;
  }

  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|am|pm)$/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = match12[2];
    const modifier = match12[3].toUpperCase();

    if (modifier === "PM" && hours < 12) hours += 12;
    if (modifier === "AM" && hours === 12) hours = 0;

    return `${String(hours).padStart(2, "0")}:${minutes}`;
  }

  return trimmed;
}

function to12Hour(timeStr: string): string {
  if (!timeStr) return "";
  const trimmed = timeStr.trim();
  if (/am|pm/i.test(trimmed)) return trimmed;

  const match = trimmed.match(/^([01]?[0-9]|2[0-3]):([0-5][0-9])/);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = match[2];
    const modifier = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, "0")}:${minutes} ${modifier}`;
  }
  return trimmed;
}

interface SubFormItem {
  courseId: string;
  examType: string;
  examDate: string;
  startTime: string;
  endTime: string;
  existingExamId?: string;
  isCustom?: boolean;
  customCourseCode?: string;
  customCourseName?: string;
}

const SUB_KEYS = ["sub1", "sub2", "sub3", "sub4", "sub5"] as const;
type SubKey = typeof SUB_KEYS[number];

const defaultSubForms: Record<SubKey, SubFormItem> = {
  sub1: { courseId: "", examType: "REGULAR", examDate: "", startTime: "10:00 AM", endTime: "01:00 PM" },
  sub2: { courseId: "", examType: "REGULAR", examDate: "", startTime: "10:00 AM", endTime: "01:00 PM" },
  sub3: { courseId: "", examType: "REGULAR", examDate: "", startTime: "10:00 AM", endTime: "01:00 PM" },
  sub4: { courseId: "", examType: "REGULAR", examDate: "", startTime: "10:00 AM", endTime: "01:00 PM" },
  sub5: { courseId: "", examType: "REGULAR", examDate: "", startTime: "10:00 AM", endTime: "01:00 PM", isCustom: false, customCourseCode: "", customCourseName: "" },
};

export default function ExamsView({ 
  scholarId, 
  currentUser,
  onExamsChange 
}: { 
  scholarId: string; 
  currentUser: any; 
  onExamsChange?: () => void;
}) {
  const [exams, setExams] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [subForms, setSubForms] = useState<Record<SubKey, SubFormItem>>(defaultSubForms);
  const [activeSubKey, setActiveSubKey] = useState<SubKey>("sub1");

  const [resultModal, setResultModal] = useState<{isOpen: boolean, exam: any}>({isOpen: false, exam: null});
  const [resultForm, setResultForm] = useState({
    marksObtained: "",
    maximumMarks: "100",
    result: "",
    remarks: ""
  });
  const [submittingResult, setSubmittingResult] = useState(false);

  const openResultModal = (exam: any) => {
    const existingResult = exam.results?.[0];
    if (existingResult) {
      setResultForm({
        marksObtained: existingResult.marksObtained.toString(),
        maximumMarks: existingResult.maximumMarks.toString(),
        result: existingResult.result,
        remarks: existingResult.remarks || ""
      });
    } else {
      setResultForm({ marksObtained: "", maximumMarks: "100", result: "", remarks: "" });
    }
    setResultModal({ isOpen: true, exam });
  };

  const handleResultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultModal.exam) return;
    
    setSubmittingResult(true);
    try {
      const res = await fetch(`/api/scholars/${scholarId}/exams/${resultModal.exam.id}/result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resultForm)
      });
      
      const data = await res.json();
      if (res.ok) {
        toast.success("Result updated successfully");
        setResultModal({ isOpen: false, exam: null });
        fetchExams();
      } else {
        toast.error(data.error || "Failed to update result");
      }
    } catch (e) {
      toast.error("An error occurred");
    } finally {
      setSubmittingResult(false);
    }
  };

  const isCoordinator = ["COORDINATOR", "SUPER_ADMIN", "ADMIN", "RDC_ADMIN"].includes(currentUser?.rawRole);
  const isRdcMember = ["RDC_ADMIN", "SUPER_ADMIN", "ADMIN", "VC", "DEAN_RESEARCH"].includes(currentUser?.rawRole);

  const [verifyingResultId, setVerifyingResultId] = useState<string | null>(null);

  const handleVerifyResult = async (examId: string) => {
    setVerifyingResultId(examId);
    try {
      const res = await fetch(`/api/scholars/${scholarId}/exams/${examId}/result/verify`, {
        method: "POST"
      });
      if (res.ok) {
        toast.success("Result verified successfully");
        fetchExams();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to verify result");
      }
    } catch (e) {
      toast.error("An error occurred");
    } finally {
      setVerifyingResultId(null);
    }
  };

  const PRE_PHD_DEFINITIONS = [
    { code: 'PHD101', name: 'Research Methodology', sub: 'Sub 1' },
    { code: 'PHD601', name: 'Research and Publication Ethics', sub: 'Sub 2' },
    { code: 'PHD602', name: 'Pedagogy', sub: 'Sub 3' },
    { code: 'PHD211', name: 'Advanced Independent Study', sub: 'Sub 4' },
    { code: 'PHD620', name: 'Bioanalytical Technique', sub: 'Sub 5' },
  ];

  const syncSubForms = (coursesList: any[], examsList: any[]) => {
    const c101 = coursesList.find(c => c.courseCode === 'PHD101');
    const c601 = coursesList.find(c => c.courseCode === 'PHD601');
    const c602 = coursesList.find(c => c.courseCode === 'PHD602');
    const c211 = coursesList.find(c => c.courseCode === 'PHD211');
    const c620 = coursesList.find(c => c.courseCode === 'PHD620');

    const defaultCourses: Record<SubKey, any> = {
      sub1: c101,
      sub2: c601,
      sub3: c602,
      sub4: c211,
      sub5: c620
    };

    setSubForms(prev => {
      const next = { ...prev };
      SUB_KEYS.forEach(key => {
        const defaultCourse = defaultCourses[key];
        const courseId = prev[key].courseId || defaultCourse?.id || "";

        // Find existing scheduled exam for this course
        const existingExam = examsList.find(e => e.courseId === courseId);

        let examDateStr = prev[key].examDate;
        let examType = prev[key].examType || "REGULAR";
        let startTime = prev[key].startTime || "10:00 AM";
        let endTime = prev[key].endTime || "01:00 PM";
        let existingExamId: string | undefined = prev[key].existingExamId;

        if (existingExam) {
          existingExamId = existingExam.id;
          examType = existingExam.examType || "REGULAR";
          startTime = existingExam.startTime || "10:00 AM";
          endTime = existingExam.endTime || "01:00 PM";
          if (existingExam.examDate) {
            try {
              const d = new Date(existingExam.examDate);
              examDateStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
            } catch {}
          }
        }

        next[key] = {
          courseId,
          examType,
          examDate: examDateStr,
          startTime,
          endTime,
          existingExamId
        };
      });
      return next;
    });
  };

  const handleSubChange = (key: SubKey, field: keyof SubFormItem, val: any) => {
    setSubForms(prev => {
      const updated = {
        ...prev,
        [key]: {
          ...prev[key],
          [field]: val
        }
      };

      // If courseId changed, look up if an exam already exists for the newly selected course
      if (field === "courseId") {
        const existingExam = exams.find(e => e.courseId === val);
        if (existingExam) {
          updated[key].existingExamId = existingExam.id;
          updated[key].examType = existingExam.examType || "REGULAR";
          updated[key].startTime = existingExam.startTime || "10:00 AM";
          updated[key].endTime = existingExam.endTime || "01:00 PM";
          if (existingExam.examDate) {
            try {
              const d = new Date(existingExam.examDate);
              updated[key].examDate = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
            } catch {}
          }
        } else {
          updated[key].existingExamId = undefined;
        }
      }

      return updated;
    });
  };

  const fetchScholarCourses = async () => {
    try {
      const [scholarRes, coursesRes] = await Promise.all([
        fetch(`/api/scholars/${scholarId}`),
        fetch(`/api/courses`)
      ]);

      const courseMap = new Map<string, any>();

      // 1. Load courses from global courses directory
      if (coursesRes.ok) {
        const cData = await coursesRes.json();
        if (Array.isArray(cData.courses)) {
          cData.courses.forEach((c: any) => {
            if (c?.id) courseMap.set(c.id, c);
          });
        }
      }

      // 2. Load scholar-specific enrolled courses
      if (scholarRes.ok) {
        const data = await scholarRes.json();
        if (data.scholar?.courses) {
          data.scholar.courses.forEach((sc: any) => {
            if (sc.course?.id) courseMap.set(sc.course.id, sc.course);
          });
        }
      }

      const allCoursesList = Array.from(courseMap.values());
      allCoursesList.sort((a, b) => {
        const isPhdA = (a.courseCode || '').startsWith('PHD');
        const isPhdB = (b.courseCode || '').startsWith('PHD');
        if (isPhdA && !isPhdB) return -1;
        if (!isPhdA && isPhdB) return 1;
        return (a.courseCode || '').localeCompare(b.courseCode || '');
      });

      setCourses(allCoursesList);
      syncSubForms(allCoursesList, exams);
    } catch (e) {}
  };

  const fetchExams = async () => {
    try {
      const res = await fetch(`/api/scholars/${scholarId}/exams?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const sorted = (data.exams || []).sort((a: any, b: any) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeB - timeA;
        });
        setExams(sorted);
        syncSubForms(courses, sorted);
        onExamsChange?.();
      }
    } catch (e) {}
  };

  // Keep a stable ref so the event listener always calls the latest fetchExams
  const fetchExamsRef = useRef(fetchExams);
  useEffect(() => { fetchExamsRef.current = fetchExams; });

  useEffect(() => {
    if (scholarId) {
      Promise.all([fetchExams(), fetchScholarCourses()]).finally(() => setLoading(false));
    }
  }, [scholarId]);

  // Re-fetch when CSV bulk-upload completes (event fired from Header after upload)
  useEffect(() => {
    const handleBulkUpdate = () => { fetchExamsRef.current(); };
    window.addEventListener("exam-csv-updated", handleBulkUpdate);
    return () => window.removeEventListener("exam-csv-updated", handleBulkUpdate);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const toSchedule: { subKey: SubKey; item: SubFormItem }[] = [];
    for (const key of SUB_KEYS) {
      const item = subForms[key];
      const hasCourse = item.courseId || (key === 'sub5' && item.isCustom && item.customCourseCode && item.customCourseName);
      if (hasCourse && item.examDate) {
        toSchedule.push({ subKey: key, item });
      }
    }

    if (toSchedule.length === 0) {
      const activeItem = subForms[activeSubKey];
      if (activeSubKey === 'sub5' && activeItem.isCustom) {
        if (!activeItem.customCourseCode || !activeItem.customCourseName) {
          toast.error("Please enter both Subject Code and Name for Sub 5");
          return;
        }
      } else if (!activeItem.courseId) {
        toast.error("Please select a subject code");
        return;
      }
      if (!activeItem.examDate) {
        toast.error(`Please select Exam Date for ${activeSubKey.toUpperCase().replace('SUB', 'Sub ')}`);
        return;
      }
      toast.error("Please fill Exam Date for at least one subject to schedule");
      return;
    }

    setSubmitting(true);
    try {
      let savedCount = 0;
      for (const { subKey, item } of toSchedule) {
        const payload: any = {
          courseId: item.courseId || "",
          examDate: item.examDate,
          startTime: to12Hour(item.startTime || "10:00 AM"),
          endTime: to12Hour(item.endTime || "01:00 PM"),
          examType: item.examType || "REGULAR"
        };

        if (subKey === 'sub5' && item.isCustom) {
          payload.customCourseCode = item.customCourseCode?.trim();
          payload.customCourseName = item.customCourseName?.trim();
        }

        const existingExam = exams.find(e => e.id === item.existingExamId || (item.courseId && e.courseId === item.courseId));

        let res;
        if (existingExam) {
          res = await fetch(`/api/scholars/${scholarId}/exams/${existingExam.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`/api/scholars/${scholarId}/exams`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) savedCount++;
      }

      if (savedCount > 0) {
        toast.success(`Exam schedule saved successfully (${savedCount} subject${savedCount > 1 ? 's' : ''})`);
        await Promise.all([fetchExams(), fetchScholarCourses()]);
      } else {
        toast.error("Failed to save exam schedule");
      }
    } catch (e) {
      toast.error("An error occurred while saving exam schedule");
    } finally {
      setSubmitting(false);
    }
  };

  const [deleteModal, setDeleteModal] = useState<{isOpen: boolean, examId: string | null}>({isOpen: false, examId: null});

  const handleEditClick = (exam: any) => {
    const matchingKey = SUB_KEYS.find(k => subForms[k].existingExamId === exam.id || subForms[k].courseId === exam.courseId);
    if (matchingKey) {
      setActiveSubKey(matchingKey);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(`Loaded ${exam.course?.courseCode || 'exam'} into scheduling form above.`, { icon: "✏️" });
  };

  const confirmDelete = (examId: string) => {
    setDeleteModal({ isOpen: true, examId });
  };

  const handleDeleteExam = async () => {
    if (!deleteModal.examId) return;
    try {
      const res = await fetch(`/api/scholars/${scholarId}/exams/${deleteModal.examId}`, {
        method: "DELETE"
      });
      if (res.ok) {
        toast.success("Exam deleted successfully");
        fetchExams();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete exam");
      }
    } catch (e) {
      toast.error("An error occurred while deleting");
    } finally {
      setDeleteModal({ isOpen: false, examId: null });
    }
  };

  if (loading) return <div className="p-8 text-center text-muted">Loading exams...</div>;

  const prePhdCourses = courses.filter(c => 
    PRE_PHD_DEFINITIONS.some(p => p.code === c.courseCode) || (c.courseCode && c.courseCode.startsWith('PHD'))
  );
  const displayCourseOptions = prePhdCourses.length > 0 ? prePhdCourses : courses;

  return (
    <div className="p-6 md:p-8 flex-1 space-y-8">
      <div className="flex items-center justify-between mb-4 border-b border-border pb-2">
        <h4 className="text-xs font-bold text-muted uppercase tracking-wider">Pre Ph.D Course Work</h4>
      </div>

      {isCoordinator && displayCourseOptions.length > 0 && (
        <form onSubmit={handleSubmit} className="p-6 rounded-[5px] border border-border bg-surface shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h4 className="text-sm font-bold text-primary flex items-center gap-2 uppercase tracking-wider">
                <Plus className="w-4 h-4" /> Schedule Pre Ph.D Course Work Exams
              </h4>
              <p className="text-xs text-muted mt-0.5">
                Each subject has its own separate Exam Type, Exam Date, Start Time, and End Time.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Quick Slot Selector Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted mr-1">Quick Select:</span>
              {SUB_KEYS.map((subKey, idx) => {
                const subNum = idx + 1;
                const subItem = subForms[subKey];
                const isSelected = activeSubKey === subKey;
                const isScheduled = Boolean(subItem.existingExamId);
                const course = displayCourseOptions.find(c => c.id === subItem.courseId);
                const codeDisplay = (subKey === 'sub5' && subItem.isCustom && subItem.customCourseCode)
                  ? subItem.customCourseCode
                  : course?.courseCode;

                return (
                  <button
                    key={subKey}
                    type="button"
                    onClick={() => setActiveSubKey(subKey)}
                    className={`px-3 py-1.5 rounded-[5px] text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-background hover:bg-surface-hover text-foreground border-border'
                    }`}
                  >
                    <span>Sub {subNum}</span>
                    {codeDisplay && (
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${isSelected ? 'bg-white/20 text-white' : 'bg-surface text-muted'}`}>
                        {codeDisplay}
                      </span>
                    )}
                    {isScheduled && (
                      <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-emerald-500'}`} title="Scheduled" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* The Single Card */}
            {(() => {
              const item = subForms[activeSubKey];
              const selectedCourse = displayCourseOptions.find(c => c.id === item.courseId);
              const activeSubNum = SUB_KEYS.indexOf(activeSubKey) + 1;

              const isCustomSub5 = activeSubKey === 'sub5' && item.isCustom;
              const courseDisplay = isCustomSub5 && (item.customCourseCode || item.customCourseName)
                ? `${item.customCourseCode || 'Custom'} - ${item.customCourseName || 'Subject'}`
                : selectedCourse
                ? `${selectedCourse.courseCode} - ${selectedCourse.courseName}`
                : `Pre Ph.D Subject ${activeSubNum}`;

              return (
                <div className="p-5 rounded-[5px] border border-border bg-slate-50/60 shadow-none space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-[5px] text-xs font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                        Sub {activeSubNum}
                      </span>
                      <span className="text-xs font-semibold text-foreground">
                        {courseDisplay}
                      </span>
                    </div>

                    {item.existingExamId ? (
                      <span className="text-[10px] font-bold text-success bg-success-light/30 px-2.5 py-0.5 rounded-[5px] uppercase tracking-wider flex items-center gap-1 border border-success/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-success"></span> Scheduled
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-muted bg-background px-2 py-0.5 rounded border border-border">
                        Not Scheduled Yet
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
                    {/* Dropdown for Sub 1, 2, 3, 4, 5 */}
                    <div className="sm:col-span-1 lg:col-span-2">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Select Slot <span className="text-primary">*</span>
                      </label>
                      <select
                        value={activeSubKey}
                        onChange={e => setActiveSubKey(e.target.value as SubKey)}
                        className="w-full px-3 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-semibold text-primary"
                      >
                        {SUB_KEYS.map((k, i) => (
                          <option key={k} value={k}>
                            Sub {i + 1}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Subject Code Dropdown or Custom Text Input for Sub 5 */}
                    <div className="sm:col-span-1 lg:col-span-4">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-foreground">
                          Subject (Code & Name) <span className="text-primary">*</span>
                        </label>
                        {activeSubKey === 'sub5' && (
                          <button
                            type="button"
                            onClick={() => handleSubChange('sub5', 'isCustom', !item.isCustom)}
                            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            {item.isCustom ? "← Select from list" : "+ Enter custom text"}
                          </button>
                        )}
                      </div>

                      {activeSubKey === 'sub5' && item.isCustom ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <input
                              type="text"
                              value={item.customCourseCode || ''}
                              onChange={e => handleSubChange('sub5', 'customCourseCode', e.target.value.toUpperCase())}
                              placeholder="Code (e.g. PHD620)"
                              className="w-full px-2.5 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                            />
                          </div>
                          <div>
                            <input
                              type="text"
                              value={item.customCourseName || ''}
                              onChange={e => handleSubChange('sub5', 'customCourseName', e.target.value)}
                              placeholder="Name (e.g. Bioanalytical)"
                              className="w-full px-2.5 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                            />
                          </div>
                        </div>
                      ) : (
                        <select
                          value={item.courseId}
                          onChange={e => {
                            if (e.target.value === '__CUSTOM__') {
                              handleSubChange(activeSubKey, 'isCustom', true);
                            } else {
                              handleSubChange(activeSubKey, "courseId", e.target.value);
                            }
                          }}
                          className="w-full px-3 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                        >
                          <option value="">Select Subject</option>
                          {displayCourseOptions.map(c => (
                            <option key={c.id} value={c.id}>
                              {c.courseCode} - {c.courseName}
                            </option>
                          ))}
                          {activeSubKey === 'sub5' && (
                            <option value="__CUSTOM__">✍️ + Enter Custom Subject (Code & Name)...</option>
                          )}
                        </select>
                      )}
                    </div>

                    {/* Exam Type */}
                    <div className="lg:col-span-2">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Exam Type <span className="text-primary">*</span>
                      </label>
                      <select
                        value={item.examType}
                        onChange={e => handleSubChange(activeSubKey, "examType", e.target.value)}
                        className="w-full px-3 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                      >
                        <option value="REGULAR">Regular</option>
                        <option value="RE_EXAM">Re-Exam</option>
                      </select>
                    </div>

                    {/* Exam Date */}
                    <div className="lg:col-span-2">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Exam Date <span className="text-primary">*</span>
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
                        <input
                          type="date"
                          value={item.examDate}
                          onChange={e => handleSubChange(activeSubKey, "examDate", e.target.value)}
                          className="w-full pl-8 pr-3 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                        />
                      </div>
                    </div>

                    {/* Start Time */}
                    <div className="lg:col-span-1">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        Start Time
                      </label>
                      <div className="relative">
                        <Clock className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted pointer-events-none" />
                        <input
                          type="time"
                          value={to24Hour(item.startTime)}
                          onChange={e => handleSubChange(activeSubKey, "startTime", e.target.value)}
                          className="w-full pl-6 pr-1 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                        />
                      </div>
                    </div>

                    {/* End Time */}
                    <div className="lg:col-span-1">
                      <label className="block text-xs font-medium text-foreground mb-1">
                        End Time
                      </label>
                      <div className="relative">
                        <Clock className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted pointer-events-none" />
                        <input
                          type="time"
                          value={to24Hour(item.endTime)}
                          onChange={e => handleSubChange(activeSubKey, "endTime", e.target.value)}
                          className="w-full pl-6 pr-1 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-xs font-medium"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="flex justify-end pt-4 border-t border-border">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-primary hover:bg-primary-hover rounded-[5px] shadow-sm hover:shadow transition-all disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Schedule Exam'}
            </button>
          </div>
        </form>
      )}

      {isCoordinator && displayCourseOptions.length === 0 && (
        <div className="p-4 rounded-[5px] border border-warning/20 bg-warning-light/30 text-sm font-semibold text-foreground">
          No courses available. Please configure Pre Ph.D courses in the courses directory.
        </div>
      )}

      <div>
        <h4 className="text-xs font-bold text-muted uppercase tracking-wider border-b border-border pb-2 mb-4">Scheduled Exams</h4>
        {exams.length === 0 ? (
          <div className="text-sm text-slate-500 italic p-4 border border-dashed rounded-xl border-slate-200 text-center">No exams scheduled yet.</div>
        ) : (
          <div className="grid grid-cols-1 gap-5">
            {exams.map(exam => {
              const result = exam.results?.[0];
              return (
              <div key={exam.id} className="p-5 rounded-[5px] border border-border bg-surface shadow-sm hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="p-2.5 bg-primary-light text-primary rounded-[5px]">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      {(() => {
                        const code = exam.course?.courseCode;
                        const subMap: Record<string, string> = {
                          PHD101: "Sub 1",
                          PHD601: "Sub 2",
                          PHD602: "Sub 3",
                          PHD211: "Sub 4",
                          PHD620: "Sub 5"
                        };
                        const label = code ? subMap[code] : null;
                        return label ? (
                          <span className="px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                            {label}
                          </span>
                        ) : null;
                      })()}
                      <h5 className="text-sm font-bold text-foreground">{exam.course?.courseCode} - {exam.course?.courseName}</h5>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted font-medium">
                      <span className="flex items-center gap-1.5"><Calendar className="w-3 h-3" /> {formatExamDate(exam.examDate)}</span>
                      <span className="flex items-center gap-1.5"><Clock className="w-3 h-3" /> {exam.startTime} - {exam.endTime}</span>
                      <span className="font-bold text-primary bg-primary-light px-2 py-0.5 rounded-[5px] uppercase tracking-wider">{exam.examType}</span>
                    </div>
                    {result && (
                      <div className="mt-4 pt-3 border-t border-border flex flex-wrap items-center gap-4 text-xs font-medium">
                        <div className="text-muted">Marks: <span className="text-foreground font-bold">{result.marksObtained} / {result.maximumMarks}</span></div>
                        <div className={`px-2.5 py-0.5 rounded-[5px] font-bold uppercase tracking-wider ${result.result === 'PASS' ? 'bg-success-light/30 text-success' : result.result === 'FAIL' ? 'bg-danger-light/30 text-danger' : 'bg-warning-light/30 text-warning'}`}>
                          {result.result.replace(/_/g, ' ')}
                        </div>
                        {result.verificationStatus === 'VERIFIED_RDC' ? (
                          <div className="flex items-center gap-1.5 text-success font-bold bg-success-light/30 px-2.5 py-0.5 rounded-[5px] uppercase tracking-wider">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            VERIFIED BY RDC
                          </div>
                        ) : (
                          <div className="text-warning bg-warning-light/30 px-2.5 py-0.5 rounded-[5px] font-bold uppercase tracking-wider">
                            Pending RDC Verification
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right flex flex-col items-end justify-between min-w-[120px]">
                  <div className="flex gap-2">
                    {isCoordinator && result?.verificationStatus !== 'VERIFIED_RDC' && (
                      <>
                        <button onClick={() => handleEditClick(exam)} className="p-1.5 text-muted hover:text-primary transition-colors rounded hover:bg-surface-hover" title="Edit Exam">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2-2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button onClick={() => confirmDelete(exam.id)} className="p-1.5 text-muted hover:text-danger transition-colors rounded hover:bg-surface-hover" title="Delete Exam">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-3 mt-3">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider ${
                      exam.status === 'SCHEDULED' ? 'bg-warning-light text-warning' : 'bg-primary-light text-primary'
                    }`}>
                      {exam.status}
                    </span>
                    {isCoordinator && result?.verificationStatus !== 'VERIFIED_RDC' && (
                      <button 
                        onClick={() => openResultModal(exam)}
                        className="text-xs px-4 py-2 border border-border hover:bg-surface-hover text-foreground font-semibold rounded-[5px] transition-colors whitespace-nowrap shadow-sm"
                      >
                        {result ? 'Edit Result' : 'Add Result'}
                      </button>
                    )}
                    {isRdcMember && result && result.verificationStatus !== 'VERIFIED_RDC' && (
                      <button 
                        onClick={() => handleVerifyResult(exam.id)}
                        disabled={verifyingResultId === exam.id}
                        className="text-xs px-4 py-2 bg-success hover:bg-success-hover text-white font-semibold rounded-[5px] shadow-sm transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {verifyingResultId === exam.id ? 'Verifying...' : 'Verify Result'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )})}
          </div>
        )}
      </div>

      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface w-full max-w-sm rounded-[5px] shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 border border-border">
            <div className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-danger-light/30 text-danger flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">Delete Scheduled Exam?</h3>
              <p className="text-sm text-muted mb-6">Are you sure you want to delete this exam? This action cannot be undone and will also remove any associated results.</p>
              <div className="flex gap-3">
                <button onClick={() => setDeleteModal({isOpen: false, examId: null})} className="flex-1 py-2.5 bg-surface-hover border border-border text-foreground font-semibold rounded-[5px] hover:bg-slate-100">Cancel</button>
                <button onClick={handleDeleteExam} className="flex-1 py-2.5 bg-danger text-white font-semibold rounded-[5px] hover:bg-danger/90">Delete</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {resultModal.isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface w-full max-w-md rounded-[5px] shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 border border-border">
            <div className="p-6 md:p-8">
              <h3 className="text-lg font-bold text-foreground mb-6">
                {resultModal.exam?.results?.[0] ? 'Edit Exam Result' : 'Enter Exam Result'}
              </h3>
              <form onSubmit={handleResultSubmit} className="space-y-5">
                <div className="grid grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">Marks Obtained *</label>
                    <input required type="number" step="0.01" value={resultForm.marksObtained} onChange={e => setResultForm({...resultForm, marksObtained: e.target.value})} className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:ring-2 focus:ring-primary/20 focus:outline-none text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">Maximum Marks *</label>
                    <input required type="number" step="0.01" value={resultForm.maximumMarks} onChange={e => setResultForm({...resultForm, maximumMarks: e.target.value})} className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:ring-2 focus:ring-primary/20 focus:outline-none text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Result *</label>
                  <select required value={resultForm.result} onChange={e => setResultForm({...resultForm, result: e.target.value})} className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:ring-2 focus:ring-primary/20 focus:outline-none text-sm">
                    <option value="">Select Result</option>
                    <option value="PASS">Pass</option>
                    <option value="FAIL">Fail</option>
                    <option value="RE_EXAM_REQUIRED">Re-Exam Required</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Remarks</label>
                  <textarea value={resultForm.remarks} onChange={e => setResultForm({...resultForm, remarks: e.target.value})} rows={2} className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:ring-2 focus:ring-primary/20 focus:outline-none text-sm"></textarea>
                </div>
                
                <div className="flex gap-3 pt-4 border-t border-border">
                  <button type="button" onClick={() => setResultModal({isOpen: false, exam: null})} className="flex-1 py-2.5 bg-surface-hover border border-border text-foreground font-semibold rounded-[5px] hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={submittingResult} className="flex-1 py-2.5 bg-primary text-white font-semibold rounded-[5px] hover:bg-primary-hover disabled:opacity-50">{submittingResult ? 'Saving...' : 'Save Result'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
