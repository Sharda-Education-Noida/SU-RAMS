"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { 
  Plus, 
  Trash2, 
  Upload, 
  FileText, 
  CheckCircle, 
  Edit, 
  Users, 
  X, 
  ArrowRight, 
  Calendar, 
  Clock, 
  MessageSquare, 
  ClipboardList, 
  Check, 
  Eye, 
  Download, 
  MonitorPlay,
  UserPlus,
  Copy,
  Search,
  BookOpen,
  ChevronDown,
  ChevronUp 
} from "lucide-react";

interface ArticleDoc {
  id?: string;
  name: string;
  url: string;
}

interface ConferenceDoc {
  id?: string;
  name: string;
  url: string;
}

interface Nominee {
  nomineeType?: string;
  name: string;
  email: string;
  mobile?: string;
  designation?: string;
  affiliation?: string;
  isApproved?: boolean;
  priority?: string;
}

interface Expert {
  name: string;
  email: string;
  mobile?: string;
  designation?: string;
  affiliation?: string;
  specialization?: string;
  isApproved?: boolean;
  priority?: string;
}

type UploadTarget = 
  | { kind: "field"; field: "synopsisUrl" | "momUrl" | "documentsUrl" | "thesisUrl" }
  | { kind: "article"; index: number }
  | { kind: "conference"; index: number }
  | { kind: "direct"; presentationId: string; docType: "article" | "conference" | "thesis" | "synopsis" | "documents" | "mom"; index?: number };

const ResearchTitleCard = ({ title }: { title: string }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = title.length > 120;

  return (
    <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-blue-50/70 border border-blue-200/70 rounded-xl p-4 sm:p-5 relative overflow-hidden flex items-start sm:items-center justify-between gap-4 shadow-xs">
      <div className="flex items-start gap-4 flex-1 min-w-0">
        <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-blue-500/20">
          <BookOpen className="w-6 h-6 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider mb-1">
            Research Title
          </div>
          <h4 className={`text-base sm:text-lg font-bold text-slate-900 leading-snug break-words ${!isExpanded && isLong ? "line-clamp-2" : ""}`}>
            {title}
          </h4>
          {isLong && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="mt-2.5 inline-flex items-center gap-1 px-3 py-1 bg-white hover:bg-slate-50 text-blue-600 border border-blue-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              {isExpanded ? (
                <>Read Less <ChevronUp className="w-3.5 h-3.5" /></>
              ) : (
                <>Read More <ChevronDown className="w-3.5 h-3.5" /></>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default function PresentationView({ 
  scholarId, 
  currentUser, 
  type = "DRC", 
  subtitle,
  onPresentationChange
}: { 
  scholarId: string; 
  currentUser: any; 
  type?: string; 
  subtitle?: string; 
  onPresentationChange?: () => void;
}) {
  const [presentations, setPresentations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [approveModalId, setApproveModalId] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [listDeleteConfirm, setListDeleteConfirm] = useState<{ 
    type: 'vcNominee' | 'deanNominee' | 'expert' | 'article' | 'conference' | 'document'; 
    index: number; 
    title?: string;
    presentationId?: string;
    docType?: 'article' | 'conference' | 'thesis' | 'synopsis' | 'documents' | 'mom';
  } | null>(null);

  const defaultForm = {
    synopsisUrl: "",
    momUrl: "",
    documentsUrl: "",
    thesisUrl: "",
    presentationDate: "",
    presentationTime: "",
    researchTitle: "",
    result: "",
    remarks: "",
    nomineesStatus: "PENDING"
  };
  
  const [formData, setFormData] = useState(defaultForm);
  const [experts, setExperts] = useState<Expert[]>([]);
  const [vcNominees, setVcNominees] = useState<Nominee[]>([]);
  const [deanNominees, setDeanNominees] = useState<Nominee[]>([]);
  const [researchArticles, setResearchArticles] = useState<ArticleDoc[]>([]);
  const [conferencePresentations, setConferencePresentations] = useState<ConferenceDoc[]>([]);

  const isDrc = type === 'DRC' || type === 'DRC_THESIS';
  const isSrc = type === 'SRC' || type === 'SRC_THESIS';
  const isThesis = type === 'SRC_THESIS';

  const isCoordinator = ["COORDINATOR", "ADMIN", "SUPER_ADMIN"].includes(currentUser?.rawRole);
  const isVC = ["VC", "ADMIN", "SUPER_ADMIN"].includes(currentUser?.rawRole);
  const isDeanResearch = ["DEAN_RESEARCH", "ADMIN", "SUPER_ADMIN"].includes(currentUser?.rawRole);
  const isRdcMember = ["RDC_ADMIN", "SUPER_ADMIN", "ADMIN", "VC", "DEAN_RESEARCH"].includes(currentUser?.rawRole);
  const isScholar = currentUser?.rawRole === "STUDENT" || currentUser?.rawRole === "SCHOLAR";

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<UploadTarget | null>(null);

  // Assign Experts to Another Scholar State
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignCategory, setAssignCategory] = useState<'expert' | 'vcNominee' | 'deanNominee'>('expert');
  const [assigningPresentation, setAssigningPresentation] = useState<any>(null);
  const [assigningExperts, setAssigningExperts] = useState<any[]>([]);
  const [allScholars, setAllScholars] = useState<any[]>([]);
  const [loadingScholars, setLoadingScholars] = useState(false);
  const [scholarSearch, setScholarSearch] = useState("");
  const [selectedTargetScholarIds, setSelectedTargetScholarIds] = useState<string[]>([]);
  const [copyApproval, setCopyApproval] = useState(true);
  const [assigningLoading, setAssigningLoading] = useState(false);

  // Import Experts / Nominees from Another Scholar State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importModalType, setImportModalType] = useState<'expert' | 'vcNominee' | 'deanNominee'>('expert');
  const [importCatalog, setImportCatalog] = useState<any[]>([]);
  const [loadingImportCatalog, setLoadingImportCatalog] = useState(false);

  // Already Presented External Experts Dropdown State
  const [presentedExpertsList, setPresentedExpertsList] = useState<any[]>([]);
  const [presentedDropdownOpen, setPresentedDropdownOpen] = useState(false);
  const [searchPresentedQuery, setSearchPresentedQuery] = useState("");
  const [loadingPresented, setLoadingPresented] = useState(false);
  const presentedDropdownRef = useRef<HTMLDivElement>(null);

  // Single Card Presented Expert Dropdown State
  const [cardDropdownOpenIdx, setCardDropdownOpenIdx] = useState<number | null>(null);
  const [cardSearchQuery, setCardSearchQuery] = useState("");
  const activeCardDropdownRef = useRef<HTMLDivElement>(null);

  // Already Presented VC Nominees Dropdown State
  const [presentedVcNomineesList, setPresentedVcNomineesList] = useState<any[]>([]);
  const [vcNomineeDropdownOpen, setVcNomineeDropdownOpen] = useState(false);
  const [searchVcNomineeQuery, setSearchVcNomineeQuery] = useState("");
  const vcNomineeDropdownRef = useRef<HTMLDivElement>(null);

  // Single Card VC Nominee Dropdown State
  const [cardVcDropdownOpenIdx, setCardVcDropdownOpenIdx] = useState<number | null>(null);
  const [cardVcSearchQuery, setCardVcSearchQuery] = useState("");
  const activeCardVcDropdownRef = useRef<HTMLDivElement>(null);

  // Already Presented Dean Research Nominees Dropdown State
  const [presentedDeanNomineesList, setPresentedDeanNomineesList] = useState<any[]>([]);
  const [deanNomineeDropdownOpen, setDeanNomineeDropdownOpen] = useState(false);
  const [searchDeanNomineeQuery, setSearchDeanNomineeQuery] = useState("");
  const deanNomineeDropdownRef = useRef<HTMLDivElement>(null);

  // Single Card Dean Nominee Dropdown State
  const [cardDeanDropdownOpenIdx, setCardDeanDropdownOpenIdx] = useState<number | null>(null);
  const [cardDeanSearchQuery, setCardDeanSearchQuery] = useState("");
  const activeCardDeanDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (presentedDropdownRef.current && !presentedDropdownRef.current.contains(e.target as Node)) {
        setPresentedDropdownOpen(false);
      }
      if (activeCardDropdownRef.current && !activeCardDropdownRef.current.contains(e.target as Node)) {
        setCardDropdownOpenIdx(null);
      }
      if (vcNomineeDropdownRef.current && !vcNomineeDropdownRef.current.contains(e.target as Node)) {
        setVcNomineeDropdownOpen(false);
      }
      if (activeCardVcDropdownRef.current && !activeCardVcDropdownRef.current.contains(e.target as Node)) {
        setCardVcDropdownOpenIdx(null);
      }
      if (deanNomineeDropdownRef.current && !deanNomineeDropdownRef.current.contains(e.target as Node)) {
        setDeanNomineeDropdownOpen(false);
      }
      if (activeCardDeanDropdownRef.current && !activeCardDeanDropdownRef.current.contains(e.target as Node)) {
        setCardDeanDropdownOpenIdx(null);
      }
    };
    if (
      presentedDropdownOpen || 
      cardDropdownOpenIdx !== null ||
      vcNomineeDropdownOpen ||
      cardVcDropdownOpenIdx !== null ||
      deanNomineeDropdownOpen ||
      cardDeanDropdownOpenIdx !== null
    ) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [
    presentedDropdownOpen, 
    cardDropdownOpenIdx,
    vcNomineeDropdownOpen,
    cardVcDropdownOpenIdx,
    deanNomineeDropdownOpen,
    cardDeanDropdownOpenIdx
  ]);

  const fetchPresentedExperts = useCallback(async () => {
    try {
      const res = await fetch(`/api/presentations/assign-experts?type=${type}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.presentedExperts)) {
          setPresentedExpertsList(data.presentedExperts);
        }
        if (Array.isArray(data.presentedVcNominees)) {
          setPresentedVcNomineesList(data.presentedVcNominees);
        }
        if (Array.isArray(data.presentedDeanNominees)) {
          setPresentedDeanNomineesList(data.presentedDeanNominees);
        }
        if (Array.isArray(data.catalog)) {
          setImportCatalog(data.catalog);
        }
      }
    } catch {
      // ignore
    }
  }, [type]);

  const handleAutofillExpert = (index: number, expertData: any) => {
    setExperts(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        name: expertData.name || "",
        email: expertData.email || "",
        mobile: expertData.mobile || "",
        designation: expertData.designation || "",
        specialization: expertData.specialization || "",
        affiliation: expertData.affiliation || ""
      };
      return updated;
    });
    toast.success(`Loaded details for ${expertData.name}`);
  };

  const handleAddPresentedExpertToList = (expertData: any) => {
    if (experts.length >= 5) {
      toast.error("Maximum 5 external experts allowed");
      return;
    }
    const alreadyExists = experts.some(e => 
      (e.email && expertData.email && e.email.trim().toLowerCase() === expertData.email.trim().toLowerCase()) ||
      (e.name && expertData.name && e.name.trim().toLowerCase() === expertData.name.trim().toLowerCase())
    );
    if (alreadyExists) {
      toast.error(`${expertData.name} is already in the list`);
      return;
    }

    const newExp: Expert = {
      name: expertData.name || "",
      email: expertData.email || "",
      mobile: expertData.mobile || "",
      designation: expertData.designation || "",
      specialization: expertData.specialization || "",
      affiliation: expertData.affiliation || "",
      isApproved: false,
      priority: ""
    };

    setExperts(prev => [...prev, newExp]);
    toast.success(`Added ${expertData.name} to External Experts`);
  };

  const handleAutofillVcNominee = (index: number, nomineeData: any) => {
    setVcNominees(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        name: nomineeData.name || "",
        email: nomineeData.email || "",
        mobile: nomineeData.mobile || "",
        designation: nomineeData.designation || "",
        affiliation: nomineeData.affiliation || ""
      };
      return updated;
    });
    toast.success(`Loaded details for ${nomineeData.name}`);
  };

  const handleAddPresentedVcNomineeToList = (nomineeData: any) => {
    if (vcNominees.length >= 2) {
      toast.error("Maximum 2 VC nominees allowed");
      return;
    }
    const alreadyExists = vcNominees.some(n => 
      (n.email && nomineeData.email && n.email.trim().toLowerCase() === nomineeData.email.trim().toLowerCase()) ||
      (n.name && nomineeData.name && n.name.trim().toLowerCase() === nomineeData.name.trim().toLowerCase())
    );
    if (alreadyExists) {
      toast.error(`${nomineeData.name} is already added`);
      return;
    }
    const newNom: Nominee = {
      nomineeType: "VC Nominee",
      name: nomineeData.name || "",
      email: nomineeData.email || "",
      mobile: nomineeData.mobile || "",
      designation: nomineeData.designation || "",
      affiliation: nomineeData.affiliation || "",
      isApproved: false,
      priority: ""
    };
    setVcNominees(prev => [...prev, newNom]);
    toast.success(`Added ${nomineeData.name} to VC Nominees`);
  };

  const handleAutofillDeanNominee = (index: number, nomineeData: any) => {
    setDeanNominees(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        name: nomineeData.name || "",
        email: nomineeData.email || "",
        mobile: nomineeData.mobile || "",
        designation: nomineeData.designation || "",
        affiliation: nomineeData.affiliation || ""
      };
      return updated;
    });
    toast.success(`Loaded details for ${nomineeData.name}`);
  };

  const handleAddPresentedDeanNomineeToList = (nomineeData: any) => {
    if (deanNominees.length >= 2) {
      toast.error("Maximum 2 Dean Research nominees allowed");
      return;
    }
    const alreadyExists = deanNominees.some(n => 
      (n.email && nomineeData.email && n.email.trim().toLowerCase() === nomineeData.email.trim().toLowerCase()) ||
      (n.name && nomineeData.name && n.name.trim().toLowerCase() === nomineeData.name.trim().toLowerCase())
    );
    if (alreadyExists) {
      toast.error(`${nomineeData.name} is already added`);
      return;
    }
    const newNom: Nominee = {
      nomineeType: "Dean Research Nominee",
      name: nomineeData.name || "",
      email: nomineeData.email || "",
      mobile: nomineeData.mobile || "",
      designation: nomineeData.designation || "",
      affiliation: nomineeData.affiliation || "",
      isApproved: false,
      priority: ""
    };
    setDeanNominees(prev => [...prev, newNom]);
    toast.success(`Added ${nomineeData.name} to Dean Research Nominees`);
  };

  const handleOpenAssignModal = async (
    presentation: any, 
    sortedExp: any[], 
    category: 'expert' | 'vcNominee' | 'deanNominee' = 'expert'
  ) => {
    setAssignCategory(category);
    setAssigningPresentation(presentation);
    setAssigningExperts(sortedExp);
    setSelectedTargetScholarIds([]);
    setScholarSearch("");
    setAssignModalOpen(true);

    if (allScholars.length === 0) {
      setLoadingScholars(true);
      try {
        const res = await fetch("/api/scholars");
        if (res.ok) {
          const data = await res.json();
          setAllScholars((data.scholars || []).filter((s: any) => s.id !== scholarId));
        }
      } catch {
        toast.error("Failed to load scholars");
      } finally {
        setLoadingScholars(false);
      }
    }
  };

  const handleExecuteAssignExperts = async () => {
    if (selectedTargetScholarIds.length === 0) {
      toast.error("Please select at least one scholar");
      return;
    }
    const activeType = assigningPresentation?.type || type || "DRC";
    setAssigningLoading(true);
    try {
      const res = await fetch("/api/presentations/assign-experts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetScholarIds: selectedTargetScholarIds,
          externalExperts: assigningExperts,
          items: assigningExperts,
          category: assignCategory,
          type: activeType,
          copyApprovalStatus: copyApproval
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign");
      const label = assignCategory === 'vcNominee'
        ? 'VC nominees'
        : assignCategory === 'deanNominee'
        ? 'Dean Research nominees'
        : 'external experts';
      toast.success(data.message || `Successfully assigned ${label} to ${selectedTargetScholarIds.length} scholar(s)!`);
      setAssignModalOpen(false);
      fetchPresentations();
      onPresentationChange?.();
    } catch (err: any) {
      toast.error(err.message || "Error assigning");
    } finally {
      setAssigningLoading(false);
    }
  };

  const handleOpenImportModal = async (targetType: 'expert' | 'vcNominee' | 'deanNominee' = 'expert') => {
    setImportModalType(targetType);
    setImportModalOpen(true);
    setLoadingImportCatalog(true);
    try {
      const res = await fetch(`/api/presentations/assign-experts?type=${type}`);
      if (res.ok) {
        const data = await res.json();
        setImportCatalog(data.catalog || []);
      }
    } catch {
      toast.error("Failed to load available lists");
    } finally {
      setLoadingImportCatalog(false);
    }
  };

  const handleApplyImportExperts = (importedList: any[]) => {
    const formatted: Expert[] = importedList.map(e => ({
      name: e.name || "",
      email: e.email || "",
      mobile: e.mobile || "",
      designation: e.designation || "",
      specialization: e.specialization || "",
      affiliation: e.affiliation || "",
      isApproved: Boolean(e.isApproved),
      priority: e.priority || ""
    }));
    setExperts(formatted);
    setImportModalOpen(false);
    toast.success(`Imported ${formatted.length} external experts`);
  };

  const handleApplyImportVcNominees = (importedList: any[]) => {
    const formatted: Nominee[] = importedList.slice(0, 2).map(n => ({
      nomineeType: "VC Nominee",
      name: n.name || "",
      email: n.email || "",
      mobile: n.mobile || "",
      designation: n.designation || "",
      affiliation: n.affiliation || "",
      isApproved: Boolean(n.isApproved),
      priority: n.priority || ""
    }));
    setVcNominees(formatted);
    setImportModalOpen(false);
    toast.success(`Imported ${formatted.length} VC Nominees`);
  };

  const handleApplyImportDeanNominees = (importedList: any[]) => {
    const formatted: Nominee[] = importedList.slice(0, 2).map(n => ({
      nomineeType: "Dean Research Nominee",
      name: n.name || "",
      email: n.email || "",
      mobile: n.mobile || "",
      designation: n.designation || "",
      affiliation: n.affiliation || "",
      isApproved: Boolean(n.isApproved),
      priority: n.priority || ""
    }));
    setDeanNominees(formatted);
    setImportModalOpen(false);
    toast.success(`Imported ${formatted.length} Dean Research Nominees`);
  };

  const filteredScholars = allScholars.filter((s: any) => {
    if (!scholarSearch.trim()) return true;
    const q = scholarSearch.toLowerCase();
    const fullName = `${s.firstName || ""} ${s.lastName || ""}`.toLowerCase();
    const code = (s.scholarId || "").toLowerCase();
    const enroll = (s.enrollmentNumber || "").toLowerCase();
    const dept = (s.department?.departmentName || "").toLowerCase();
    const school = (s.school?.schoolName || "").toLowerCase();
    return fullName.includes(q) || code.includes(q) || enroll.includes(q) || dept.includes(q) || school.includes(q);
  });

  const [hoverTooltip, setHoverTooltip] = useState<{ text: string; x: number; y: number; isBelow?: boolean } | null>(null);

  const showTooltip = (e: React.MouseEvent, text?: string | null) => {
    if (!text || text === '-' || text.trim() === '') return;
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

  const fetchPresentations = async () => {
    try {
      const res = await fetch(`/api/scholars/${scholarId}/presentations?type=${type}`);
      if (res.ok) {
        const data = await res.json();
        setPresentations(data.presentations || []);
      }
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => {
    if (scholarId) {
      fetchPresentations();
      fetchPresentedExperts();
    }
  }, [scholarId, type, fetchPresentedExperts]);

  const handleEditClick = (p: any) => {
    setEditingId(p.id);
    setFormData({
      synopsisUrl: p.synopsisUrl || "",
      momUrl: p.momUrl || "",
      documentsUrl: p.documentsUrl || "",
      thesisUrl: p.thesisUrl || (type === 'SRC_THESIS' ? p.momUrl || "" : ""),
      presentationDate: p.presentationDate || "",
      presentationTime: p.presentationTime || "",
      researchTitle: p.researchTitle || "",
      result: p.result || "",
      remarks: p.remarks || "",
      nomineesStatus: p.nomineesStatus || "PENDING"
    });

    try {
      const parsedNoms: any[] = JSON.parse(p.researchNominees || "[]");
      if (Array.isArray(parsedNoms)) {
        setVcNominees(parsedNoms.filter(n => n.nomineeType === "VC Nominee"));
        setDeanNominees(parsedNoms.filter(n => n.nomineeType !== "VC Nominee"));
      } else {
        setVcNominees([]);
        setDeanNominees([]);
      }
    } catch {
      setVcNominees([]);
      setDeanNominees([]);
    }

    if (type === 'SRC') {
      try {
        const parsedExp = JSON.parse(p.externalExperts || "[]");
        setExperts(Array.isArray(parsedExp) ? parsedExp : []);
      } catch {
        setExperts([]);
      }
    } else {
      setExperts([]);
    }

    try {
      const arts = JSON.parse(p.researchArticles || "[]");
      setResearchArticles(Array.isArray(arts) ? arts : []);
    } catch {
      setResearchArticles([]);
    }

    try {
      const confs = JSON.parse(p.conferencePresentations || "[]");
      setConferencePresentations(Array.isArray(confs) ? confs : []);
    } catch {
      setConferencePresentations([]);
    }

    setFormOpen(true);
  };

  const handleCreateNew = () => {
    setEditingId(null);
    setFormData(defaultForm);
    setExperts([]);
    setVcNominees([]);
    setDeanNominees([]);
    setResearchArticles([]);
    setConferencePresentations([]);
    setFormOpen(true);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormData(defaultForm);
    setExperts([]);
    setVcNominees([]);
    setDeanNominees([]);
    setResearchArticles([]);
    setConferencePresentations([]);
    setFormOpen(false);
  };

  // Expert Handlers (DRC and SRC only)
  const handleAddExpert = () => {
    if (experts.length >= 5) {
      toast.error("Maximum 5 external experts allowed");
      return;
    }
    setExperts(prev => [...prev, { 
      name: "", 
      email: "", 
      designation: "", 
      specialization: "", 
      affiliation: "", 
      mobile: "", 
      isApproved: false, 
      priority: "" 
    }]);
  };

  const handleUpdateExpert = (index: number, field: keyof Expert, value: string) => {
    setExperts(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleRemoveExpert = (index: number) => {
    setExperts(prev => prev.filter((_, i) => i !== index));
  };

  const handleToggleSelectExpert = (index: number) => {
    setExperts(prev => {
      const next = [...prev];
      const target = next[index];
      if (target.isApproved && target.priority) {
        const removed = Number(target.priority);
        next[index] = { ...target, isApproved: false, priority: "" };
        next.forEach((exp, i) => {
          if (exp.isApproved && exp.priority && Number(exp.priority) > removed) {
            next[i] = { ...exp, priority: String(Number(exp.priority) - 1) };
          }
        });
        toast(`Expert #${index + 1} deselected`);
      } else {
        const currentHighest = next.reduce((max, exp) => {
          const p = Number(exp.priority);
          return p > max ? p : max;
        }, 0);
        const nextNum = currentHighest + 1;
        next[index] = { ...target, isApproved: true, priority: String(nextNum) };
        toast.success(`Expert #${index + 1} selected as VC Priority ${nextNum}`);
      }
      return next;
    });
  };

  const handleExpertPriority = (index: number, priority: string) => {
    setExperts(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        priority,
        isApproved: priority ? true : next[index].isApproved
      };
      return next;
    });
  };

  const handleApproveAllExperts = () => {
    setExperts(prev => prev.map((e, idx) => ({
      ...e,
      isApproved: true,
      priority: String(idx + 1)
    })));
    toast.success(`All experts approved by VC (#1 to #${experts.length})`);
  };

  // VC Nominee Handlers
  const handleAddVcNominee = () => {
    if (vcNominees.length >= 2) {
      toast.error("Maximum 2 VC nominees allowed");
      return;
    }
    setVcNominees(prev => [...prev, {
      nomineeType: "VC Nominee",
      name: "",
      email: "",
      mobile: "",
      designation: "",
      affiliation: "",
      isApproved: false,
      priority: ""
    }]);
  };

  const handleUpdateVcNominee = (index: number, field: keyof Nominee, value: string) => {
    setVcNominees(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleToggleSelectVcNominee = (index: number) => {
    setVcNominees(prev => {
      const next = [...prev];
      const target = next[index];
      if (target.isApproved && target.priority) {
        const removed = Number(target.priority);
        next[index] = { ...target, isApproved: false, priority: "" };
        next.forEach((n, i) => {
          if (n.isApproved && n.priority && Number(n.priority) > removed) {
            next[i] = { ...n, priority: String(Number(n.priority) - 1) };
          }
        });
        toast("VC Nominee deselected");
      } else {
        const highest = next.reduce((m, n) => {
          const p = Number(n.priority);
          return p > m ? p : m;
        }, 0);
        next[index] = { ...target, isApproved: true, priority: String(highest + 1) };
        toast.success(`VC Nominee selected as Priority ${highest + 1}`);
      }
      return next;
    });
  };

  const handleVcNomineePriority = (index: number, priority: string) => {
    setVcNominees(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        priority,
        isApproved: priority ? true : next[index].isApproved
      };
      return next;
    });
  };

  const handleApproveAllVcNominees = () => {
    setVcNominees(prev => prev.map((n, i) => ({
      ...n,
      isApproved: true,
      priority: String(i + 1)
    })));
    toast.success("Approved all VC nominees (#1 to #" + vcNominees.length + ")");
  };

  // Dean Research Nominee Handlers
  const handleAddDeanNominee = () => {
    if (deanNominees.length >= 2) {
      toast.error("Maximum 2 Dean Research nominees allowed");
      return;
    }
    setDeanNominees(prev => [...prev, {
      nomineeType: "Dean Research Nominee",
      name: "",
      email: "",
      mobile: "",
      designation: "",
      affiliation: "",
      isApproved: false,
      priority: ""
    }]);
  };

  const handleUpdateDeanNominee = (index: number, field: keyof Nominee, value: string) => {
    setDeanNominees(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleToggleSelectDeanNominee = (index: number) => {
    if (!isDeanResearch) {
      toast.error("Only Dean Research, Admin, and Super Admin can select/approve Dean Research nominees");
      return;
    }
    setDeanNominees(prev => {
      const next = [...prev];
      const target = next[index];
      if (target.isApproved && target.priority) {
        const removed = Number(target.priority);
        next[index] = { ...target, isApproved: false, priority: "" };
        next.forEach((n, i) => {
          if (n.isApproved && n.priority && Number(n.priority) > removed) {
            next[i] = { ...n, priority: String(Number(n.priority) - 1) };
          }
        });
        toast("Dean Research Nominee deselected");
      } else {
        const highest = next.reduce((m, n) => {
          const p = Number(n.priority);
          return p > m ? p : m;
        }, 0);
        next[index] = { ...target, isApproved: true, priority: String(highest + 1) };
        toast.success(`Dean Research Nominee selected as Priority ${highest + 1}`);
      }
      return next;
    });
  };

  const handleDeanNomineePriority = (index: number, priority: string) => {
    if (!isDeanResearch) {
      toast.error("Only Dean Research, Admin, and Super Admin can change Dean Research nominee priority");
      return;
    }
    setDeanNominees(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        priority,
        isApproved: priority ? true : next[index].isApproved
      };
      return next;
    });
  };

  const handleApproveAllDeanNominees = () => {
    if (!isDeanResearch) {
      toast.error("Only Dean Research, Admin, and Super Admin can approve Dean Research nominees");
      return;
    }
    setDeanNominees(prev => prev.map((n, i) => ({
      ...n,
      isApproved: true,
      priority: String(i + 1)
    })));
    toast.success("Approved all Dean Research nominees (#1 to #" + deanNominees.length + ")");
  };

  const triggerDirectUpload = (
    presentationId: string, 
    docType: "article" | "conference" | "thesis" | "synopsis" | "documents" | "mom", 
    index: number = 0
  ) => {
    triggerUpload({ kind: "direct", presentationId, docType, index });
  };

  const confirmDirectDeleteDocument = (
    presentationId: string, 
    docType: 'article' | 'conference' | 'thesis' | 'synopsis' | 'documents' | 'mom', 
    index: number = 0, 
    title: string = "Document"
  ) => {
    setListDeleteConfirm({
      type: docType === 'article' ? 'article' : docType === 'conference' ? 'conference' : 'document',
      index,
      title,
      presentationId,
      docType
    });
  };

  const executeListDelete = async () => {
    if (!listDeleteConfirm) return;

    // Direct deletion from Presentation Card in View Mode
    if (listDeleteConfirm.presentationId && listDeleteConfirm.docType) {
      const presId = listDeleteConfirm.presentationId;
      const docType = listDeleteConfirm.docType;
      const targetPres = presentations.find(p => p.id === presId);

      if (!targetPres) {
        setListDeleteConfirm(null);
        return;
      }

      let payload: any = {};

      if (docType === 'article') {
        let arts: any[] = [];
        try { arts = JSON.parse(targetPres.researchArticles || "[]"); } catch { arts = []; }
        arts.splice(listDeleteConfirm.index, 1);
        payload.researchArticles = JSON.stringify(arts);
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, researchArticles: payload.researchArticles } : p));
        toast.success("Research Article deleted");
      } else if (docType === 'conference') {
        let confs: any[] = [];
        try { confs = JSON.parse(targetPres.conferencePresentations || "[]"); } catch { confs = []; }
        confs.splice(listDeleteConfirm.index, 1);
        payload.conferencePresentations = JSON.stringify(confs);
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, conferencePresentations: payload.conferencePresentations } : p));
        toast.success("Conference Presentation deleted");
      } else if (docType === 'thesis') {
        payload.thesisUrl = "";
        payload.momUrl = "";
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, thesisUrl: "", momUrl: "" } : p));
        toast.success("Thesis Document deleted");
      } else if (docType === 'synopsis') {
        payload.synopsisUrl = "";
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, synopsisUrl: "" } : p));
        toast.success("Synopsis Document deleted");
      } else if (docType === 'mom') {
        payload.momUrl = "";
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, momUrl: "" } : p));
        toast.success("MOM Document deleted");
      } else if (docType === 'documents') {
        payload.documentsUrl = "";
        setPresentations(prev => prev.map(p => p.id === presId ? { ...p, documentsUrl: "" } : p));
        toast.success("Supporting Document deleted");
      }

      try {
        await fetch(`/api/scholars/${scholarId}/presentations/${presId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      } catch {}

      setListDeleteConfirm(null);
      return;
    }

    // Modal deletion when creating/editing presentation
    if (listDeleteConfirm.type === 'vcNominee') {
      setVcNominees(prev => prev.filter((_, i) => i !== listDeleteConfirm.index));
      toast("VC Nominee removed");
    } else if (listDeleteConfirm.type === 'deanNominee') {
      setDeanNominees(prev => prev.filter((_, i) => i !== listDeleteConfirm.index));
      toast("Dean Research Nominee removed");
    } else if (listDeleteConfirm.type === 'expert') {
      handleRemoveExpert(listDeleteConfirm.index);
    } else if (listDeleteConfirm.type === 'article') {
      handleRemoveArticle(listDeleteConfirm.index);
    } else if (listDeleteConfirm.type === 'conference') {
      handleRemoveConference(listDeleteConfirm.index);
    }
    setListDeleteConfirm(null);
  };

  const triggerUpload = (target: UploadTarget) => {
    setUploadTarget(target);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTarget) return;

    const bodyData = new FormData();
    bodyData.append("file", file);
    const loadToast = toast.loading(`Uploading ${file.name}...`);
    try {
      const res = await fetch("/api/upload", { method: "POST", body: bodyData });
      const data = await res.json();
      if (res.ok) {
        toast.success("Uploaded successfully", { id: loadToast });
        if (uploadTarget.kind === "field") {
          setFormData(prev => ({ ...prev, [uploadTarget.field]: data.filePath }));
        } else if (uploadTarget.kind === "article") {
          setResearchArticles(prev => {
            const next = [...prev];
            next[uploadTarget.index] = { name: file.name, url: data.filePath };
            return next;
          });
        } else if (uploadTarget.kind === "conference") {
          setConferencePresentations(prev => {
            const next = [...prev];
            next[uploadTarget.index] = { name: file.name, url: data.filePath };
            return next;
          });
        } else if (uploadTarget.kind === "direct") {
          const presId = uploadTarget.presentationId;
          const docType = uploadTarget.docType;
          const idx = uploadTarget.index ?? 0;
          const targetPres = presentations.find(p => p.id === presId);
          let payload: any = {};

          if (docType === "article") {
            let arts: any[] = [];
            try { arts = JSON.parse(targetPres?.researchArticles || "[]"); } catch { arts = []; }
            arts[idx] = { name: file.name, url: data.filePath };
            payload.researchArticles = JSON.stringify(arts);
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, researchArticles: payload.researchArticles } : p));
            toast.success("Research Article updated successfully");
          } else if (docType === "conference") {
            let confs: any[] = [];
            try { confs = JSON.parse(targetPres?.conferencePresentations || "[]"); } catch { confs = []; }
            confs[idx] = { name: file.name, url: data.filePath };
            payload.conferencePresentations = JSON.stringify(confs);
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, conferencePresentations: payload.conferencePresentations } : p));
            toast.success("Conference Presentation updated successfully");
          } else if (docType === "thesis") {
            payload.thesisUrl = data.filePath;
            payload.momUrl = data.filePath;
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, thesisUrl: data.filePath, momUrl: data.filePath } : p));
            toast.success("Thesis Document updated successfully");
          } else if (docType === "synopsis") {
            payload.synopsisUrl = data.filePath;
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, synopsisUrl: data.filePath } : p));
            toast.success("Synopsis Document updated successfully");
          } else if (docType === "mom") {
            payload.momUrl = data.filePath;
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, momUrl: data.filePath } : p));
            toast.success("MOM Document updated successfully");
          } else if (docType === "documents") {
            payload.documentsUrl = data.filePath;
            setPresentations(prev => prev.map(p => p.id === presId ? { ...p, documentsUrl: data.filePath } : p));
            toast.success("Supporting Document updated successfully");
          }

          try {
            await fetch(`/api/scholars/${scholarId}/presentations/${presId}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });
          } catch {}
        }
      } else {
        toast.error(data.error || "Upload failed", { id: loadToast });
      }
    } catch {
      toast.error("Upload failed", { id: loadToast });
    } finally {
      setUploadTarget(null);
    }
  };

  const handleRemoveArticle = (index: number) => {
    setResearchArticles(prev => {
      const next = [...prev];
      next.splice(index, 1);
      return next;
    });
    toast("Article removed");
  };

  const handleRemoveConference = (index: number) => {
    setConferencePresentations(prev => {
      const next = [...prev];
      next.splice(index, 1);
      return next;
    });
    toast("Conference presentation removed");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const validArticles = researchArticles.filter((a): a is ArticleDoc => Boolean(a && a.url));
    const validConfs = conferencePresentations.filter((c): c is ConferenceDoc => Boolean(c && c.url));

    if (isThesis) {
      const thesis = formData.thesisUrl || formData.momUrl;
      if (!thesis) {
        toast.error("Thesis Document is required for Thesis Submission");
        setSubmitting(false);
        return;
      }
      if (validArticles.length < 3) {
        toast.error(`At least 3 Research Articles are required (currently ${validArticles.length}/3 uploaded, max 5).`);
        setSubmitting(false);
        return;
      }
      if (validConfs.length < 2) {
        toast.error(`At least 2 Conference Presentations are required (currently ${validConfs.length}/2 uploaded, max 4).`);
        setSubmitting(false);
        return;
      }
    }

    const combinedNominees = isSrc ? [
      ...vcNominees.map(n => ({
        nomineeType: "VC Nominee",
        name: (n.name || "").trim(),
        email: (n.email || "").trim(),
        mobile: (n.mobile || "").trim(),
        designation: (n.designation || "").trim(),
        affiliation: (n.affiliation || "").trim(),
        isApproved: Boolean(n.isApproved),
        priority: n.priority ? String(n.priority) : ""
      })),
      ...deanNominees.map(n => ({
        nomineeType: "Dean Research Nominee",
        name: (n.name || "").trim(),
        email: (n.email || "").trim(),
        mobile: (n.mobile || "").trim(),
        designation: (n.designation || "").trim(),
        affiliation: (n.affiliation || "").trim(),
        isApproved: Boolean(n.isApproved),
        priority: n.priority ? String(n.priority) : ""
      }))
    ].filter(n => n.name || n.email) : [];

    const cleanExperts = type === 'SRC' ? experts
      .filter(exp => (exp.name && exp.name.trim()) || (exp.email && exp.email.trim()))
      .slice(0, 5)
      .map(exp => ({
        name: (exp.name || "").trim(),
        email: (exp.email || "").trim(),
        mobile: (exp.mobile || "").trim(),
        designation: (exp.designation || "").trim(),
        specialization: (exp.specialization || "").trim(),
        affiliation: (exp.affiliation || "").trim(),
        isApproved: Boolean(exp.isApproved),
        priority: exp.priority ? String(exp.priority) : ""
      })) : [];

    const finalNomStatus = (type === 'SRC' && cleanExperts.length > 0) ? 'APPROVED_BY_VC' : (isSrc ? formData.nomineesStatus : 'APPROVED_BY_VC');

    const payload = {
      ...formData,
      type,
      thesisUrl: formData.thesisUrl || (type === 'SRC_THESIS' ? formData.momUrl : undefined),
      momUrl: formData.momUrl || (type === 'SRC_THESIS' ? formData.thesisUrl : undefined),
      nomineesStatus: finalNomStatus,
      researchNominees: JSON.stringify(combinedNominees),
      externalExperts: JSON.stringify(cleanExperts),
      vcExperts: JSON.stringify(cleanExperts),
      researchArticles: JSON.stringify(validArticles),
      conferencePresentations: JSON.stringify(validConfs)
    };
    
    try {
      const url = editingId 
        ? `/api/scholars/${scholarId}/presentations/${editingId}`
        : `/api/scholars/${scholarId}/presentations`;
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        toast.success(editingId ? "Presentation updated" : "Presentation saved");
        handleCancelEdit();
        fetchPresentations();
        fetchPresentedExperts();
        onPresentationChange?.();
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error("Save presentation failed:", res.status, errData);
        toast.error(errData.error || `Failed to save presentation (${res.status})`);
      }
    } catch (err: any) { 
      console.error("Save presentation network error:", err);
      toast.error(err?.message || "An error occurred"); 
    } finally { 
      setSubmitting(false); 
    }
  };

  const confirmDelete = (id: string) => { setDeleteModalId(id); };

  const executeDelete = async () => {
    if (!deleteModalId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/scholars/${scholarId}/presentations/${deleteModalId}`, { method: "DELETE" });
      if (res.ok) { 
        toast.success("Presentation deleted"); 
        fetchPresentations(); 
        onPresentationChange?.();
      }
    } catch {} finally { 
      setDeleting(false); 
      setDeleteModalId(null); 
    }
  };

  const confirmApprove = (id: string) => { setApproveModalId(id); };

  const executeApprove = async () => {
    if (!approveModalId) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/scholars/${scholarId}/presentations/${approveModalId}/verify`, {
        method: "POST", 
        headers: { "Content-Type": "application/json" }
      });
      if (res.ok) { 
        toast.success("Approved successfully"); 
        fetchPresentations(); 
        onPresentationChange?.();
      } else { 
        toast.error("Failed to approve"); 
      }
    } catch {} finally { 
      setApproving(false); 
      setApproveModalId(null); 
    }
  };

  // Direct VC Checkbox Actions in View Mode (Auto sets priority & approved)
  const handleDirectToggleExpert = async (presentation: any, targetExpert: any) => {
    let parsed: any[] = [];
    try { parsed = JSON.parse(presentation.externalExperts || "[]"); } catch { parsed = []; }
    
    const expIdx = parsed.findIndex(e => 
      (e.email && targetExpert.email && e.email.trim().toLowerCase() === targetExpert.email.trim().toLowerCase()) ||
      (e.name && targetExpert.name && e.name.trim().toLowerCase() === targetExpert.name.trim().toLowerCase())
    );
    if (expIdx === -1) return;

    const target = parsed[expIdx];
    if (target.isApproved && target.priority) {
      const removedPriority = Number(target.priority);
      parsed[expIdx] = { ...target, isApproved: false, priority: "" };
      parsed.forEach((e, i) => {
        if (e.isApproved && e.priority && Number(e.priority) > removedPriority) {
          parsed[i] = { ...e, priority: String(Number(e.priority) - 1) };
        }
      });
      toast(`Expert priority cleared`);
    } else {
      const currentHighest = parsed.reduce((max, e) => {
        const p = Number(e.priority);
        return p > max ? p : max;
      }, 0);
      const nextNum = currentHighest + 1;
      parsed[expIdx] = { ...target, isApproved: true, priority: String(nextNum) };
      toast.success(`Expert approved as VC Priority ${nextNum}`);
    }

    const anyApproved = parsed.some(e => e.isApproved);
    const updatedStatus = anyApproved ? 'APPROVED_BY_VC' : presentation.nomineesStatus;

    setPresentations(prev => prev.map(p => p.id === presentation.id ? { 
      ...p, 
      externalExperts: JSON.stringify(parsed), 
      vcExperts: JSON.stringify(parsed), 
      nomineesStatus: updatedStatus 
    } : p));

    try {
      await fetch(`/api/scholars/${scholarId}/presentations/${presentation.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalExperts: JSON.stringify(parsed),
          vcExperts: JSON.stringify(parsed),
          nomineesStatus: updatedStatus
        })
      });
    } catch {}
  };

  const handleDirectToggleNominee = async (presentation: any, targetNominee: any) => {
    let parsed: any[] = [];
    try { parsed = JSON.parse(presentation.researchNominees || "[]"); } catch { parsed = []; }
    
    const nomIdx = parsed.findIndex(n => 
      (n.email && targetNominee.email && n.email.trim().toLowerCase() === targetNominee.email.trim().toLowerCase()) ||
      (n.name && targetNominee.name && n.name.trim().toLowerCase() === targetNominee.name.trim().toLowerCase())
    );
    if (nomIdx === -1) return;

    const target = parsed[nomIdx];
    const isTargetVc = (target.nomineeType === 'VC Nominee');

    // Role Permission Check:
    // VC Nominee can only be checked/unchecked by VC, Admin, Super Admin
    // Dean Research Nominee can only be checked/unchecked by Dean Research, Admin, Super Admin
    const canToggle = isTargetVc ? isVC : isDeanResearch;
    if (!canToggle) {
      toast.error(
        isTargetVc
          ? "Only VC, Admin, and Super Admin can approve/unapprove VC Nominees"
          : "Only Dean Research, Admin, and Super Admin can approve/unapprove Dean Research Nominees"
      );
      return;
    }

    if (target.isApproved && target.priority) {
      const removedPriority = Number(target.priority);
      parsed[nomIdx] = { ...target, isApproved: false, priority: "" };
      parsed.forEach((n, i) => {
        const isCurrentVc = (n.nomineeType === 'VC Nominee');
        if (isCurrentVc === isTargetVc && n.isApproved && n.priority && Number(n.priority) > removedPriority) {
          parsed[i] = { ...n, priority: String(Number(n.priority) - 1) };
        }
      });
      toast(`${target.nomineeType || 'Nominee'} priority cleared`);
    } else {
      const sameTypeNominees = parsed.filter(n => (n.nomineeType === 'VC Nominee') === isTargetVc);
      const currentHighest = sameTypeNominees.reduce((max, n) => {
        const p = Number(n.priority);
        return p > max ? p : max;
      }, 0);
      const nextNum = currentHighest + 1;
      parsed[nomIdx] = { ...target, isApproved: true, priority: String(nextNum) };
      toast.success(`${target.nomineeType || 'Nominee'} approved as Priority #${nextNum}`);
    }

    const anyApproved = parsed.some(n => n.isApproved);
    const updatedStatus = anyApproved ? 'APPROVED_BY_VC' : presentation.nomineesStatus;

    setPresentations(prev => prev.map(p => p.id === presentation.id ? { 
      ...p, 
      researchNominees: JSON.stringify(parsed), 
      nomineesStatus: updatedStatus 
    } : p));

    try {
      await fetch(`/api/scholars/${scholarId}/presentations/${presentation.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          researchNominees: JSON.stringify(parsed),
          nomineesStatus: updatedStatus
        })
      });
    } catch {}
  };

  const renderNomineesTable = (nomineesList: any[], emptyText: string, presentation: any) => {
    if (nomineesList.length === 0) {
      return (
        <div className="text-xs text-muted italic p-3 border border-dashed border-border rounded-[5px] bg-background text-center">
          {emptyText}
        </div>
      );
    }

    return (
      <div className="border border-border rounded-[5px] overflow-hidden bg-background shadow-xs w-full">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-xs text-left border-collapse min-w-[680px]">
            <thead className="bg-surface text-muted uppercase font-bold text-[10px] border-b border-border">
              <tr>
                {!isScholar && <th className="py-2 px-3 text-center w-12">Select</th>}
                <th className="py-2 px-3 text-center w-16">Priority</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3">Email</th>
                <th className="py-2 px-3">Mobile</th>
                <th className="py-2 px-3">Designation</th>
                <th className="py-2 px-3">Affiliation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {nomineesList.map((n: any, idx: number) => {
                const isApproved = Boolean(n.isApproved);
                return (
                  <tr key={idx} className="hover:bg-surface-hover/50 transition-colors">
                    {/* Checkbox: VC Nominee approved/checked by VC, Admin, Super Admin; Dean Research Nominee approved/checked by Dean Research, Admin, Super Admin */}
                    {!isScholar && (
                      <td className="py-2 px-3 text-center">
                        {(() => {
                          const isTargetVc = (n.nomineeType === 'VC Nominee');
                          const canCheck = isTargetVc ? isVC : isDeanResearch;
                          const isChecked = Boolean(n.isApproved && n.priority);

                          if (canCheck) {
                            return (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleDirectToggleNominee(presentation, n)}
                                className="w-4 h-4 rounded border-border text-primary cursor-pointer accent-primary inline-block align-middle"
                                title={isTargetVc ? "Click to approve/unapprove by VC" : "Click to approve/unapprove by Dean Research"}
                              />
                            );
                          }

                          return (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled
                              className="w-4 h-4 rounded border-border text-primary opacity-60 cursor-not-allowed inline-block align-middle"
                              title={
                                isTargetVc
                                  ? "Only VC, Admin, and Super Admin can check/uncheck VC Nominees"
                                  : "Only Dean Research, Admin, and Super Admin can check/uncheck Dean Research Nominees"
                              }
                            />
                          );
                        })()}
                      </td>
                    )}

                    {/* Priority */}
                    <td className="py-2 px-3 text-center whitespace-nowrap">
                      {n.priority ? (
                        <span className="w-5 h-5 mx-auto rounded-full bg-primary text-white font-extrabold flex items-center justify-center text-[10px] shadow-xs">
                          {n.priority}
                        </span>
                      ) : (
                        <span className="text-muted font-bold">-</span>
                      )}
                    </td>

                    {/* Name */}
                    <td className="py-2 px-3 font-bold text-foreground max-w-[140px]">
                      <div 
                        onMouseEnter={(e) => showTooltip(e, n.name)}
                        onMouseLeave={hideTooltip}
                        className="truncate"
                      >
                        {n.name || '-'}
                      </div>
                    </td>

                    {/* Email */}
                    <td className="py-2 px-3 text-muted max-w-[160px]">
                      <div 
                        onMouseEnter={(e) => showTooltip(e, n.email)}
                        onMouseLeave={hideTooltip}
                        className="truncate"
                      >
                        {n.email || '-'}
                      </div>
                    </td>

                    {/* Mobile */}
                    <td className="py-2 px-3 text-muted whitespace-nowrap">
                      {n.mobile || '-'}
                    </td>

                    {/* Designation */}
                    <td className="py-2 px-3 text-muted max-w-[140px]">
                      <div 
                        onMouseEnter={(e) => showTooltip(e, n.designation)}
                        onMouseLeave={hideTooltip}
                        className="truncate"
                      >
                        {n.designation || '-'}
                      </div>
                    </td>

                    {/* Affiliation */}
                    <td className="py-2 px-3 text-muted max-w-[180px]">
                      <div 
                        onMouseEnter={(e) => showTooltip(e, n.affiliation)}
                        onMouseLeave={hideTooltip}
                        className="truncate"
                      >
                        {n.affiliation || '-'}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  if (loading) return <div className="p-8 text-center text-muted">Loading...</div>;

  return (
    <div className="p-3 sm:p-6 md:p-8 flex-1 space-y-6 sm:space-y-8 w-full max-w-full overflow-hidden">
      <div className="hidden">
        <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.rtf,.odt,.ods,.odp,.zip,.rar,.png,.jpg,.jpeg,application/*,image/*" />
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 border-b border-border pb-3">
        <div>
          <h4 className="text-xs font-bold text-muted uppercase tracking-wider">
            {isDrc ? 'DRC Presentations' : 'SRC Presentations'}
          </h4>
          {subtitle ? (
            <p className="text-xs text-muted mt-0.5 font-medium">{subtitle}</p>
          ) : isDrc ? (
            <p className="text-xs text-muted mt-0.5 font-medium">Research Plan Approval</p>
          ) : null}
        </div>
        {!formOpen && !isScholar && (
          <button 
            onClick={handleCreateNew} 
            className="w-full sm:w-auto px-4 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-semibold rounded-[5px] flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4"/> Create New {isDrc ? 'DRC' : 'SRC'} Presentation
          </button>
        )}
      </div>

      {/* UNIFIED FORM */}
      {formOpen && (
        <form onSubmit={handleSubmit} className="p-6 rounded-[5px] border border-border bg-surface shadow-sm">
          <div className="flex items-center justify-between mb-5 border-b border-border pb-2">
            <h4 className="text-xs font-bold text-primary flex items-center gap-2 uppercase tracking-wider">
              {editingId ? <Edit className="w-4 h-4 text-primary"/> : <Plus className="w-4 h-4 text-primary"/>}
              {editingId 
                ? `Edit ${isDrc ? 'DRC' : 'SRC'} Presentation` 
                : `Create New ${isDrc ? 'DRC' : 'SRC'} Presentation`}
              {subtitle && <span className="text-xs font-normal text-muted ml-1">({subtitle})</span>}
            </h4>
            <button 
              type="button" 
              onClick={handleCancelEdit} 
              className="text-xs text-muted hover:text-foreground font-semibold flex items-center gap-1 bg-surface-hover px-3 py-1.5 rounded-[5px] border border-border shadow-sm"
            >
              <X className="w-4 h-4"/> Cancel
            </button>
          </div>
          
          {/* Coordinator Section */}
          <div className="bg-background p-5 rounded-[5px] border border-border mb-6">
            <h5 className="text-xs font-bold text-muted mb-4 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4"/> Basic Details &amp; Documents (Coordinator)
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-muted"/> Presentation Date
                </label>
                <input 
                  type="date" 
                  value={formData.presentationDate} 
                  onChange={e => setFormData({...formData, presentationDate: e.target.value})} 
                  className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-muted"/> Presentation Time
                </label>
                <input 
                  type="time" 
                  value={formData.presentationTime} 
                  onChange={e => setFormData({...formData, presentationTime: e.target.value})} 
                  className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                />
              </div>
            </div>

            {/* Research Title - only in DRC Research Plan Approval */}
            {type === 'DRC' && (
              <div className="mb-5">
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-primary"/> Research Title
                </label>
                <textarea 
                  rows={2}
                  placeholder="Enter Proposed Ph.D Research Title / Topic..." 
                  value={formData.researchTitle || ""} 
                  onChange={e => setFormData({...formData, researchTitle: e.target.value})} 
                  className="w-full px-4 py-2.5 border border-border bg-background rounded-[5px] focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-semibold text-foreground placeholder:text-muted/60 resize-y" 
                />
              </div>
            )}

            {/* DRC / Standard SRC Document Uploads (Synopsis, MOM, Other) */}
            {!isThesis && (
              <div className={`grid grid-cols-1 ${type === 'DRC_THESIS' ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-4 mb-5`}>
                {[
                  ...(type === 'DRC_THESIS' ? [{ id: 'thesisUrl' as const, label: 'Thesis Document', required: false }] : []),
                  { id: 'synopsisUrl' as const, label: 'Synopsis', required: false },
                  { id: 'momUrl' as const, label: 'MOM Document', required: false },
                  { id: 'documentsUrl' as const, label: 'Other Documents', required: false }
                ].map(doc => {
                  const docVal = formData[doc.id];
                  return (
                    <div key={doc.id} className="p-4 rounded-[5px] border border-border bg-surface-hover shadow-sm transition-all hover:shadow-md">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5"/> {doc.label}
                        </label>
                        {doc.required && (
                          <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase">
                            Required
                          </span>
                        )}
                      </div>
                      {docVal ? (
                        <div className="flex flex-col gap-2">
                          <a href={docVal} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 w-full py-1.5 bg-background border border-border rounded-[5px] text-primary text-xs font-bold hover:bg-primary-light hover:border-primary-light transition-colors shadow-sm">
                            <Eye className="w-3.5 h-3.5"/> View
                          </a>
                          <div className="flex items-center gap-1.5">
                            <a href={docVal} download={`${doc.label.toLowerCase().replace(/\s+/g, '_')}.pdf`} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-[5px] hover:bg-emerald-50 transition-colors">
                              <Download className="w-3 h-3"/> Download
                            </a>
                            <button type="button" onClick={() => triggerUpload({ kind: "field", field: doc.id })} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-muted text-xs font-semibold border border-border rounded-[5px] hover:bg-slate-100 transition-colors">
                              <Upload className="w-3 h-3"/> Replace
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => triggerUpload({ kind: "field", field: doc.id })} className="group w-full py-3 border-2 border-dashed border-border rounded-[5px] text-xs font-bold text-muted hover:text-primary hover:border-primary-light hover:bg-primary-light/50 flex flex-col justify-center items-center gap-2 bg-background transition-all">
                          <div className="p-1.5 bg-surface-hover rounded-full text-muted group-hover:bg-primary-light group-hover:text-primary transition-colors">
                            <Upload className="w-3.5 h-3.5"/>
                          </div>
                          Upload {doc.label}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Thesis Submission Document Uploads (DRC & SRC Thesis) */}
            {isThesis && (
              <div className="space-y-5 mb-5">
                {/* Thesis, Synopsis, Other Docs row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Thesis Document */}
                  <div className="p-4 rounded-[5px] border border-border bg-surface-hover shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-primary"/> Thesis Document
                      </label>
                      <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase">
                        Required
                      </span>
                    </div>
                    {(formData.thesisUrl || formData.momUrl) ? (
                      <div className="flex flex-col gap-2">
                        <a href={formData.thesisUrl || formData.momUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 w-full py-1.5 bg-background border border-border rounded-[5px] text-primary text-xs font-bold hover:bg-primary-light hover:border-primary-light transition-colors shadow-sm">
                          <Eye className="w-3.5 h-3.5"/> View Thesis
                        </a>
                        <div className="flex items-center gap-1.5">
                          <a href={formData.thesisUrl || formData.momUrl} download="thesis_draft.pdf" className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-[5px] hover:bg-emerald-50 transition-colors">
                            <Download className="w-3 h-3"/> Download
                          </a>
                          <button type="button" onClick={() => triggerUpload({ kind: "field", field: "thesisUrl" })} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-muted text-xs font-semibold border border-border rounded-[5px] hover:bg-slate-100 transition-colors">
                            <Upload className="w-3 h-3"/> Replace
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => triggerUpload({ kind: "field", field: "thesisUrl" })} className="group w-full py-3 border-2 border-dashed border-border rounded-[5px] text-xs font-bold text-muted hover:text-primary hover:border-primary-light hover:bg-primary-light/50 flex flex-col justify-center items-center gap-2 bg-background transition-all">
                        <div className="p-1.5 bg-surface-hover rounded-full text-muted group-hover:bg-primary-light group-hover:text-primary transition-colors">
                          <Upload className="w-3.5 h-3.5"/>
                        </div>
                        Upload Thesis Document
                      </button>
                    )}
                  </div>

                  {/* Synopsis */}
                  <div className="p-4 rounded-[5px] border border-border bg-surface-hover shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5"/> Synopsis
                      </label>
                      <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase">
                        Required
                      </span>
                    </div>
                    {formData.synopsisUrl ? (
                      <div className="flex flex-col gap-2">
                        <a href={formData.synopsisUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 w-full py-1.5 bg-background border border-border rounded-[5px] text-primary text-xs font-bold hover:bg-primary-light hover:border-primary-light transition-colors shadow-sm">
                          <Eye className="w-3.5 h-3.5"/> View
                        </a>
                        <div className="flex items-center gap-1.5">
                          <a href={formData.synopsisUrl} download="synopsis.pdf" className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-[5px] hover:bg-emerald-50 transition-colors">
                            <Download className="w-3 h-3"/> Download
                          </a>
                          <button type="button" onClick={() => triggerUpload({ kind: "field", field: "synopsisUrl" })} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-muted text-xs font-semibold border border-border rounded-[5px] hover:bg-slate-100 transition-colors">
                            <Upload className="w-3 h-3"/> Replace
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => triggerUpload({ kind: "field", field: "synopsisUrl" })} className="group w-full py-3 border-2 border-dashed border-border rounded-[5px] text-xs font-bold text-muted hover:text-primary hover:border-primary-light hover:bg-primary-light/50 flex flex-col justify-center items-center gap-2 bg-background transition-all">
                        <div className="p-1.5 bg-surface-hover rounded-full text-muted group-hover:bg-primary-light group-hover:text-primary transition-colors">
                          <Upload className="w-3.5 h-3.5"/>
                        </div>
                        Upload Synopsis
                      </button>
                    )}
                  </div>

                  {/* Other Documents */}
                  <div className="p-4 rounded-[5px] border border-border bg-surface-hover shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5"/> Other Documents
                      </label>
                      <span className="text-[9px] font-medium text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded uppercase">
                        Optional
                      </span>
                    </div>
                    {formData.documentsUrl ? (
                      <div className="flex flex-col gap-2">
                        <a href={formData.documentsUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 w-full py-1.5 bg-background border border-border rounded-[5px] text-primary text-xs font-bold hover:bg-primary-light hover:border-primary-light transition-colors shadow-sm">
                          <Eye className="w-3.5 h-3.5"/> View
                        </a>
                        <div className="flex items-center gap-1.5">
                          <a href={formData.documentsUrl} download="other_documents.pdf" className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-emerald-700 text-xs font-semibold border border-emerald-200 rounded-[5px] hover:bg-emerald-50 transition-colors">
                            <Download className="w-3 h-3"/> Download
                          </a>
                          <button type="button" onClick={() => triggerUpload({ kind: "field", field: "documentsUrl" })} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-surface text-muted text-xs font-semibold border border-border rounded-[5px] hover:bg-slate-100 transition-colors">
                            <Upload className="w-3 h-3"/> Replace
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" onClick={() => triggerUpload({ kind: "field", field: "documentsUrl" })} className="group w-full py-3 border-2 border-dashed border-border rounded-[5px] text-xs font-bold text-muted hover:text-primary hover:border-primary-light hover:bg-primary-light/50 flex flex-col justify-center items-center gap-2 bg-background transition-all">
                        <div className="p-1.5 bg-surface-hover rounded-full text-muted group-hover:bg-primary-light group-hover:text-primary transition-colors">
                          <Upload className="w-3.5 h-3.5"/>
                        </div>
                        Upload Other Documents
                      </button>
                    )}
                  </div>
                </div>

                {/* 1. Research Articles Card (5 slots, min 3 required) */}
                <div className="rounded-[5px] border border-border bg-surface shadow-xs overflow-hidden">
                  <div className="bg-gradient-to-r from-blue-50/70 via-slate-50 to-background p-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-[6px] bg-primary text-white flex items-center justify-center shadow-xs shrink-0">
                        <FileText className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                            Research Articles
                          </h4>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-amber-100 text-amber-800 border border-amber-300 uppercase shadow-2xs">
                            Min. 3 Required
                          </span>
                        </div>
                        <p className="text-[11px] text-muted font-medium mt-0.5">
                          Upload published research papers (Maximum 5 documents, minimum 3 required for thesis submission)
                        </p>
                      </div>
                    </div>
                    <div className="text-xs font-bold px-3 py-1.5 rounded-[6px] bg-background border border-border shadow-2xs flex items-center gap-1">
                      <span className={researchArticles.filter(Boolean).length >= 3 ? "text-emerald-600 font-black text-sm" : "text-amber-600 font-black text-sm"}>
                        {researchArticles.filter(Boolean).length}
                      </span>
                      <span className="text-muted font-semibold"> / 5 Uploaded</span>
                    </div>
                  </div>
                  <div className="p-4">

                  <div className="space-y-2.5">
                    {[0, 1, 2, 3, 4].map((index) => {
                      const article = researchArticles[index];
                      return (
                        <div
                          key={index}
                          className={`p-3 rounded-[5px] border transition-all ${
                            article
                              ? "bg-emerald-50/40 border-emerald-200 shadow-2xs"
                              : "bg-background border-border hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-8 h-8 rounded-[5px] flex items-center justify-center shrink-0 border ${
                                article
                                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-500 border-slate-200"
                              }`}>
                                <FileText className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-foreground">
                                    Research Article {index + 1}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted truncate mt-0.5">
                                  {article ? (
                                    <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                      <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                      {article.name}
                                    </span>
                                  ) : (
                                    "Upload published research paper"
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0">
                              {article ? (
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={article.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all shadow-2xs"
                                    title="View Article"
                                   aria-label="View Article">
                                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                                  </a>
                                  <a
                                    href={article.url}
                                    download={article.name || `Research_Article_${index + 1}.pdf`}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-2xs"
                                    title="Download Article"
                                   aria-label="Download Article">
                                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => triggerUpload({ kind: "article", index })}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition-all shadow-2xs"
                                    title="Re-upload Article"
                                  >
                                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setListDeleteConfirm({ type: 'article', index, title: `Research Article ${index + 1}` })}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-rose-500 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-all shadow-2xs"
                                    title="Remove Article"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => triggerUpload({ kind: "article", index })}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-semibold bg-primary hover:bg-primary-hover text-white shadow-xs transition-all active:scale-[0.98]"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Upload</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                </div>

                {/* 2. Conference Presentations Card (4 slots, min 2 required) */}
                <div className="rounded-[5px] border border-border bg-surface shadow-xs overflow-hidden">
                  <div className="bg-gradient-to-r from-blue-50/70 via-slate-50 to-background p-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-[6px] bg-primary text-white flex items-center justify-center shadow-xs shrink-0">
                        <MonitorPlay className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                            Conference Presentations
                          </h4>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-amber-100 text-amber-800 border border-amber-300 uppercase shadow-2xs">
                            Min. 2 Required
                          </span>
                        </div>
                        <p className="text-[11px] text-muted font-medium mt-0.5">
                          Upload papers presented in national/international conferences (Maximum 4 documents, minimum 2 required)
                        </p>
                      </div>
                    </div>
                    <div className="text-xs font-bold px-3 py-1.5 rounded-[6px] bg-background border border-border shadow-2xs flex items-center gap-1">
                      <span className={conferencePresentations.filter(Boolean).length >= 2 ? "text-emerald-600 font-black text-sm" : "text-amber-600 font-black text-sm"}>
                        {conferencePresentations.filter(Boolean).length}
                      </span>
                      <span className="text-muted font-semibold"> / 4 Uploaded</span>
                    </div>
                  </div>
                  <div className="p-4">

                  <div className="space-y-2.5">
                    {[0, 1, 2, 3].map((index) => {
                      const conf = conferencePresentations[index];
                      return (
                        <div
                          key={index}
                          className={`p-3 rounded-[5px] border transition-all ${
                            conf
                              ? "bg-emerald-50/40 border-emerald-200 shadow-2xs"
                              : "bg-background border-border hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-8 h-8 rounded-[5px] flex items-center justify-center shrink-0 border ${
                                conf
                                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-500 border-slate-200"
                              }`}>
                                <MonitorPlay className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-foreground">
                                    Conference Presentation {index + 1}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted truncate mt-0.5">
                                  {conf ? (
                                    <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                      <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                      {conf.name}
                                    </span>
                                  ) : (
                                    "Upload conference paper/presentation PDF"
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0">
                              {conf ? (
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={conf.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all shadow-2xs"
                                    title="View Presentation"
                                   aria-label="View Presentation">
                                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                                  </a>
                                  <a
                                    href={conf.url}
                                    download={conf.name || `Conference_Presentation_${index + 1}.pdf`}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all shadow-2xs"
                                    title="Download Presentation"
                                   aria-label="Download Presentation">
                                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => triggerUpload({ kind: "conference", index })}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition-all shadow-2xs"
                                    title="Re-upload Presentation"
                                  >
                                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setListDeleteConfirm({ type: 'conference', index, title: `Conference Presentation ${index + 1}` })}
                                    className="w-7 h-7 rounded-[5px] flex items-center justify-center text-rose-500 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-all shadow-2xs"
                                    title="Remove Presentation"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => triggerUpload({ kind: "conference", index })}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-semibold bg-primary hover:bg-primary-hover text-white shadow-xs transition-all active:scale-[0.98]"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Upload</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="flex-1">
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-muted"/> Result
                </label>
                <select 
                  value={
                    formData.result?.toUpperCase() === 'APPROVED' ? 'Approved' :
                    formData.result?.toUpperCase() === 'NOT_APPROVED' || formData.result?.toUpperCase() === 'NOT APPROVED' ? 'Not Approved' :
                    formData.result?.toUpperCase() === 'PASS' ? 'Pass' :
                    formData.result?.toUpperCase() === 'FAIL' ? 'Fail' :
                    formData.result?.toUpperCase() === 'ABSENT' ? 'Absent' :
                    formData.result?.toUpperCase() === 'MODIFICATION' ? 'Modification' :
                    formData.result?.toUpperCase() === 'REPEAT' ? 'Repeat' :
                    formData.result
                  } 
                  onChange={(e) => setFormData({ ...formData, result: e.target.value })} 
                  className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                >
                  <option value="">Select Result</option>
                  <option value="Approved">Approved</option>
                  <option value="Not Approved">Not Approved</option>
                  <option value="Pass">Pass</option>
                  <option value="Fail">Fail</option>
                  <option value="Absent">Absent</option>
                  <option value="Modification">Modification</option>
                  <option value="Repeat">Repeat</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-muted"/> Remarks
                </label>
                <input 
                  type="text" 
                  placeholder="Optional remarks..." 
                  value={formData.remarks} 
                  onChange={e => setFormData({...formData, remarks: e.target.value})} 
                  className="w-full px-4 py-2 border border-border bg-background rounded-[5px] focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                />
              </div>
            </div>
          </div>

          {/* Nominees & External Experts Section (REQUIRED IN SRC AND SRC_THESIS) */}
          {isSrc && (
            <>
              {/* VC Nominee Section */}
              <div className="bg-background p-4 rounded-[5px] border border-border shadow-sm mb-6">
            <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
              <div>
                <label className="text-sm font-bold text-foreground">VC Nominee</label>
                <span className="text-xs text-muted ml-2 font-normal">({vcNominees.length}/2)</span>
              </div>
              <div className="flex items-center gap-2">
                {isVC && vcNominees.length > 0 && (
                  <button 
                    type="button" 
                    onClick={handleApproveAllVcNominees} 
                    className="text-[10px] uppercase tracking-wider bg-success-light/30 text-success hover:bg-success-light/60 font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] transition-colors border border-success/20 shadow-xs"
                    title="Approve all VC nominees and auto-assign number wise priority"
                   aria-label="Approve all VC nominees and auto-assign number wise priority">
                    <CheckCircle className="w-3 h-3"/> Approve All (#1 to #{vcNominees.length})
                  </button>
                )}
                <button 
                  type="button" 
                  onClick={handleAddVcNominee} 
                  disabled={vcNominees.length >= 2}
                  className="text-[10px] uppercase tracking-wider bg-primary-light text-primary font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Plus className="w-3 h-3"/> Add Manual
                </button>
                  <div className="relative" ref={vcNomineeDropdownRef}>
                    <button 
                      type="button" 
                      onClick={() => {
                        const next = !vcNomineeDropdownOpen;
                        setVcNomineeDropdownOpen(next);
                        setSearchVcNomineeQuery("");
                        if (next) {
                          fetchPresentedExperts();
                        }
                      }}
                      className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                        vcNomineeDropdownOpen
                          ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                          : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                      }`}
                      title="Select already presented VC nominee"
                    >
                      <Users className="w-3 h-3" />
                      <span>Select Presented VC Nominee{presentedVcNomineesList.length > 0 ? ` (${presentedVcNomineesList.length})` : ""}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${vcNomineeDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {/* Searchable Dropdown */}
                    {vcNomineeDropdownOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        {/* Search Box */}
                        <div className="p-2.5 border-b border-border bg-surface-hover/50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={searchVcNomineeQuery}
                              onChange={(e) => setSearchVcNomineeQuery(e.target.value)}
                              placeholder="Search by name, email, designation..."
                              className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                            <span>Click a VC nominee to add</span>
                            <span className="font-bold text-foreground">
                              {vcNominees.length}/2 slots
                            </span>
                          </div>
                        </div>

                        {/* List */}
                        <div className="max-h-64 overflow-y-auto divide-y divide-border/60">
                          {presentedVcNomineesList.length === 0 ? (
                            <div className="p-4 text-center text-xs text-muted">
                              No presented VC nominees recorded yet.
                            </div>
                          ) : (
                            (() => {
                              const q = searchVcNomineeQuery.trim().toLowerCase();
                              const filtered = presentedVcNomineesList.filter((pn: any) => {
                                if (!q) return true;
                                return (
                                  (pn.name || "").toLowerCase().includes(q) ||
                                  (pn.email || "").toLowerCase().includes(q) ||
                                  (pn.designation || "").toLowerCase().includes(q) ||
                                  (pn.affiliation || "").toLowerCase().includes(q)
                                );
                              });

                              if (filtered.length === 0) {
                                return (
                                  <div className="p-4 text-center text-xs text-muted">
                                    No nominees match &quot;{searchVcNomineeQuery}&quot;
                                  </div>
                                );
                              }

                              return filtered.map((pn: any, pIdx: number) => {
                                const isAlreadyAdded = vcNominees.some(n => 
                                  (n.email && pn.email && n.email.trim().toLowerCase() === pn.email.trim().toLowerCase()) ||
                                  (n.name && pn.name && n.name.trim().toLowerCase() === pn.name.trim().toLowerCase())
                                );

                                return (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    disabled={isAlreadyAdded}
                                    onClick={() => {
                                      handleAddPresentedVcNomineeToList(pn);
                                      if (vcNominees.length + 1 >= 2) {
                                        setVcNomineeDropdownOpen(false);
                                      }
                                    }}
                                    className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                      isAlreadyAdded ? "bg-surface-hover/40 opacity-60 cursor-not-allowed" : ""
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                        {pn.name}
                                      </div>
                                      {pn.designation ? (
                                        <div className="text-[11px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mt-1 break-words font-medium">
                                          {pn.designation}
                                        </div>
                                      ) : pn.affiliation ? (
                                        <div className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 mt-1 break-words font-medium">
                                          {pn.affiliation}
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-muted italic mt-0.5">
                                          No designation listed
                                        </div>
                                      )}
                                    </div>

                                    <div className="shrink-0 mt-0.5">
                                      {isAlreadyAdded ? (
                                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                          <Check className="w-3 h-3" /> Added
                                        </span>
                                      ) : vcNominees.length >= 2 ? (
                                        <span className="text-[10px] font-medium text-muted bg-surface-hover px-1.5 py-0.5 rounded">
                                          Full (2/2)
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                          + Add
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              });
                            })()
                          )}
                        </div>

                        {/* Footer */}
                        <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                          <span className="text-[10px] text-muted">
                            {presentedVcNomineesList.length} presented nominees available
                          </span>
                          <button
                            type="button"
                            onClick={() => setVcNomineeDropdownOpen(false)}
                            className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <button 
                    type="button" 
                    onClick={() => handleOpenImportModal('vcNominee')}
                    className="text-[10px] uppercase tracking-wider bg-surface text-foreground font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-border hover:bg-surface-hover shadow-2xs transition-colors"
                    title="Import VC nominees list from another scholar"
                  >
                    <Copy className="w-3 h-3"/> Import from Scholar
                  </button>
              </div>
            </div>

            {/* Live Number-Wise Order Summary for VC Nominees */}
            {vcNominees.some(n => n.priority) && (
              <div className="w-full bg-amber-50/70 border border-amber-200 rounded-[5px] p-2 flex items-center gap-2 text-xs text-amber-900 mb-3 flex-wrap shadow-xs">
                <span className="font-bold text-[11px] uppercase tracking-wider text-amber-800 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5 text-amber-600"/> VC Selected (Number-Wise):
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[...vcNominees]
                    .filter(n => n.priority)
                    .sort((a, b) => Number(a.priority) - Number(b.priority))
                    .map((n, i) => (
                      <span key={i} className="inline-flex items-center gap-1 bg-white border border-amber-300 font-bold px-2 py-0.5 rounded text-[11px] shadow-xs">
                        <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px]">{n.priority}</span>
                        <span>{n.name || 'Unnamed'}</span>
                      </span>
                    ))}
                </div>
              </div>
            )}
            
            {vcNominees.length === 0 ? (
              <div className="text-xs text-muted italic text-center p-4 border border-dashed border-border rounded-[5px] bg-surface">
                No VC nominees added. Click &quot;+ Add Manual&quot; to add up to 2 nominees.
              </div>
            ) : (
              <div className="space-y-3">
                {vcNominees.map((nom, idx) => (
                  <div key={idx} className="p-3.5 bg-surface border border-border rounded-[5px] space-y-2.5 relative shadow-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-border/60 flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {nom.priority ? (
                          <div className="flex items-center gap-1 bg-amber-500 text-white font-extrabold text-xs px-2.5 py-0.5 rounded-full shadow-xs">
                            <span>{nom.priority}</span>
                            <span className="text-[10px] font-semibold opacity-95">VC Priority</span>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-muted uppercase tracking-wider">
                            VC Nominee #{idx + 1}
                          </span>
                        )}
                        {nom.isApproved ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-success-light/40 text-success border border-success/30">
                            <CheckCircle className="w-3 h-3" /> Approved by VC
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-muted bg-surface px-2 py-0.5 rounded-[4px] border border-border">
                            Pending VC Selection
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* In-Card Select Presented VC Nominee Dropdown */}
                        <div className="relative" ref={cardVcDropdownOpenIdx === idx ? activeCardVcDropdownRef : undefined}>
                          <button
                            type="button"
                            onClick={() => {
                              if (cardVcDropdownOpenIdx === idx) {
                                setCardVcDropdownOpenIdx(null);
                              } else {
                                setCardVcDropdownOpenIdx(idx);
                                setCardVcSearchQuery("");
                                fetchPresentedExperts();
                              }
                            }}
                            className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                              cardVcDropdownOpenIdx === idx
                                ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                                : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                            }`}
                            title="Select already presented VC nominee to autofill this card"
                          >
                            <Users className="w-3 h-3" />
                            <span>Select Presented VC Nominee</span>
                            <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${cardVcDropdownOpenIdx === idx ? "rotate-180" : ""}`} />
                          </button>

                          {/* Dropdown Menu for this Card */}
                          {cardVcDropdownOpenIdx === idx && (
                            <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                              {/* Search Box */}
                              <div className="p-2.5 border-b border-border bg-surface-hover/50">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    autoFocus
                                    value={cardVcSearchQuery}
                                    onChange={(e) => setCardVcSearchQuery(e.target.value)}
                                    placeholder="Search by name, email, designation..."
                                    className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                                  />
                                </div>
                                <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                                  <span>Select VC nominee to autofill Card #{idx + 1}</span>
                                  <span className="font-bold text-foreground">
                                    {presentedVcNomineesList.length} available
                                  </span>
                                </div>
                              </div>

                              {/* List */}
                              <div className="max-h-60 overflow-y-auto divide-y divide-border/60">
                                {presentedVcNomineesList.length === 0 ? (
                                  <div className="p-4 text-center text-xs text-muted">
                                    No presented VC nominees recorded yet.
                                  </div>
                                ) : (
                                  (() => {
                                    const q = cardVcSearchQuery.trim().toLowerCase();
                                    const filtered = presentedVcNomineesList.filter((pn: any) => {
                                      if (!q) return true;
                                      return (
                                        (pn.name || "").toLowerCase().includes(q) ||
                                        (pn.email || "").toLowerCase().includes(q) ||
                                        (pn.designation || "").toLowerCase().includes(q) ||
                                        (pn.affiliation || "").toLowerCase().includes(q)
                                      );
                                    });

                                    if (filtered.length === 0) {
                                      return (
                                        <div className="p-4 text-center text-xs text-muted">
                                          No nominees match &quot;{cardVcSearchQuery}&quot;
                                        </div>
                                      );
                                    }

                                    return filtered.map((pn: any, pIdx: number) => {
                                      const isCurrentCardNominee = 
                                        (nom.email && pn.email && nom.email.trim().toLowerCase() === pn.email.trim().toLowerCase()) ||
                                        (nom.name && pn.name && nom.name.trim().toLowerCase() === pn.name.trim().toLowerCase());

                                      return (
                                        <button
                                          key={pIdx}
                                          type="button"
                                          onClick={() => {
                                            handleAutofillVcNominee(idx, pn);
                                            setCardVcDropdownOpenIdx(null);
                                          }}
                                          className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                            isCurrentCardNominee ? "bg-primary/5" : ""
                                          }`}
                                        >
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                              {pn.name}
                                            </div>
                                            {pn.designation ? (
                                              <div className="text-[11px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mt-1 break-words font-medium">
                                                {pn.designation}
                                              </div>
                                            ) : pn.affiliation ? (
                                              <div className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 mt-1 break-words font-medium">
                                                {pn.affiliation}
                                              </div>
                                            ) : (
                                              <div className="text-[10px] text-muted italic mt-0.5">
                                                No designation listed
                                              </div>
                                            )}
                                          </div>

                                          <div className="shrink-0 mt-0.5">
                                            {isCurrentCardNominee ? (
                                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                                <Check className="w-3 h-3" /> Current
                                              </span>
                                            ) : (
                                              <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                                Select
                                              </span>
                                            )}
                                          </div>
                                        </button>
                                      );
                                    });
                                  })()
                                )}
                              </div>

                              {/* Footer */}
                              <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                                <span className="text-[10px] text-muted">
                                  Click a nominee to fill this card
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setCardVcDropdownOpenIdx(null)}
                                  className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        {isVC && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleSelectVcNominee(idx)}
                              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-[5px] transition-all shadow-xs ${
                                nom.isApproved
                                  ? "bg-success text-white hover:bg-success-hover"
                                  : "bg-surface hover:bg-primary-light/30 text-primary border border-primary/30"
                              }`}
                              title="Click to select/unselect (sets priority in sequence)"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              {nom.isApproved ? `Selected (${nom.priority || '1'})` : "Select & Approve"}
                            </button>

                            <div className="flex items-center gap-1 bg-background px-2 py-0.5 rounded-[5px] border border-border">
                              <span className="text-[10px] font-bold text-muted uppercase">Priority:</span>
                              <select
                                value={nom.priority || ""}
                                onChange={e => handleVcNomineePriority(idx, e.target.value)}
                                className="text-xs font-bold bg-transparent text-foreground focus:outline-none cursor-pointer"
                              >
                                <option value="">None</option>
                                <option value="1">#1</option>
                                <option value="2">#2</option>
                              </select>
                            </div>
                          </>
                        )}

                        <button 
                          type="button" 
                          onClick={() => setListDeleteConfirm({ type: 'vcNominee', index: idx })} 
                          className="p-1 text-danger/70 hover:text-danger hover:bg-danger-light/30 rounded transition-colors"
                          title="Remove VC Nominee"
                        >
                          <Trash2 className="w-4 h-4"/>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Name *</label>
                        <input 
                          type="text" 
                          placeholder="Full Name" 
                          value={nom.name} 
                          onChange={e => handleUpdateVcNominee(idx, "name", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Email *</label>
                        <input 
                          type="email" 
                          placeholder="nominee@email.com" 
                          value={nom.email} 
                          onChange={e => handleUpdateVcNominee(idx, "email", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Mobile</label>
                        <input 
                          type="tel" 
                          placeholder="+91 98765 43210" 
                          value={nom.mobile || ""} 
                          onChange={e => handleUpdateVcNominee(idx, "mobile", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Designation</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Professor / Scientist" 
                          value={nom.designation || ""} 
                          onChange={e => handleUpdateVcNominee(idx, "designation", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Affiliation</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Department / Institution Name" 
                          value={nom.affiliation || ""} 
                          onChange={e => handleUpdateVcNominee(idx, "affiliation", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dean Research Nominee Section (Always Shown) */}
          <div className="bg-background p-4 rounded-[5px] border border-border shadow-sm mb-6">
            <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
              <div>
                <label className="text-sm font-bold text-foreground">Dean Research Nominee</label>
                <span className="text-xs text-muted ml-2 font-normal">({deanNominees.length}/2)</span>
              </div>
              <div className="flex items-center gap-2">
                {isDeanResearch && deanNominees.length > 0 && (
                  <button 
                    type="button" 
                    onClick={handleApproveAllDeanNominees} 
                    className="text-[10px] uppercase tracking-wider bg-success-light/30 text-success hover:bg-success-light/60 font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] transition-colors border border-success/20 shadow-xs"
                    title="Approve all Dean Research nominees and auto-assign number wise priority"
                   aria-label="Approve all Dean Research nominees and auto-assign number wise priority">
                    <CheckCircle className="w-3 h-3"/> Approve All (#1 to #{deanNominees.length})
                  </button>
                )}
                <button 
                  type="button" 
                  onClick={handleAddDeanNominee} 
                  disabled={deanNominees.length >= 2}
                  className="text-[10px] uppercase tracking-wider bg-primary-light text-primary font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Plus className="w-3 h-3"/> Add Manual
                </button>
                  <div className="relative" ref={deanNomineeDropdownRef}>
                    <button 
                      type="button" 
                      onClick={() => {
                        const next = !deanNomineeDropdownOpen;
                        setDeanNomineeDropdownOpen(next);
                        setSearchDeanNomineeQuery("");
                        if (next) {
                          fetchPresentedExperts();
                        }
                      }}
                      className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                        deanNomineeDropdownOpen
                          ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                          : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                      }`}
                      title="Select already presented Dean Research nominee"
                    >
                      <Users className="w-3 h-3" />
                      <span>Select Presented Dean Nominee{presentedDeanNomineesList.length > 0 ? ` (${presentedDeanNomineesList.length})` : ""}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${deanNomineeDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {/* Searchable Dropdown */}
                    {deanNomineeDropdownOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        {/* Search Box */}
                        <div className="p-2.5 border-b border-border bg-surface-hover/50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={searchDeanNomineeQuery}
                              onChange={(e) => setSearchDeanNomineeQuery(e.target.value)}
                              placeholder="Search by name, email, designation..."
                              className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                            <span>Click a Dean nominee to add</span>
                            <span className="font-bold text-foreground">
                              {deanNominees.length}/2 slots
                            </span>
                          </div>
                        </div>

                        {/* List */}
                        <div className="max-h-64 overflow-y-auto divide-y divide-border/60">
                          {presentedDeanNomineesList.length === 0 ? (
                            <div className="p-4 text-center text-xs text-muted">
                              No presented Dean Research nominees recorded yet.
                            </div>
                          ) : (
                            (() => {
                              const q = searchDeanNomineeQuery.trim().toLowerCase();
                              const filtered = presentedDeanNomineesList.filter((pn: any) => {
                                if (!q) return true;
                                return (
                                  (pn.name || "").toLowerCase().includes(q) ||
                                  (pn.email || "").toLowerCase().includes(q) ||
                                  (pn.designation || "").toLowerCase().includes(q) ||
                                  (pn.affiliation || "").toLowerCase().includes(q)
                                );
                              });

                              if (filtered.length === 0) {
                                return (
                                  <div className="p-4 text-center text-xs text-muted">
                                    No nominees match &quot;{searchDeanNomineeQuery}&quot;
                                  </div>
                                );
                              }

                              return filtered.map((pn: any, pIdx: number) => {
                                const isAlreadyAdded = deanNominees.some(n => 
                                  (n.email && pn.email && n.email.trim().toLowerCase() === pn.email.trim().toLowerCase()) ||
                                  (n.name && pn.name && n.name.trim().toLowerCase() === pn.name.trim().toLowerCase())
                                );

                                return (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    disabled={isAlreadyAdded}
                                    onClick={() => {
                                      handleAddPresentedDeanNomineeToList(pn);
                                      if (deanNominees.length + 1 >= 2) {
                                        setDeanNomineeDropdownOpen(false);
                                      }
                                    }}
                                    className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                      isAlreadyAdded ? "bg-surface-hover/40 opacity-60 cursor-not-allowed" : ""
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                        {pn.name}
                                      </div>
                                      {pn.designation ? (
                                        <div className="text-[11px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mt-1 break-words font-medium">
                                          {pn.designation}
                                        </div>
                                      ) : pn.affiliation ? (
                                        <div className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 mt-1 break-words font-medium">
                                          {pn.affiliation}
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-muted italic mt-0.5">
                                          No designation listed
                                        </div>
                                      )}
                                    </div>

                                    <div className="shrink-0 mt-0.5">
                                      {isAlreadyAdded ? (
                                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                          <Check className="w-3 h-3" /> Added
                                        </span>
                                      ) : deanNominees.length >= 2 ? (
                                        <span className="text-[10px] font-medium text-muted bg-surface-hover px-1.5 py-0.5 rounded">
                                          Full (2/2)
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                          + Add
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              });
                            })()
                          )}
                        </div>

                        {/* Footer */}
                        <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                          <span className="text-[10px] text-muted">
                            {presentedDeanNomineesList.length} presented nominees available
                          </span>
                          <button
                            type="button"
                            onClick={() => setDeanNomineeDropdownOpen(false)}
                            className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <button 
                    type="button" 
                    onClick={() => handleOpenImportModal('deanNominee')}
                    className="text-[10px] uppercase tracking-wider bg-surface text-foreground font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-border hover:bg-surface-hover shadow-2xs transition-colors"
                    title="Import Dean Research nominees list from another scholar"
                  >
                    <Copy className="w-3 h-3"/> Import from Scholar
                  </button>
              </div>
            </div>

            {/* Live Number-Wise Order Summary for Dean Research Nominees */}
            {deanNominees.some(n => n.priority) && (
              <div className="w-full bg-amber-50/70 border border-amber-200 rounded-[5px] p-2 flex items-center gap-2 text-xs text-amber-900 mb-3 flex-wrap shadow-xs">
                <span className="font-bold text-[11px] uppercase tracking-wider text-amber-800 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5 text-amber-600"/> Dean Research Selected (Number-Wise):
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[...deanNominees]
                    .filter(n => n.priority)
                    .sort((a, b) => Number(a.priority) - Number(b.priority))
                    .map((n, i) => (
                      <span key={i} className="inline-flex items-center gap-1 bg-white border border-amber-300 font-bold px-2 py-0.5 rounded text-[11px] shadow-xs">
                        <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px]">{n.priority}</span>
                        <span>{n.name || 'Unnamed'}</span>
                      </span>
                    ))}
                </div>
              </div>
            )}
            
            {deanNominees.length === 0 ? (
              <div className="text-xs text-muted italic text-center p-4 border border-dashed border-border rounded-[5px] bg-surface">
                No Dean Research nominees added. Click &quot;+ Add Manual&quot; to add up to 2 nominees.
              </div>
            ) : (
              <div className="space-y-3">
                {deanNominees.map((nom, idx) => (
                  <div key={idx} className="p-3.5 bg-surface border border-border rounded-[5px] space-y-2.5 relative shadow-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-border/60 flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {nom.priority ? (
                          <div className="flex items-center gap-1 bg-amber-500 text-white font-extrabold text-xs px-2.5 py-0.5 rounded-full shadow-xs">
                            <span>{nom.priority}</span>
                            <span className="text-[10px] font-semibold opacity-95">Dean Research Priority</span>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-muted uppercase tracking-wider">
                            Dean Nominee #{idx + 1}
                          </span>
                        )}
                        {nom.isApproved ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-success-light/40 text-success border border-success/30">
                            <CheckCircle className="w-3 h-3" /> Approved by Dean Research
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-muted bg-surface px-2 py-0.5 rounded-[4px] border border-border">
                            Pending Dean Research Selection
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* In-Card Select Presented Dean Nominee Dropdown */}
                        <div className="relative" ref={cardDeanDropdownOpenIdx === idx ? activeCardDeanDropdownRef : undefined}>
                          <button
                            type="button"
                            onClick={() => {
                              if (cardDeanDropdownOpenIdx === idx) {
                                setCardDeanDropdownOpenIdx(null);
                              } else {
                                setCardDeanDropdownOpenIdx(idx);
                                setCardDeanSearchQuery("");
                                fetchPresentedExperts();
                              }
                            }}
                            className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                              cardDeanDropdownOpenIdx === idx
                                ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                                : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                            }`}
                            title="Select already presented Dean Research nominee to autofill this card"
                          >
                            <Users className="w-3 h-3" />
                            <span>Select Presented Dean Nominee</span>
                            <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${cardDeanDropdownOpenIdx === idx ? "rotate-180" : ""}`} />
                          </button>

                          {/* Dropdown Menu for this Card */}
                          {cardDeanDropdownOpenIdx === idx && (
                            <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                              {/* Search Box */}
                              <div className="p-2.5 border-b border-border bg-surface-hover/50">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    autoFocus
                                    value={cardDeanSearchQuery}
                                    onChange={(e) => setCardDeanSearchQuery(e.target.value)}
                                    placeholder="Search by name, email, designation..."
                                    className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                                  />
                                </div>
                                <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                                  <span>Select Dean nominee to autofill Card #{idx + 1}</span>
                                  <span className="font-bold text-foreground">
                                    {presentedDeanNomineesList.length} available
                                  </span>
                                </div>
                              </div>

                              {/* List */}
                              <div className="max-h-60 overflow-y-auto divide-y divide-border/60">
                                {presentedDeanNomineesList.length === 0 ? (
                                  <div className="p-4 text-center text-xs text-muted">
                                    No presented Dean Research nominees recorded yet.
                                  </div>
                                ) : (
                                  (() => {
                                    const q = cardDeanSearchQuery.trim().toLowerCase();
                                    const filtered = presentedDeanNomineesList.filter((pn: any) => {
                                      if (!q) return true;
                                      return (
                                        (pn.name || "").toLowerCase().includes(q) ||
                                        (pn.email || "").toLowerCase().includes(q) ||
                                        (pn.designation || "").toLowerCase().includes(q) ||
                                        (pn.affiliation || "").toLowerCase().includes(q)
                                      );
                                    });

                                    if (filtered.length === 0) {
                                      return (
                                        <div className="p-4 text-center text-xs text-muted">
                                          No nominees match &quot;{cardDeanSearchQuery}&quot;
                                        </div>
                                      );
                                    }

                                    return filtered.map((pn: any, pIdx: number) => {
                                      const isCurrentCardNominee = 
                                        (nom.email && pn.email && nom.email.trim().toLowerCase() === pn.email.trim().toLowerCase()) ||
                                        (nom.name && pn.name && nom.name.trim().toLowerCase() === pn.name.trim().toLowerCase());

                                      return (
                                        <button
                                          key={pIdx}
                                          type="button"
                                          onClick={() => {
                                            handleAutofillDeanNominee(idx, pn);
                                            setCardDeanDropdownOpenIdx(null);
                                          }}
                                          className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                            isCurrentCardNominee ? "bg-primary/5" : ""
                                          }`}
                                        >
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                              {pn.name}
                                            </div>
                                            {pn.designation ? (
                                              <div className="text-[11px] text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mt-1 break-words font-medium">
                                                {pn.designation}
                                              </div>
                                            ) : pn.affiliation ? (
                                              <div className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 mt-1 break-words font-medium">
                                                {pn.affiliation}
                                              </div>
                                            ) : (
                                              <div className="text-[10px] text-muted italic mt-0.5">
                                                No designation listed
                                              </div>
                                            )}
                                          </div>

                                          <div className="shrink-0 mt-0.5">
                                            {isCurrentCardNominee ? (
                                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                                <Check className="w-3 h-3" /> Current
                                              </span>
                                            ) : (
                                              <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                                Select
                                              </span>
                                            )}
                                          </div>
                                        </button>
                                      );
                                    });
                                  })()
                                )}
                              </div>

                              {/* Footer */}
                              <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                                <span className="text-[10px] text-muted">
                                  Click a nominee to fill this card
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setCardDeanDropdownOpenIdx(null)}
                                  className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        {isDeanResearch && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleSelectDeanNominee(idx)}
                              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-[5px] transition-all shadow-xs ${
                                nom.isApproved
                                  ? "bg-success text-white hover:bg-success-hover"
                                  : "bg-surface hover:bg-primary-light/30 text-primary border border-primary/30"
                              }`}
                              title="Click to select/unselect (sets priority in sequence)"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              {nom.isApproved ? `Selected (${nom.priority || '1'})` : "Select & Approve"}
                            </button>

                            <div className="flex items-center gap-1 bg-background px-2 py-0.5 rounded-[5px] border border-border">
                              <span className="text-[10px] font-bold text-muted uppercase">Priority:</span>
                              <select
                                value={nom.priority || ""}
                                onChange={e => handleDeanNomineePriority(idx, e.target.value)}
                                className="text-xs font-bold bg-transparent text-foreground focus:outline-none cursor-pointer"
                              >
                                <option value="">None</option>
                                <option value="1">#1</option>
                                <option value="2">#2</option>
                              </select>
                            </div>
                          </>
                        )}

                        <button 
                          type="button" 
                          onClick={() => setListDeleteConfirm({ type: 'deanNominee', index: idx })} 
                          className="p-1 text-danger/70 hover:text-danger hover:bg-danger-light/30 rounded transition-colors"
                          title="Remove Dean Research Nominee"
                        >
                          <Trash2 className="w-4 h-4"/>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Name *</label>
                        <input 
                          type="text" 
                          placeholder="Full Name" 
                          value={nom.name} 
                          onChange={e => handleUpdateDeanNominee(idx, "name", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Email *</label>
                        <input 
                          type="email" 
                          placeholder="nominee@email.com" 
                          value={nom.email} 
                          onChange={e => handleUpdateDeanNominee(idx, "email", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Mobile</label>
                        <input 
                          type="tel" 
                          placeholder="+91 98765 43210" 
                          value={nom.mobile || ""} 
                          onChange={e => handleUpdateDeanNominee(idx, "mobile", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Designation</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Professor / Scientist" 
                          value={nom.designation || ""} 
                          onChange={e => handleUpdateDeanNominee(idx, "designation", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-muted mb-0.5">Affiliation</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Department / Institution Name" 
                          value={nom.affiliation || ""} 
                          onChange={e => handleUpdateDeanNominee(idx, "affiliation", e.target.value)} 
                          className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* External Experts Section (ONLY for DRC and Regular SRC - NOT for Thesis Submission) */}
          {!isThesis && (
            <div className="bg-background p-4 rounded-[5px] border border-border shadow-sm mb-6">
              <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                <div>
                  <label className="text-sm font-bold text-foreground">External Experts</label>
                  <span className="text-xs text-muted ml-2 font-normal">({experts.length}/5)</span>
                </div>
                <div className="flex items-center gap-2">
                  {isVC && experts.length > 0 && (
                    <button 
                      type="button" 
                      onClick={handleApproveAllExperts} 
                      className="text-[10px] uppercase tracking-wider bg-success-light/30 text-success hover:bg-success-light/60 font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] transition-colors border border-success/20 shadow-xs"
                      title="Approve all external experts and auto-assign number wise priority"
                     aria-label="Approve all external experts and auto-assign number wise priority">
                      <CheckCircle className="w-3 h-3"/> Approve All (#1 to #{experts.length})
                    </button>
                  )}
                  <button 
                    type="button" 
                    onClick={handleAddExpert} 
                    disabled={experts.length >= 5}
                    className="text-[10px] uppercase tracking-wider bg-primary-light text-primary font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus className="w-3 h-3"/> Add Manual
                  </button>
                  <div className="relative" ref={presentedDropdownRef}>
                    <button 
                      type="button" 
                      onClick={() => {
                        const next = !presentedDropdownOpen;
                        setPresentedDropdownOpen(next);
                        setSearchPresentedQuery("");
                        if (next && presentedExpertsList.length === 0) {
                          setLoadingPresented(true);
                          fetchPresentedExperts().finally(() => setLoadingPresented(false));
                        }
                      }}
                      className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                        presentedDropdownOpen
                          ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                          : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                      }`}
                      title="Select already presented external expert by Name, Specialization, or Email"
                    >
                      <Users className="w-3 h-3" />
                      <span>Select Presented Expert{presentedExpertsList.length > 0 ? ` (${presentedExpertsList.length})` : ""}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${presentedDropdownOpen ? "rotate-180" : ""}`} />
                    </button>

                    {/* Searchable Dropdown */}
                    {presentedDropdownOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        {/* Search Box */}
                        <div className="p-2.5 border-b border-border bg-surface-hover/50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={searchPresentedQuery}
                              onChange={(e) => setSearchPresentedQuery(e.target.value)}
                              placeholder="Search by name, email, specialization..."
                              className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                            <span>Click an expert to select &amp; add</span>
                            <span className="font-bold text-foreground">
                              {experts.length}/5 slots
                            </span>
                          </div>
                        </div>

                        {/* Scrollable Experts List */}
                        <div className="max-h-64 overflow-y-auto divide-y divide-border/60">
                          {loadingPresented ? (
                            <div className="py-8 text-center text-xs text-muted flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                              Loading external experts...
                            </div>
                          ) : presentedExpertsList.length === 0 ? (
                            <div className="p-4 text-center text-xs text-muted">
                              No presented external experts recorded yet.
                            </div>
                          ) : (
                            (() => {
                              const q = searchPresentedQuery.trim().toLowerCase();
                              const filtered = presentedExpertsList.filter((pe: any) => {
                                if (!q) return true;
                                return (
                                  (pe.name || "").toLowerCase().includes(q) ||
                                  (pe.email || "").toLowerCase().includes(q) ||
                                  (pe.specialization || "").toLowerCase().includes(q) ||
                                  (pe.designation || "").toLowerCase().includes(q) ||
                                  (pe.affiliation || "").toLowerCase().includes(q)
                                );
                              });

                              if (filtered.length === 0) {
                                return (
                                  <div className="p-4 text-center text-xs text-muted">
                                    No experts match &quot;{searchPresentedQuery}&quot;
                                  </div>
                                );
                              }

                              return filtered.map((pe: any, idx: number) => {
                                const isAlreadyAdded = experts.some(e => 
                                  (e.email && pe.email && e.email.trim().toLowerCase() === pe.email.trim().toLowerCase()) ||
                                  (e.name && pe.name && e.name.trim().toLowerCase() === pe.name.trim().toLowerCase())
                                );
                                  const liveExp = experts.find(e => 
                                    (e.email && pe.email && e.email.trim().toLowerCase() === pe.email.trim().toLowerCase()) ||
                                    (e.name && pe.name && e.name.trim().toLowerCase() === pe.name.trim().toLowerCase())
                                  );
                                  const effectiveSpec = liveExp?.specialization?.trim() || pe.specialization;

                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    disabled={isAlreadyAdded}
                                    onClick={() => {
                                      handleAddPresentedExpertToList({ ...pe, specialization: effectiveSpec || pe.specialization });
                                      if (experts.length + 1 >= 5) {
                                        setPresentedDropdownOpen(false);
                                      }
                                    }}
                                    className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                      isAlreadyAdded ? "bg-surface-hover/40 opacity-60 cursor-not-allowed" : ""
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                        {pe.name}
                                      </div>
                                      {effectiveSpec ? (
                                        <div className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1 break-words font-medium">
                                          {effectiveSpec}
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-muted italic mt-0.5">
                                          No specialization listed
                                        </div>
                                      )}
                                    </div>

                                    <div className="shrink-0 mt-0.5">
                                      {isAlreadyAdded ? (
                                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                          <Check className="w-3 h-3" /> Added
                                        </span>
                                      ) : experts.length >= 5 ? (
                                        <span className="text-[10px] font-medium text-muted bg-surface-hover px-1.5 py-0.5 rounded">
                                          Full (5/5)
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                          + Add
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              });
                            })()
                          )}
                        </div>

                        {/* Footer */}
                        <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                          <span className="text-[10px] text-muted">
                            {presentedExpertsList.length} presented experts available
                          </span>
                          <button
                            type="button"
                            onClick={() => setPresentedDropdownOpen(false)}
                            className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <button 
                    type="button" 
                    onClick={() => handleOpenImportModal('expert')}
                    className="text-[10px] uppercase tracking-wider bg-surface text-foreground font-bold flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-border hover:bg-surface-hover shadow-2xs transition-colors"
                    title="Import external experts list from another scholar"
                  >
                    <Copy className="w-3 h-3"/> Import from Scholar
                  </button>
                </div>
              </div>

              {/* Live Number-Wise Order Summary for Experts */}
              {experts.some(e => e.priority) && (
                <div className="w-full bg-amber-50/70 border border-amber-200 rounded-[5px] p-2 flex items-center gap-2 text-xs text-amber-900 mb-3 flex-wrap shadow-xs">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-amber-800 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5 text-amber-600"/> VC Selected (Number-Wise):
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[...experts]
                      .filter(e => e.priority)
                      .sort((a, b) => Number(a.priority) - Number(b.priority))
                      .map((e, i) => (
                        <span key={i} className="inline-flex items-center gap-1 bg-white border border-amber-300 font-bold px-2 py-0.5 rounded text-[11px] shadow-xs">
                          <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px]">{e.priority}</span>
                          <span>{e.name || 'Unnamed'}</span>
                        </span>
                      ))}
                  </div>
                </div>
              )}
              
              {experts.length === 0 ? (
                <div className="text-xs text-muted italic text-center p-4 border border-dashed border-border rounded-[5px] bg-surface">
                  No experts added. Click &quot;+ Add Manual&quot; to add up to 5 experts.
                </div>
              ) : (
                <div className="space-y-3">
                  {experts.map((exp, idx) => (
                    <div key={idx} className="p-3.5 bg-surface border border-border rounded-[5px] space-y-2.5 relative shadow-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-border/60 flex-wrap gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {exp.priority ? (
                            <div className="flex items-center gap-1 bg-amber-500 text-white font-extrabold text-xs px-2.5 py-0.5 rounded-full shadow-xs">
                              <span>{exp.priority}</span>
                              <span className="text-[10px] font-semibold opacity-95">VC Priority</span>
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-muted uppercase tracking-wider">
                              Expert #{idx + 1}
                            </span>
                          )}
                          {exp.isApproved ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-[4px] bg-success-light/40 text-success border border-success/30">
                              <CheckCircle className="w-3 h-3" /> Approved by VC
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-muted bg-surface px-2 py-0.5 rounded-[4px] border border-border">
                              Pending VC Selection
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {/* In-Card Select Presented Expert Dropdown */}
                          <div className="relative" ref={cardDropdownOpenIdx === idx ? activeCardDropdownRef : undefined}>
                            <button
                              type="button"
                              onClick={() => {
                                if (cardDropdownOpenIdx === idx) {
                                  setCardDropdownOpenIdx(null);
                                } else {
                                  setCardDropdownOpenIdx(idx);
                                  setCardSearchQuery("");
                                  fetchPresentedExperts();
                                }
                              }}
                              className={`text-[10px] uppercase tracking-wider font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border shadow-2xs transition-all cursor-pointer ${
                                cardDropdownOpenIdx === idx
                                  ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                                  : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300"
                              }`}
                              title="Select already presented external expert to autofill this card"
                            >
                              <Users className="w-3 h-3" />
                              <span>Select Presented Expert</span>
                              <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${cardDropdownOpenIdx === idx ? "rotate-180" : ""}`} />
                            </button>

                            {/* Dropdown Menu for this Card */}
                            {cardDropdownOpenIdx === idx && (
                              <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-surface rounded-xl shadow-2xl border border-border z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                {/* Search Box */}
                                <div className="p-2.5 border-b border-border bg-surface-hover/50">
                                  <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                      type="text"
                                      autoFocus
                                      value={cardSearchQuery}
                                      onChange={(e) => setCardSearchQuery(e.target.value)}
                                      placeholder="Search by name, email, specialization..."
                                      className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-lg text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
                                    />
                                  </div>
                                  <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted font-medium">
                                    <span>Select expert to autofill Card #{idx + 1}</span>
                                    <span className="font-bold text-foreground">
                                      {presentedExpertsList.length} available
                                    </span>
                                  </div>
                                </div>

                                {/* List */}
                                <div className="max-h-60 overflow-y-auto divide-y divide-border/60">
                                  {loadingPresented ? (
                                    <div className="py-8 text-center text-xs text-muted flex items-center justify-center gap-2">
                                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                      Loading external experts...
                                    </div>
                                  ) : presentedExpertsList.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-muted">
                                      No presented external experts recorded yet.
                                    </div>
                                  ) : (
                                    (() => {
                                      const q = cardSearchQuery.trim().toLowerCase();
                                      const filtered = presentedExpertsList.filter((pe: any) => {
                                        if (!q) return true;
                                        return (
                                          (pe.name || "").toLowerCase().includes(q) ||
                                          (pe.email || "").toLowerCase().includes(q) ||
                                          (pe.specialization || "").toLowerCase().includes(q) ||
                                          (pe.designation || "").toLowerCase().includes(q) ||
                                          (pe.affiliation || "").toLowerCase().includes(q)
                                        );
                                      });

                                      if (filtered.length === 0) {
                                        return (
                                          <div className="p-4 text-center text-xs text-muted">
                                            No experts match &quot;{cardSearchQuery}&quot;
                                          </div>
                                        );
                                      }

                                      return filtered.map((pe: any, pIdx: number) => {
                                        const isCurrentCardExpert = 
                                          (exp.email && pe.email && exp.email.trim().toLowerCase() === pe.email.trim().toLowerCase()) ||
                                          (exp.name && pe.name && exp.name.trim().toLowerCase() === pe.name.trim().toLowerCase());

                                        const liveExp = experts.find(e => 
                                          (e.email && pe.email && e.email.trim().toLowerCase() === pe.email.trim().toLowerCase()) ||
                                          (e.name && pe.name && e.name.trim().toLowerCase() === pe.name.trim().toLowerCase())
                                        );
                                        const effectiveSpec = liveExp?.specialization?.trim() || pe.specialization;
                                        return (
                                          <button
                                            key={pIdx}
                                            type="button"
                                            onClick={() => {
                                              handleAutofillExpert(idx, { ...pe, specialization: effectiveSpec || pe.specialization });
                                              setCardDropdownOpenIdx(null);
                                            }}
                                            className={`w-full text-left p-2.5 hover:bg-surface-hover transition-colors flex items-start justify-between gap-2.5 group cursor-pointer ${
                                              isCurrentCardExpert ? "bg-primary/5" : ""
                                            }`}
                                          >
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-bold text-foreground group-hover:text-primary">
                                                {pe.name}
                                              </div>
                                              {effectiveSpec ? (
                                                <div className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1 break-words font-medium">
                                                  {effectiveSpec}
                                                </div>
                                              ) : (
                                                <div className="text-[10px] text-muted italic mt-0.5">
                                                  No specialization listed
                                                </div>
                                              )}
                                            </div>

                                            <div className="shrink-0 mt-0.5">
                                              {isCurrentCardExpert ? (
                                                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                                  <Check className="w-3 h-3" /> Current
                                                </span>
                                              ) : (
                                                <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded group-hover:bg-primary group-hover:text-white transition-colors">
                                                  Select
                                                </span>
                                              )}
                                            </div>
                                          </button>
                                        );
                                      });
                                    })()
                                  )}
                                </div>

                                {/* Footer */}
                                <div className="p-2 border-t border-border bg-surface-hover/30 flex items-center justify-between">
                                  <span className="text-[10px] text-muted">
                                    Click an expert to fill this card
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setCardDropdownOpenIdx(null)}
                                    className="text-[11px] font-semibold text-foreground hover:bg-surface-hover px-2 py-0.5 rounded transition-colors cursor-pointer"
                                  >
                                    Close
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                          {isVC && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleSelectExpert(idx)}
                                className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-[5px] transition-all shadow-xs ${
                                  exp.isApproved
                                    ? "bg-success text-white hover:bg-success-hover"
                                    : "bg-surface hover:bg-primary-light/30 text-primary border border-primary/30"
                                }`}
                                title="Click to select/unselect (sets priority in sequence)"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                {exp.isApproved ? `Selected (${exp.priority || '1'})` : "Select & Approve"}
                              </button>

                              <div className="flex items-center gap-1 bg-background px-2 py-0.5 rounded-[5px] border border-border">
                                <span className="text-[10px] font-bold text-muted uppercase">Priority:</span>
                                <select
                                  value={exp.priority || ""}
                                  onChange={e => handleExpertPriority(idx, e.target.value)}
                                  className="text-xs font-bold bg-transparent text-foreground focus:outline-none cursor-pointer"
                                >
                                  <option value="">None</option>
                                  <option value="1">#1</option>
                                  <option value="2">#2</option>
                                  <option value="3">#3</option>
                                  <option value="4">#4</option>
                                  <option value="5">#5</option>
                                </select>
                              </div>
                            </>
                          )}

                          <button 
                            type="button" 
                            onClick={() => setListDeleteConfirm({ type: 'expert', index: idx })} 
                            className="p-1 text-danger/70 hover:text-danger hover:bg-danger-light/30 rounded transition-colors"
                            title="Remove Expert"
                          >
                            <Trash2 className="w-4 h-4"/>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Name *</label>
                          <input 
                            type="text" 
                            placeholder="Full Name" 
                            value={exp.name} 
                            onChange={e => handleUpdateExpert(idx, "name", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Email *</label>
                          <input 
                            type="email" 
                            placeholder="expert@email.com" 
                            value={exp.email} 
                            onChange={e => handleUpdateExpert(idx, "email", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Mobile</label>
                          <input 
                            type="tel" 
                            placeholder="+91 98765 43210" 
                            value={exp.mobile || ""} 
                            onChange={e => handleUpdateExpert(idx, "mobile", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Designation</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Professor / Scientist" 
                            value={exp.designation || ""} 
                            onChange={e => handleUpdateExpert(idx, "designation", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Specialization</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Machine Learning, VLSI" 
                            value={exp.specialization || ""} 
                            onChange={e => handleUpdateExpert(idx, "specialization", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-0.5">Affiliation</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Department / Institution Name" 
                            value={exp.affiliation || ""} 
                            onChange={e => handleUpdateExpert(idx, "affiliation", e.target.value)} 
                            className="w-full px-2.5 py-1.5 border border-border bg-background rounded-[5px] text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30" 
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          </>
          )}
          
          <div className="flex justify-end pt-4 border-t border-border mt-4">
            <button 
              type="submit" 
              disabled={submitting} 
              className="px-6 py-2.5 bg-primary text-white text-sm font-semibold rounded-[5px] shadow-sm hover:bg-primary-hover transition-all disabled:opacity-50 flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4"/> {submitting ? 'Saving...' : 'Save Presentation Data'}
            </button>
          </div>
        </form>
      )}

      {/* Presentations List (View Only) */}
      {!formOpen && (
        <div className="space-y-6">
          {presentations.length === 0 ? (
            <div className="text-sm text-muted italic p-8 border border-dashed rounded-[5px] border-border text-center bg-surface">
              No presentations recorded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {presentations.map(p => {
                let parsedExperts: any[] = []; 
                try { parsedExperts = JSON.parse(p.externalExperts || "[]"); } catch {}
                let parsedNominees: any[] = []; 
                try { parsedNominees = JSON.parse(p.researchNominees || "[]"); } catch {}
                let parsedArticles: ArticleDoc[] = []; 
                try { parsedArticles = JSON.parse(p.researchArticles || "[]"); } catch {}
                let parsedConfs: ConferenceDoc[] = []; 
                try { parsedConfs = JSON.parse(p.conferencePresentations || "[]"); } catch {}

                const isPendingVc = isSrc && p.nomineesStatus === 'PENDING';
                
                return (
                  <div key={p.id} className="p-4 sm:p-6 rounded-[5px] border border-border bg-surface shadow-sm hover:shadow-md transition-shadow flex flex-col gap-5 w-full">
                    {/* Header */}
                    <div className="flex flex-col gap-3">
                      {/* Top Action Row: Badges on left, buttons horizontally on right */}
                      <div className="flex justify-between items-center gap-4 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isPendingVc ? (
                            <span className="px-3 py-1 rounded-[5px] text-xs font-bold uppercase tracking-wider bg-warning-light/30 text-warning">
                              Pending VC Approval
                            </span>
                          ) : (
                            <span className={`px-3 py-1 rounded-[5px] text-xs font-bold uppercase tracking-wider ${
                              ['PASS', 'APPROVED'].includes((p.result || '').toUpperCase()) 
                                ? 'bg-success-light/30 text-success' 
                                : ['FAIL', 'ABSENT', 'NOT APPROVED', 'NOT_APPROVED'].includes((p.result || '').toUpperCase()) 
                                ? 'bg-danger-light/30 text-danger' 
                                : ['MODIFICATION', 'REPEAT'].includes((p.result || '').toUpperCase()) 
                                ? 'bg-warning-light/30 text-warning' 
                                : 'bg-surface-hover text-foreground'
                            }`}>
                              {p.result || "PENDING RESULT"}
                            </span>
                          )}
                          
                          {!isPendingVc && p.verificationStatus === 'VERIFIED_RDC' ? (
                            <div className="flex items-center gap-1.5 text-success font-bold bg-success-light/30 px-3 py-1 rounded-[5px] text-xs uppercase tracking-wider">
                              <CheckCircle className="w-3.5 h-3.5" /> APPROVED BY RDC
                            </div>
                          ) : !isPendingVc ? (
                            <div className="flex items-center gap-1.5 text-primary bg-primary-light/30 px-3 py-1 rounded-[5px] font-bold uppercase tracking-wider text-xs">
                              Pending RDC Approval
                            </div>
                          ) : null}
                        </div>
                        
                        {/* Action Buttons: Always in a single horizontal row (Hidden for Scholars/Students) */}
                        {!isScholar && (
                          <div className="flex items-center gap-2.5 shrink-0 whitespace-nowrap ml-auto">
                            <button 
                              onClick={() => handleEditClick(p)} 
                              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 bg-surface hover:bg-surface-hover text-foreground rounded-[5px] border border-border transition-colors shadow-sm whitespace-nowrap"
                            >
                              <Edit className="w-3.5 h-3.5"/> View &amp; Edit
                            </button>
                            
                            {isCoordinator && (
                              <button 
                                onClick={() => confirmDelete(p.id)} 
                                className="text-xs px-4 py-2 bg-danger text-white font-bold rounded-[5px] shadow-sm hover:bg-danger/90 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <Trash2 className="w-4 h-4" /> Delete
                              </button>
                            )}
                            
                            {isRdcMember && p.verificationStatus !== 'VERIFIED_RDC' && !isPendingVc && (
                              <button 
                                onClick={() => confirmApprove(p.id)} 
                                className="text-xs px-4 py-2 bg-success text-white font-bold rounded-[5px] shadow-sm hover:bg-success-hover flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <CheckCircle className="w-4 h-4"/> Approve
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Presentation Metadata: Research Title (DRC Research Plan Approval only), Date, Remarks */}
                      <div className="flex flex-col gap-3">
                        {type === 'DRC' && p.researchTitle && (
                          <ResearchTitleCard title={p.researchTitle} />
                        )}
                        <div className="flex flex-wrap gap-x-6 gap-y-2">
                          {p.presentationDate && (
                            <p className="text-sm text-muted font-medium flex items-center gap-1.5">
                              <Calendar className="w-4 h-4"/> Date: 
                              <span className="text-foreground font-bold">{p.presentationDate} {p.presentationTime && `at ${p.presentationTime}`}</span>
                            </p>
                          )}
                          {p.remarks && (
                            <p className="text-sm text-muted font-medium flex items-center gap-1.5">
                              <MessageSquare className="w-4 h-4"/> Remarks: 
                              <span className="text-foreground italic">{p.remarks}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Content Section: Row-wise for DRC & SRC Presentations */}
                    {isDrc ? (
                      <div className="flex flex-col gap-5 mt-4 pt-4 border-t border-border">
                        {/* 1. Submitted Documents (Full Width Row) */}
                        <div className="p-5 bg-background border border-border rounded-[5px] shadow-sm">
                          <div>
                            <h5 className="text-xs font-bold text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
                              <FileText className="w-4 h-4"/> Submitted Documents
                            </h5>

                            <div className="flex flex-col gap-3 text-sm">
                              {/* Thesis Document (if DRC_THESIS) */}
                              {type === 'DRC_THESIS' && (
                                <div className="flex items-center justify-between pb-3 border-b border-border">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                      <FileText className="w-4 h-4"/>
                                    </div>
                                    <span className="font-semibold text-foreground">Thesis Document</span>
                                  </div>
                                  {p.thesisUrl ? (
                                    <div className="flex items-center gap-1.5">
                                      <a href={p.thesisUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                        View PDF <ArrowRight className="w-3 h-3"/>
                                      </a>
                                      <a href={p.thesisUrl} download="thesis_document.pdf" className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" title="Download Thesis Document">
                                        <Download className="w-3.5 h-3.5"/>
                                      </a>
                                      {!isScholar && (
                                        <button type="button" onClick={() => triggerDirectUpload(p.id, "thesis")} className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs" title="Reupload Thesis">
                                          <Upload className="w-3.5 h-3.5"/>
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    !isScholar ? (
                                      <button type="button" onClick={() => triggerDirectUpload(p.id, "thesis")} className="px-2 py-0.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[4px] flex items-center gap-1 shadow-2xs transition-colors">
                                        <Upload className="w-3 h-3"/> Upload
                                      </button>
                                    ) : (
                                      <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                    )
                                  )}
                                </div>
                              )}

                              {/* Synopsis */}
                              <div className="flex items-center justify-between pb-3 border-b border-border">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                    <FileText className="w-4 h-4"/>
                                  </div>
                                  <span className="font-semibold text-foreground">Synopsis</span>
                                </div>
                                {p.synopsisUrl ? (
                                  <div className="flex items-center gap-1.5">
                                    <a href={p.synopsisUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                      View PDF <ArrowRight className="w-3 h-3"/>
                                    </a>
                                    <a href={p.synopsisUrl} download="synopsis.pdf" className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" title="Download Synopsis" aria-label="Download Synopsis">
                                      <Download className="w-3.5 h-3.5"/>
                                    </a>
                                    {!isScholar && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => triggerDirectUpload(p.id, "synopsis")}
                                          className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                          title="Reupload Synopsis"
                                        >
                                          <Upload className="w-3.5 h-3.5"/>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => confirmDirectDeleteDocument(p.id, "synopsis", 0, "Synopsis Document")}
                                          className="p-1 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                          title="Delete Synopsis"
                                        >
                                          <Trash2 className="w-3.5 h-3.5"/>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  !isScholar ? (
                                    <button
                                      type="button"
                                      onClick={() => triggerDirectUpload(p.id, "synopsis")}
                                      className="px-2 py-0.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[4px] flex items-center gap-1 shadow-2xs transition-colors"
                                    >
                                      <Upload className="w-3 h-3"/> Upload
                                    </button>
                                  ) : (
                                    <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                  )
                                )}
                              </div>

                              {/* MOM Document */}
                              <div className="flex items-center justify-between pb-3 border-b border-border">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                    <FileText className="w-4 h-4"/>
                                  </div>
                                  <span className="font-semibold text-foreground">MOM Document</span>
                                </div>
                                {p.momUrl ? (
                                  <div className="flex items-center gap-1.5">
                                    <a href={p.momUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                      View PDF <ArrowRight className="w-3 h-3"/>
                                    </a>
                                    <a href={p.momUrl} download="mom_document.pdf" className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" title="Download MOM Document" aria-label="Download MOM Document">
                                      <Download className="w-3.5 h-3.5"/>
                                    </a>
                                    {!isScholar && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => triggerDirectUpload(p.id, "mom")}
                                          className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                          title="Reupload MOM Document"
                                        >
                                          <Upload className="w-3.5 h-3.5"/>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => confirmDirectDeleteDocument(p.id, "mom", 0, "MOM Document")}
                                          className="p-1 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                          title="Delete MOM Document"
                                        >
                                          <Trash2 className="w-3.5 h-3.5"/>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  !isScholar ? (
                                    <button
                                      type="button"
                                      onClick={() => triggerDirectUpload(p.id, "mom")}
                                      className="px-2 py-0.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[4px] flex items-center gap-1 shadow-2xs transition-colors"
                                    >
                                      <Upload className="w-3 h-3"/> Upload
                                    </button>
                                  ) : (
                                    <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                  )
                                )}
                              </div>

                              {/* Other Docs */}
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                    <FileText className="w-4 h-4"/>
                                  </div>
                                  <span className="font-semibold text-foreground">Other Docs</span>
                                </div>
                                {p.documentsUrl ? (
                                  <div className="flex items-center gap-2">
                                    <a href={p.documentsUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                      View PDF <ArrowRight className="w-3 h-3"/>
                                    </a>
                                    <a href={p.documentsUrl} download="other_documents.pdf" className="text-emerald-600 hover:text-emerald-700 font-bold text-xs hover:underline flex items-center gap-1">
                                      <Download className="w-3 h-3"/>
                                    </a>
                                  </div>
                                ) : (
                                  <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Full-width row-wise layout for SRC Presentation & SRC Thesis Submission */
                      <div className="flex flex-col gap-5 mt-4 pt-4 border-t border-border">
                        {/* Left: Documents */}
                        <div className="p-5 bg-background border border-border rounded-[5px] shadow-sm">
                          <h5 className="text-xs font-bold text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
                            <FileText className="w-4 h-4"/> Submitted Documents
                          </h5>

                          <div className="flex flex-col gap-4 text-sm">
                            {/* ===== THESIS DOCUMENT SUITE (DRC & SRC) ===== */}
                            {isThesis ? (
                              <>
                                {/* 1. Thesis Document Banner */}
                                <div className="p-4 rounded-[6px] border border-border bg-gradient-to-r from-blue-50/70 via-slate-50 to-background flex items-center justify-between flex-wrap gap-3 shadow-2xs">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-[6px] bg-primary text-white flex items-center justify-center shadow-xs shrink-0">
                                      <FileText className="w-5 h-5"/>
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-bold text-foreground">Thesis Document</span>
                                        <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-amber-100 text-amber-800 border border-amber-300 uppercase shadow-2xs">
                                          Required
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted font-medium mt-0.5">Draft thesis document submitted for defense & evaluation</p>
                                    </div>
                                  </div>
                                  {(p.thesisUrl || p.momUrl) ? (
                                    <div className="flex items-center gap-2 shrink-0">
                                      <a 
                                        href={p.thesisUrl || p.momUrl} 
                                        target="_blank" 
                                        rel="noreferrer" 
                                        className="px-3.5 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[5px] flex items-center gap-1.5 shadow-xs transition-all"
                                      >
                                        <Eye className="w-3.5 h-3.5"/> View Thesis
                                      </a>
                                      <a 
                                        href={p.thesisUrl || p.momUrl} 
                                        download="thesis_draft.pdf" 
                                        className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-[5px] flex items-center justify-center transition-all shadow-2xs"
                                        title="Download Thesis"
                                       aria-label="Download Thesis">
                                        <Download className="w-3.5 h-3.5"/>
                                      </a>
                                      {!isScholar && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => triggerDirectUpload(p.id, "thesis")}
                                            className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold rounded-[5px] flex items-center justify-center transition-all shadow-2xs"
                                            title="Reupload Thesis Document"
                                          >
                                            <Upload className="w-3.5 h-3.5"/>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => confirmDirectDeleteDocument(p.id, "thesis", 0, "Thesis Document")}
                                            className="p-1.5 bg-danger-light/30 hover:bg-danger text-danger hover:text-white border border-danger/30 text-xs font-bold rounded-[5px] flex items-center justify-center transition-all shadow-2xs"
                                            title="Delete Thesis Document"
                                          >
                                            <Trash2 className="w-3.5 h-3.5"/>
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-xs text-muted font-medium italic bg-surface px-3 py-1.5 rounded-[5px] border border-border">
                                        Not Uploaded
                                      </span>
                                      {!isScholar && (
                                        <button
                                          type="button"
                                          onClick={() => triggerDirectUpload(p.id, "thesis")}
                                          className="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[5px] flex items-center gap-1.5 shadow-xs transition-all"
                                        >
                                          <Upload className="w-3.5 h-3.5"/> Upload Thesis
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* 2. Research Articles (Table - Row & Column Wise) */}
                                <div className="p-4 rounded-[6px] border border-border bg-surface shadow-2xs">
                                  <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-border flex-wrap gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-7 h-7 rounded-[5px] bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                                        <FileText className="w-3.5 h-3.5"/>
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-extrabold text-foreground uppercase tracking-wider">Research Articles</span>
                                          <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-amber-100 text-amber-800 border border-amber-300 uppercase shadow-2xs">
                                            Min. 3 Required
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-muted font-medium">Published papers submitted for thesis review</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold px-3 py-1 rounded-[5px] bg-background border border-border text-foreground shadow-2xs">
                                        <strong className={parsedArticles.length >= 3 ? "text-emerald-600 font-extrabold" : "text-amber-600 font-extrabold"}>
                                          {parsedArticles.length}
                                        </strong> / 5 Uploaded
                                      </span>
                                      {parsedArticles.length < 5 && !isScholar && (
                                        <button
                                          type="button"
                                          onClick={() => triggerDirectUpload(p.id, "article", parsedArticles.length)}
                                          className="text-xs font-bold px-2.5 py-1 rounded-[5px] bg-primary text-white hover:bg-primary-hover shadow-2xs flex items-center gap-1 transition-colors"
                                          title="Upload new research article"
                                        >
                                          <Plus className="w-3.5 h-3.5" /> Upload Article
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {parsedArticles.length > 0 ? (
                                    <div className="border border-border rounded-[5px] overflow-hidden bg-background shadow-xs w-full">
                                      <div className="overflow-x-auto w-full">
                                        <table className="w-full text-xs text-left border-collapse min-w-[460px]">
                                          <thead className="bg-surface text-muted uppercase font-bold text-[10px] border-b border-border">
                                            <tr>
                                              <th className="py-2.5 px-3 text-center w-12">#</th>
                                              <th className="py-2.5 px-3 font-bold">File Name</th>
                                              <th className="py-2.5 px-3 text-right w-44">Actions</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border">
                                            {parsedArticles.map((art, i) => (
                                              <tr key={i} className="hover:bg-surface-hover/50 transition-colors">
                                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                  <span className="w-5 h-5 mx-auto rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px] border border-primary/20">
                                                    #{i + 1}
                                                  </span>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded bg-primary-light/30 text-primary flex items-center justify-center shrink-0">
                                                      <FileText className="w-3.5 h-3.5"/>
                                                    </div>
                                                    <a
                                                      href={art.url}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      onMouseEnter={(e) => showTooltip(e, art.name)}
                                                      onMouseLeave={hideTooltip}
                                                      className="truncate font-semibold text-foreground hover:text-primary hover:underline transition-colors cursor-pointer"
                                                    >
                                                      {art.name || `Research Article ${i + 1}`}
                                                    </a>
                                                  </div>
                                                </td>

                                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                                  <div className="flex items-center justify-end gap-1.5">
                                                    <a 
                                                      href={art.url} 
                                                      target="_blank" 
                                                      rel="noreferrer" 
                                                      className="py-1 px-2 bg-surface hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-[4px] border border-border flex items-center gap-1 shadow-2xs transition-colors"
                                                      title="View Article"
                                                     aria-label="View Article">
                                                      <Eye className="w-3.5 h-3.5"/> View
                                                    </a>
                                                    <a 
                                                      href={art.url} 
                                                      download={art.name || `Article_${i+1}.pdf`} 
                                                      className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" 
                                                      title="Download Article"
                                                     aria-label="Download Article">
                                                      <Download className="w-3.5 h-3.5"/>
                                                    </a>
                                                    {!isScholar && (
                                                      <>
                                                        <button
                                                          type="button"
                                                          onClick={() => triggerDirectUpload(p.id, "article", i)}
                                                          className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                                          title="Reupload Article"
                                                        >
                                                          <Upload className="w-3.5 h-3.5"/>
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={() => confirmDirectDeleteDocument(p.id, "article", i, `Research Article #${i + 1} (${art.name})`)}
                                                          className="p-1.5 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                                          title="Delete Article"
                                                        >
                                                          <Trash2 className="w-3.5 h-3.5"/>
                                                        </button>
                                                      </>
                                                    )}
                                                  </div>
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-muted italic p-4 border border-dashed border-border rounded-[5px] bg-background text-center">
                                      No research articles uploaded
                                    </div>
                                  )}
                                </div>

                                {/* 3. Conference Presentations (Table - Row & Column Wise) */}
                                <div className="p-4 rounded-[6px] border border-border bg-surface shadow-2xs">
                                  <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-border flex-wrap gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-7 h-7 rounded-[5px] bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                                        <MonitorPlay className="w-3.5 h-3.5"/>
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-extrabold text-foreground uppercase tracking-wider">Conference Presentations</span>
                                          <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-amber-100 text-amber-800 border border-amber-300 uppercase shadow-2xs">
                                            Min. 2 Required
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-muted font-medium">Papers presented in national/international conferences</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold px-3 py-1 rounded-[5px] bg-background border border-border text-foreground shadow-2xs">
                                        <strong className={parsedConfs.length >= 2 ? "text-emerald-600 font-extrabold" : "text-amber-600 font-extrabold"}>
                                          {parsedConfs.length}
                                        </strong> / 4 Uploaded
                                      </span>
                                      {parsedConfs.length < 4 && !isScholar && (
                                        <button
                                          type="button"
                                          onClick={() => triggerDirectUpload(p.id, "conference", parsedConfs.length)}
                                          className="text-xs font-bold px-2.5 py-1 rounded-[5px] bg-primary text-white hover:bg-primary-hover shadow-2xs flex items-center gap-1 transition-colors"
                                          title="Upload new conference presentation"
                                        >
                                          <Plus className="w-3.5 h-3.5" /> Upload Presentation
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {parsedConfs.length > 0 ? (
                                    <div className="border border-border rounded-[5px] overflow-hidden bg-background shadow-xs w-full">
                                      <div className="overflow-x-auto w-full">
                                        <table className="w-full text-xs text-left border-collapse min-w-[460px]">
                                          <thead className="bg-surface text-muted uppercase font-bold text-[10px] border-b border-border">
                                            <tr>
                                              <th className="py-2.5 px-3 text-center w-12">#</th>
                                              <th className="py-2.5 px-3 font-bold">File Name</th>
                                              <th className="py-2.5 px-3 text-right w-44">Actions</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border">
                                            {parsedConfs.map((conf, i) => (
                                              <tr key={i} className="hover:bg-surface-hover/50 transition-colors">
                                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                  <span className="w-5 h-5 mx-auto rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px] border border-primary/20">
                                                    #{i + 1}
                                                  </span>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded bg-primary-light/30 text-primary flex items-center justify-center shrink-0">
                                                      <MonitorPlay className="w-3.5 h-3.5"/>
                                                    </div>
                                                    <a
                                                      href={conf.url}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      onMouseEnter={(e) => showTooltip(e, conf.name)}
                                                      onMouseLeave={hideTooltip}
                                                      className="truncate font-semibold text-foreground hover:text-primary hover:underline transition-colors cursor-pointer"
                                                    >
                                                      {conf.name || `Conference Presentation ${i + 1}`}
                                                    </a>
                                                  </div>
                                                </td>

                                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                                  <div className="flex items-center justify-end gap-1.5">
                                                    <a 
                                                      href={conf.url} 
                                                      target="_blank" 
                                                      rel="noreferrer" 
                                                      className="py-1 px-2 bg-surface hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-[4px] border border-border flex items-center gap-1 shadow-2xs transition-colors"
                                                      title="View Presentation"
                                                     aria-label="View Presentation">
                                                      <Eye className="w-3.5 h-3.5"/> View
                                                    </a>
                                                    <a 
                                                      href={conf.url} 
                                                      download={conf.name || `Conference_${i+1}.pdf`} 
                                                      className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" 
                                                      title="Download Presentation"
                                                     aria-label="Download Presentation">
                                                      <Download className="w-3.5 h-3.5"/>
                                                    </a>
                                                    {!isScholar && (
                                                      <>
                                                        <button
                                                          type="button"
                                                          onClick={() => triggerDirectUpload(p.id, "conference", i)}
                                                          className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                                          title="Reupload Presentation"
                                                        >
                                                          <Upload className="w-3.5 h-3.5"/>
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={() => confirmDirectDeleteDocument(p.id, "conference", i, `Conference Presentation #${i + 1} (${conf.name})`)}
                                                          className="p-1.5 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                                          title="Delete Presentation"
                                                        >
                                                          <Trash2 className="w-3.5 h-3.5"/>
                                                        </button>
                                                      </>
                                                    )}
                                                  </div>
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-muted italic p-4 border border-dashed border-border rounded-[5px] bg-background text-center">
                                      No conference presentations uploaded
                                    </div>
                                  )}
                                </div>

                                {/* 4. Supporting Documents (Table - Row & Column Wise) */}
                                <div className="p-4 rounded-[6px] border border-border bg-surface shadow-2xs">
                                  <div className="flex items-center gap-2.5 mb-3.5 pb-2.5 border-b border-border">
                                    <div className="w-7 h-7 rounded-[5px] bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                                      <ClipboardList className="w-3.5 h-3.5"/>
                                    </div>
                                    <div>
                                      <span className="text-xs font-extrabold text-foreground uppercase tracking-wider">Supporting Documents</span>
                                      <p className="text-[11px] text-muted font-medium">Synopsis and additional certificates</p>
                                    </div>
                                  </div>

                                  <div className="border border-border rounded-[5px] overflow-hidden bg-background shadow-xs w-full">
                                    <div className="overflow-x-auto w-full">
                                      <table className="w-full text-xs text-left border-collapse min-w-[480px]">
                                        <thead className="bg-surface text-muted uppercase font-bold text-[10px] border-b border-border">
                                          <tr>
                                            <th className="py-2.5 px-3 text-center w-12">#</th>
                                            <th className="py-2.5 px-3 font-bold w-48">Document</th>
                                            <th className="py-2.5 px-3 font-bold">Description</th>
                                            <th className="py-2.5 px-3 text-right w-44">Actions</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border">
                                          {/* Synopsis */}
                                          <tr className="hover:bg-surface-hover/50 transition-colors">
                                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                              <span className="w-5 h-5 mx-auto rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px] border border-primary/20">
                                                #1
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-3 font-bold text-foreground whitespace-nowrap">
                                              Synopsis Document
                                            </td>
                                            <td className="py-2.5 px-3 text-muted">
                                              Approved research synopsis
                                            </td>

                                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                              {p.synopsisUrl ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                  <a href={p.synopsisUrl} target="_blank" rel="noreferrer" className="py-1 px-2 bg-surface hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-[4px] border border-border flex items-center gap-1 shadow-2xs transition-colors" title="View Synopsis" aria-label="View Synopsis">
                                                    <Eye className="w-3.5 h-3.5"/> View
                                                  </a>
                                                  <a href={p.synopsisUrl} download="synopsis.pdf" className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" title="Download" aria-label="Download">
                                                    <Download className="w-3.5 h-3.5"/>
                                                  </a>
                                                  {!isScholar && (
                                                    <>
                                                      <button
                                                        type="button"
                                                        onClick={() => triggerDirectUpload(p.id, "synopsis")}
                                                        className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                                        title="Reupload Synopsis"
                                                      >
                                                        <Upload className="w-3.5 h-3.5"/>
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => confirmDirectDeleteDocument(p.id, "synopsis", 0, "Synopsis Document")}
                                                        className="p-1.5 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                                        title="Delete Synopsis"
                                                      >
                                                        <Trash2 className="w-3.5 h-3.5"/>
                                                      </button>
                                                    </>
                                                  )}
                                                </div>
                                              ) : (
                                                !isScholar ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => triggerDirectUpload(p.id, "synopsis")}
                                                    className="px-2.5 py-1 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[4px] flex items-center gap-1 shadow-2xs transition-colors"
                                                  >
                                                    <Upload className="w-3.5 h-3.5"/> Upload
                                                  </button>
                                                ) : (
                                                  <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                                )
                                              )}
                                            </td>
                                          </tr>

                                          {/* Other Docs */}
                                          <tr className="hover:bg-surface-hover/50 transition-colors">
                                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                              <span className="w-5 h-5 mx-auto rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px] border border-primary/20">
                                                #2
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-3 font-bold text-foreground whitespace-nowrap">
                                              Other Documents
                                            </td>
                                            <td className="py-2.5 px-3 text-muted">
                                              Certificates & supporting docs
                                            </td>

                                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                              {p.documentsUrl ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                  <a href={p.documentsUrl} target="_blank" rel="noreferrer" className="py-1 px-2 bg-surface hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-[4px] border border-border flex items-center gap-1 shadow-2xs transition-colors" title="View Other Documents" aria-label="View Other Documents">
                                                    <Eye className="w-3.5 h-3.5"/> View
                                                  </a>
                                                  <a href={p.documentsUrl} download="other_documents.pdf" className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-[4px] border border-emerald-200 flex items-center justify-center transition-colors shadow-2xs" title="Download" aria-label="Download">
                                                    <Download className="w-3.5 h-3.5"/>
                                                  </a>
                                                  {!isScholar && (
                                                    <>
                                                      <button
                                                        type="button"
                                                        onClick={() => triggerDirectUpload(p.id, "documents")}
                                                        className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-[4px] border border-amber-200 flex items-center justify-center transition-colors shadow-2xs"
                                                        title="Reupload Other Documents"
                                                      >
                                                        <Upload className="w-3.5 h-3.5"/>
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => confirmDirectDeleteDocument(p.id, "documents", 0, "Other Documents")}
                                                        className="p-1.5 bg-danger-light/30 hover:bg-danger text-danger hover:text-white text-xs font-bold rounded-[4px] border border-danger/30 flex items-center justify-center transition-colors shadow-2xs"
                                                        title="Delete Other Documents"
                                                      >
                                                        <Trash2 className="w-3.5 h-3.5"/>
                                                      </button>
                                                    </>
                                                  )}
                                                </div>
                                              ) : (
                                                !isScholar ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => triggerDirectUpload(p.id, "documents")}
                                                    className="px-2.5 py-1 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-[4px] flex items-center gap-1 shadow-2xs transition-colors"
                                                  >
                                                    <Upload className="w-3.5 h-3.5"/> Upload
                                                  </button>
                                                ) : (
                                                  <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                                )
                                              )}
                                            </td>
                                          </tr>
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                </div>
                              </>
                            ) : (
                              /* Standard presentation types (Synopsis, MOM, Other Docs) */
                              <>
                                {/* Synopsis */}
                                <div className="flex items-center justify-between pb-3 border-b border-border last:border-0 last:pb-0">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                      <FileText className="w-4 h-4"/>
                                    </div>
                                    <span className="font-semibold text-foreground">Synopsis</span>
                                  </div>
                                  {p.synopsisUrl ? (
                                    <div className="flex items-center gap-2">
                                      <a href={p.synopsisUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                        View PDF <ArrowRight className="w-3 h-3"/>
                                      </a>
                                      <a href={p.synopsisUrl} download="synopsis.pdf" className="text-emerald-600 hover:text-emerald-700 font-bold text-xs hover:underline flex items-center gap-1">
                                        <Download className="w-3 h-3"/>
                                      </a>
                                    </div>
                                  ) : (
                                    <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                  )}
                                </div>

                                {/* MOM Document */}
                                <div className="flex items-center justify-between pb-3 border-b border-border last:border-0 last:pb-0">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                      <FileText className="w-4 h-4"/>
                                    </div>
                                    <span className="font-semibold text-foreground">MOM Document</span>
                                  </div>
                                  {p.momUrl ? (
                                    <div className="flex items-center gap-2">
                                      <a href={p.momUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                        View PDF <ArrowRight className="w-3 h-3"/>
                                      </a>
                                      <a href={p.momUrl} download="mom_document.pdf" className="text-emerald-600 hover:text-emerald-700 font-bold text-xs hover:underline flex items-center gap-1">
                                        <Download className="w-3 h-3"/>
                                      </a>
                                    </div>
                                  ) : (
                                    <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                  )}
                                </div>

                                {/* Other Docs */}
                                <div className="flex items-center justify-between pb-3 border-b border-border last:border-0 last:pb-0">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-[5px] bg-primary-light/30 flex items-center justify-center text-primary">
                                      <FileText className="w-4 h-4"/>
                                    </div>
                                    <span className="font-semibold text-foreground">Other Docs</span>
                                  </div>
                                  {p.documentsUrl ? (
                                    <div className="flex items-center gap-2">
                                      <a href={p.documentsUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover font-bold text-xs hover:underline flex items-center gap-1">
                                        View PDF <ArrowRight className="w-3 h-3"/>
                                      </a>
                                      <a href={p.documentsUrl} download="other_documents.pdf" className="text-emerald-600 hover:text-emerald-700 font-bold text-xs hover:underline flex items-center gap-1">
                                        <Download className="w-3 h-3"/>
                                      </a>
                                    </div>
                                  ) : (
                                    <span className="text-muted font-medium italic text-xs">Not Uploaded</span>
                                  )}
                                </div>
                              </>
                            )}                          </div>
                        </div>
                        
                        {/* Right: Nominees & Experts Summary */}
                        <div className="p-5 bg-surface-hover rounded-[5px] border border-border space-y-6">
                          {(() => {
                            const vcs = [...parsedNominees.filter(n => n.nomineeType === 'VC Nominee')].sort((a, b) => {
                              if (a.priority && b.priority) return Number(a.priority) - Number(b.priority);
                              if (a.priority) return -1;
                              if (b.priority) return 1;
                              return 0;
                            });

                            const deans = [...parsedNominees.filter(n => n.nomineeType !== 'VC Nominee')].sort((a, b) => {
                              if (a.priority && b.priority) return Number(a.priority) - Number(b.priority);
                              if (a.priority) return -1;
                              if (b.priority) return 1;
                              return 0;
                            });

                            const sortedExperts = [...parsedExperts].sort((a, b) => {
                              if (a.priority && b.priority) return Number(a.priority) - Number(b.priority);
                              if (a.priority) return -1;
                              if (b.priority) return 1;
                              return 0;
                            });

                            return (
                              <>
                                {/* 1. VC Nominee */}
                                <div>
                                  <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                                    <h5 className="text-xs font-bold text-muted uppercase tracking-wider flex items-center gap-2">
                                      <Users className="w-4 h-4"/> VC Nominee
                                    </h5>
                                    {vcs.length > 0 && !isScholar && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAssignModal(p, vcs, 'vcNominee')}
                                        className="text-[11px] font-bold px-2.5 py-1 rounded-[5px] bg-primary text-white hover:bg-primary-hover shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                                        title="Assign this exact VC Nominee priority list to another scholar"
                                      >
                                        <UserPlus className="w-3.5 h-3.5" /> Assign to Another Scholar
                                      </button>
                                    )}
                                  </div>
                                  {renderNomineesTable(vcs, "No VC nominees recorded.", p)}
                                </div>

                                {/* 2. Dean Research Nominee */}
                                <div>
                                  <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                                    <h5 className="text-xs font-bold text-muted uppercase tracking-wider flex items-center gap-2">
                                      <Users className="w-4 h-4"/> Dean Research Nominee
                                    </h5>
                                    {deans.length > 0 && !isScholar && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAssignModal(p, deans, 'deanNominee')}
                                        className="text-[11px] font-bold px-2.5 py-1 rounded-[5px] bg-primary text-white hover:bg-primary-hover shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                                        title="Assign this exact Dean Research Nominee priority list to another scholar"
                                      >
                                        <UserPlus className="w-3.5 h-3.5" /> Assign to Another Scholar
                                      </button>
                                    )}
                                  </div>
                                  {renderNomineesTable(deans, "No Dean Research nominees recorded.", p)}
                                </div>

                                {/* 3. External Experts Table (Regular SRC) */}
                                {!isThesis && (
                                  <div>
                                    <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                                      <h5 className="text-xs font-bold text-success uppercase tracking-wider flex items-center gap-2">
                                        <CheckCircle className="w-4 h-4"/> External Experts (Assigned)
                                      </h5>
                                      {sortedExperts.length > 0 && !isScholar && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenAssignModal(p, sortedExperts, 'expert')}
                                          className="text-[11px] font-bold px-2.5 py-1 rounded-[5px] bg-primary text-white hover:bg-primary-hover shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                                          title="Assign this exact External Expert priority list to another scholar"
                                        >
                                          <UserPlus className="w-3.5 h-3.5" /> Assign to Another Scholar
                                        </button>
                                      )}
                                    </div>
                                    
                                    {sortedExperts.length > 0 ? (
                                      <div className="border border-border rounded-[5px] overflow-hidden bg-background shadow-xs w-full">
                                        <div className="overflow-x-auto w-full">
                                          <table className="w-full text-xs text-left border-collapse min-w-[700px]">
                                            <thead className="bg-surface text-muted uppercase font-bold text-[10px] border-b border-border">
                                              <tr>
                                                {!isScholar && <th className="py-2 px-3 text-center w-12">Select</th>}
                                                <th className="py-2 px-3 text-center w-16">Priority</th>
                                                <th className="py-2 px-3">Name</th>
                                                <th className="py-2 px-3">Email</th>
                                                <th className="py-2 px-3">Mobile</th>
                                                <th className="py-2 px-3">Designation</th>
                                                <th className="py-2 px-3">Specialization</th>
                                                <th className="py-2 px-3">Affiliation</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                              {sortedExperts.map((exp: any, idx: number) => {
                                                const isApproved = Boolean(exp.isApproved);
                                                return (
                                                  <tr key={idx} className="hover:bg-surface-hover/50 transition-colors">
                                                    {!isScholar && (
                                                      <td className="py-2 px-3 text-center">
                                                        {isVC ? (
                                                          <input
                                                            type="checkbox"
                                                            checked={isApproved}
                                                            onChange={() => handleDirectToggleExpert(p, exp)}
                                                            className="w-4 h-4 rounded border-border text-primary cursor-pointer accent-primary inline-block align-middle"
                                                            title="Click to toggle VC approval & priority"
                                                          />
                                                        ) : (
                                                          <input
                                                            type="checkbox"
                                                            checked={isApproved}
                                                            disabled
                                                            className="w-4 h-4 rounded border-border text-primary opacity-60 cursor-not-allowed inline-block align-middle"
                                                            title="Only VC, Admin, and Super Admin can check/uncheck"
                                                          />
                                                        )}
                                                      </td>
                                                    )}

                                                    <td className="py-2 px-3 text-center whitespace-nowrap">
                                                      {exp.priority ? (
                                                        <span className="w-5 h-5 mx-auto rounded-full bg-primary text-white font-extrabold flex items-center justify-center text-[10px] shadow-xs">
                                                          {exp.priority}
                                                        </span>
                                                      ) : (
                                                        <span className="text-muted font-bold">-</span>
                                                      )}
                                                    </td>

                                                    <td className="py-2 px-3 font-bold text-foreground max-w-[140px]">
                                                      <div 
                                                        onMouseEnter={(e) => showTooltip(e, exp.name)}
                                                        onMouseLeave={hideTooltip}
                                                        className="truncate"
                                                      >
                                                        {exp.name || '-'}
                                                      </div>
                                                    </td>

                                                    <td className="py-2 px-3 text-muted max-w-[160px]">
                                                      <div 
                                                        onMouseEnter={(e) => showTooltip(e, exp.email)}
                                                        onMouseLeave={hideTooltip}
                                                        className="truncate"
                                                      >
                                                        {exp.email || '-'}
                                                      </div>
                                                    </td>

                                                    <td className="py-2 px-3 text-muted whitespace-nowrap">
                                                      {exp.mobile || '-'}
                                                    </td>

                                                    <td className="py-2 px-3 text-muted max-w-[140px]">
                                                      <div 
                                                        onMouseEnter={(e) => showTooltip(e, exp.designation)}
                                                        onMouseLeave={hideTooltip}
                                                        className="truncate"
                                                      >
                                                        {exp.designation || '-'}
                                                      </div>
                                                    </td>

                                                    <td className="py-2 px-3 text-muted max-w-[150px]">
                                                      <div 
                                                        onMouseEnter={(e) => showTooltip(e, exp.specialization)}
                                                        onMouseLeave={hideTooltip}
                                                        className="truncate"
                                                      >
                                                        {exp.specialization || '-'}
                                                      </div>
                                                    </td>

                                                    <td className="py-2 px-3 text-muted max-w-[180px]">
                                                      <div 
                                                        onMouseEnter={(e) => showTooltip(e, exp.affiliation)}
                                                        onMouseLeave={hideTooltip}
                                                        className="truncate"
                                                      >
                                                        {exp.affiliation || '-'}
                                                      </div>
                                                    </td>
                                                  </tr>
                                                );
                                              })}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="text-sm text-warning bg-warning-light/30 italic p-3 rounded-[5px] border border-warning/20 text-center font-bold">
                                        {isPendingVc ? 'Awaiting VC Approval & Priority' : 'No experts assigned'}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Delete Modal */}
      {deleteModalId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface rounded-[5px] shadow-2xl w-full max-w-md p-6 border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-3 text-danger">
              <div className="p-2 bg-danger-light/30 rounded-full">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground">Delete Presentation</h3>
            </div>
            <p className="text-sm text-muted mb-6 pl-14">
              Are you sure you want to permanently delete this presentation record? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button 
                type="button" 
                onClick={() => setDeleteModalId(null)} 
                disabled={deleting} 
                className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-[5px] font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={executeDelete} 
                disabled={deleting} 
                className="px-5 py-2 bg-danger text-white rounded-[5px] font-semibold text-xs hover:bg-danger/90 transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Modal */}
      {approveModalId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface rounded-[5px] shadow-2xl w-full max-w-md p-6 border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-3 text-success">
              <div className="p-2 bg-success-light/30 rounded-full">
                <CheckCircle className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-foreground">Approve Presentation</h3>
            </div>
            <p className="text-sm text-muted mb-6 pl-14">
              Are you sure you want to approve this presentation by RDC? This will officially verify this milestone.
            </p>
            <div className="flex justify-end gap-3">
              <button 
                type="button" 
                onClick={() => setApproveModalId(null)} 
                disabled={approving} 
                className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-[5px] font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={executeApprove} 
                disabled={approving} 
                className="px-5 py-2 bg-success text-white rounded-[5px] font-semibold text-xs hover:bg-success-hover transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {approving ? 'Approving...' : 'Confirm Approval'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item / Document Delete Confirmation Modal */}
      {listDeleteConfirm && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface rounded-[5px] shadow-2xl w-full max-w-md p-6 border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-3 text-danger">
              <div className="p-2 bg-danger-light/30 rounded-full">
                <Trash2 className="w-5 h-5 text-danger" />
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Remove {
                  listDeleteConfirm.title || (
                    listDeleteConfirm.type === 'article' ? 'Research Article' :
                    listDeleteConfirm.type === 'conference' ? 'Conference Presentation' :
                    listDeleteConfirm.type === 'vcNominee' ? 'VC Nominee' :
                    listDeleteConfirm.type === 'deanNominee' ? 'Dean Research Nominee' :
                    'External Expert'
                  )
                }?
              </h3>
            </div>
            <p className="text-sm text-muted mb-6 pl-12">
              Are you sure you want to remove this {
                listDeleteConfirm.type === 'article' || listDeleteConfirm.type === 'conference' ? 'uploaded document' : 'entry'
              }? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button 
                type="button" 
                onClick={() => setListDeleteConfirm(null)} 
                className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-[5px] font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={executeListDelete} 
                className="px-5 py-2 bg-danger text-white rounded-[5px] font-semibold text-xs hover:bg-danger/90 transition-all flex items-center gap-1.5 shadow-sm"
              >
                <Trash2 className="w-4 h-4" /> Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign External Experts to Other Scholars Modal */}
      {assignModalOpen && (() => {
        const currentModalType = assigningPresentation?.type || type || 'DRC';
        const currentModalTypeLabel = currentModalType === 'DRC'
          ? 'DRC Presentation (Research Plan Approval)'
          : currentModalType === 'SRC'
          ? 'SRC Presentation (Research Plan Approval)'
          : currentModalType === 'DRC_THESIS'
          ? 'DRC Presentation (Thesis Submission)'
          : 'SRC Presentation (Thesis Submission)';

        return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-2xl border border-border animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-5 border-b border-border flex items-center justify-between bg-surface-hover/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                  <UserPlus className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-foreground">
                      Assign {assignCategory === 'vcNominee' ? 'VC Nominees' : assignCategory === 'deanNominee' ? 'Dean Research Nominees' : 'External Experts'} to Another Scholar
                    </h3>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-primary/10 text-primary border border-primary/20 uppercase tracking-wider">
                      {currentModalType === 'DRC' ? 'DRC Only' : 'SRC Only'}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    Will be assigned exclusively to each selected scholar's <strong className="text-foreground font-semibold">{currentModalTypeLabel}</strong>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="p-1.5 text-muted hover:text-foreground rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Experts Preview */}
            <div className="p-4 bg-primary/5 border-b border-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  {assignCategory === 'vcNominee'
                    ? `VC Nominees Being Assigned (${assigningExperts.length})`
                    : assignCategory === 'deanNominee'
                    ? `Dean Research Nominees Being Assigned (${assigningExperts.length})`
                    : `Experts Being Assigned (${assigningExperts.length})`}
                </span>
                <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={copyApproval}
                    onChange={(e) => setCopyApproval(e.target.checked)}
                    className="w-4 h-4 rounded text-primary accent-primary cursor-pointer"
                  />
                  <span>
                    {assignCategory === 'deanNominee' ? 'Keep Dean Approved Status' : 'Keep VC Approved Status'}
                  </span>
                </label>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {assigningExperts.map((exp: any, i: number) => (
                  <div key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface rounded-md border border-border text-xs shadow-2xs">
                    <span className="w-4 h-4 rounded-full bg-primary text-white font-extrabold flex items-center justify-center text-[10px]">
                      {exp.priority || (i + 1)}
                    </span>
                    <span className="font-semibold text-foreground">{exp.name}</span>
                    {exp.specialization && (
                      <span className="text-[10px] text-primary/80 font-medium truncate max-w-[120px]">[{exp.specialization}]</span>
                    )}
                    {exp.affiliation && (
                      <span className="text-[10px] text-muted truncate max-w-[120px]">({exp.affiliation})</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Scholars Selection Section */}
            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {/* Search & Actions */}
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={scholarSearch}
                    onChange={(e) => setScholarSearch(e.target.value)}
                    placeholder="Search scholars by name, scholar ID, enrollment number, department..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground"
                  />
                  {scholarSearch && (
                    <button
                      type="button"
                      onClick={() => setScholarSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground text-xs cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = filteredScholars.map(s => s.id);
                      setSelectedTargetScholarIds(allIds);
                    }}
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Select All ({filteredScholars.length})
                  </button>
                  <span className="text-muted">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTargetScholarIds([])}
                    className="font-semibold text-muted hover:text-foreground cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Scholars List */}
              {loadingScholars ? (
                <div className="py-12 text-center text-xs text-muted flex items-center justify-center gap-2">
                  <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  Loading scholars...
                </div>
              ) : filteredScholars.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted border border-dashed border-border rounded-lg bg-surface">
                  No scholars found matching "{scholarSearch}".
                </div>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {filteredScholars.map((s: any) => {
                    const isSelected = selectedTargetScholarIds.includes(s.id);
                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          setSelectedTargetScholarIds(prev =>
                            isSelected ? prev.filter(id => id !== s.id) : [...prev, s.id]
                          );
                        }}
                        className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? "bg-primary/10 border-primary shadow-xs"
                            : "bg-surface hover:bg-surface-hover border-border"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}} // Handled by container
                            className="w-4 h-4 rounded text-primary accent-primary cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-foreground">
                                {s.firstName} {s.lastName}
                              </span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-background border border-border text-muted rounded">
                                {s.scholarId || s.enrollmentNumber}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted truncate mt-0.5">
                              {s.department?.departmentName || s.school?.schoolName || "Department"} {s.program ? `• ${s.program}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            isSelected ? "bg-primary text-white" : "bg-surface-hover text-muted"
                          }`}>
                            {isSelected ? "Selected" : "Select"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-border flex items-center justify-between bg-surface-hover/30">
              <span className="text-xs font-semibold text-muted">
                <strong className="text-foreground">{selectedTargetScholarIds.length}</strong> scholar(s) selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  disabled={assigningLoading}
                  className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteAssignExperts}
                  disabled={selectedTargetScholarIds.length === 0 || assigningLoading}
                  className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary-hover transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {assigningLoading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Assigning...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      Assign to {currentModalType === 'DRC' ? 'DRC Presentation' : 'SRC Presentation'} ({selectedTargetScholarIds.length})
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Import Experts / Nominees from Another Scholar Modal */}
      {importModalOpen && (() => {
        const modalTitle = 
          importModalType === 'vcNominee' ? 'Import VC Nominees from Another Scholar' :
          importModalType === 'deanNominee' ? 'Import Dean Research Nominees from Another Scholar' :
          'Import External Experts from Another Scholar';

        const modalSubtitle = 
          importModalType === 'vcNominee' ? 'Select a scholar whose VC Nominees you want to reuse.' :
          importModalType === 'deanNominee' ? 'Select a scholar whose Dean Research Nominees you want to reuse.' :
          `Select a scholar whose ${type === 'DRC' ? 'DRC Presentation' : 'SRC Presentation'} external experts you want to reuse.`;

        const getRelevantList = (cat: any) => 
          importModalType === 'vcNominee' ? (cat.vcNominees || []) :
          importModalType === 'deanNominee' ? (cat.deanNominees || []) :
          (cat.experts || []);

        const getCount = (cat: any) => getRelevantList(cat).length;

        const getCountLabel = (cat: any) =>
          importModalType === 'vcNominee' ? `${getCount(cat)} VC Nominees` :
          importModalType === 'deanNominee' ? `${getCount(cat)} Dean Research Nominees` :
          `${getCount(cat)} External Experts`;

        const filteredCatalog = importCatalog.filter((cat: any) => cat.scholarId !== scholarId && getCount(cat) > 0);

        return (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-surface rounded-xl shadow-2xl w-full max-w-xl border border-border animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[85vh]">
              <div className="p-5 border-b border-border flex items-center justify-between bg-surface-hover/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
                    <Copy className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-foreground">
                        {modalTitle}
                      </h3>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-[4px] bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wider">
                        {type === 'DRC' ? 'DRC' : 'SRC'} Catalog
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      {modalSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="p-1.5 text-muted hover:text-foreground rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 flex-1 overflow-y-auto space-y-2">
                {loadingImportCatalog ? (
                  <div className="py-12 text-center text-xs text-muted flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    Loading available lists...
                  </div>
                ) : filteredCatalog.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted border border-dashed border-border rounded-lg bg-surface">
                    No other scholars currently have {
                      importModalType === 'vcNominee' ? 'VC Nominees' :
                      importModalType === 'deanNominee' ? 'Dean Research Nominees' :
                      'external experts'
                    } recorded.
                  </div>
                ) : (
                  filteredCatalog.map((cat: any) => {
                    const list = getRelevantList(cat);
                    return (
                      <div
                        key={cat.presentationId}
                        className="p-3.5 rounded-lg border border-border bg-surface hover:border-primary/50 transition-all space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-foreground">
                                {cat.scholarName}
                              </span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 bg-background border border-border text-muted rounded">
                                {cat.scholarCode || cat.enrollmentNumber}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted mt-0.5">
                              {cat.departmentName} • {getCountLabel(cat)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (importModalType === 'vcNominee') {
                                handleApplyImportVcNominees(cat.vcNominees);
                              } else if (importModalType === 'deanNominee') {
                                handleApplyImportDeanNominees(cat.deanNominees);
                              } else {
                                handleApplyImportExperts(cat.experts);
                              }
                            }}
                            className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-md hover:bg-primary-hover shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" /> Use This List
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60">
                          {list.map((item: any, i: number) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-background border border-border rounded text-[11px] font-medium text-foreground"
                            >
                              <span className="text-[9px] font-bold text-primary">#{item.priority || (i + 1)}</span>
                              {item.name}
                              {(item.designation || item.specialization) && (
                                <span className="text-[10px] text-muted font-normal italic">
                                  ({item.designation || item.specialization})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-4 border-t border-border flex justify-end bg-surface-hover/30">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-4 py-2 border border-border text-foreground hover:bg-surface-hover rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Floating Tooltip for Truncated Data */}
      {hoverTooltip && (
        <div
          style={{ left: `${hoverTooltip.x}px`, top: `${hoverTooltip.y}px` }}
          className={`fixed -translate-x-1/2 z-[9999] pointer-events-none px-3 py-1.5 bg-slate-900/95 text-white text-xs font-medium rounded-[5px] shadow-2xl max-w-sm whitespace-normal break-words border border-slate-700 animate-in fade-in duration-150 ${
            hoverTooltip.isBelow ? 'translate-y-0' : '-translate-y-full'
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
