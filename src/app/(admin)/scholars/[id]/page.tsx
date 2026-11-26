'use client';

import { useState, useEffect, useMemo, useCallback, use } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { 
  User, 
  FileCheck, 
  BookOpen, 
  MonitorPlay,
  ClipboardList,
  Mail,
  Phone,
  Calendar,
  Save,
  ArrowLeft,
  ChevronRight,
  GraduationCap,
  AlertCircle,
  Award,
  Lock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLayoutStore } from '@/store/useLayoutStore';
import Link from 'next/link';
import { COUNTRIES, INDIAN_STATES, RELIGIONS, CATEGORIES, SCHOLAR_STATUSES } from '@/lib/constants';

function TabLoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="p-6 md:p-8 space-y-6 animate-pulse" role="status" aria-label={`Loading ${label}`}>
      <div className="flex items-center justify-between pb-4 border-b border-border">
        <div className="space-y-2">
          <div className="h-5 w-48 bg-slate-200 rounded"></div>
          <div className="h-3 w-64 bg-slate-100 rounded"></div>
        </div>
        <div className="h-8 w-28 bg-slate-200 rounded"></div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-32 bg-slate-100 rounded-[5px] border border-border"></div>
        <div className="h-32 bg-slate-100 rounded-[5px] border border-border"></div>
      </div>
      <div className="h-48 bg-slate-100 rounded-[5px] border border-border"></div>
      <p className="text-xs text-muted text-center pt-2">Loading {label}...</p>
    </div>
  );
}

const MatriculationView = dynamic(() => import('@/components/scholars/MatriculationView'), {
  loading: () => <TabLoadingSkeleton label="Matriculation Checklist" />,
  ssr: false,
});

const ExamsView = dynamic(() => import('@/components/scholars/ExamsView'), {
  loading: () => <TabLoadingSkeleton label="Pre Ph.D Course Work" />,
  ssr: false,
});

const PresentationView = dynamic(() => import('@/components/scholars/PresentationView'), {
  loading: () => <TabLoadingSkeleton label="Presentation & Submissions" />,
  ssr: false,
});

const SemProgressView = dynamic(() => import('@/components/scholars/SemProgressView'), {
  loading: () => <TabLoadingSkeleton label="Semester Progress Report" />,
  ssr: false,
});

const AwardView = dynamic(() => import('@/components/scholars/AwardView'), {
  loading: () => <TabLoadingSkeleton label="Award" />,
  ssr: false,
});

export default function ScholarDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const resolvedParams = use(params);
  const scholarIdParam = resolvedParams.id;
  const isNew = scholarIdParam === 'new';

  const [activeTab, setActiveTab] = useState<'profile' | 'matriculation' | 'exams' | 'drc-presentation' | 'src-presentation' | 'sem-progress' | 'drc-thesis' | 'src-thesis' | 'award'>('profile');
  const [loading, setLoading] = useState(!isNew);
  const [submitting, setSubmitting] = useState(false);
  
  const [schools, setSchools] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [coSupervisors, setCoSupervisors] = useState<any[]>([]);
  const [rdcMembers, setRdcMembers] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [scholarDetails, setScholarDetails] = useState<any>(null);
  const [hasPendingMatriculationDocs, setHasPendingMatriculationDocs] = useState<boolean>(false);
  const [hasAwardAlert, setHasAwardAlert] = useState<boolean>(false);
  const [hasPendingSemProgress, setHasPendingSemProgress] = useState<boolean>(false);
  const [hasPendingExamsVerification, setHasPendingExamsVerification] = useState<boolean>(false);
  const [pendingPresentations, setPendingPresentations] = useState<{
    'drc-presentation': boolean;
    'src-presentation': boolean;
    'drc-thesis': boolean;
    'src-thesis': boolean;
  }>({
    'drc-presentation': false,
    'src-presentation': false,
    'drc-thesis': false,
    'src-thesis': false,
  });

  const checkPresentationsStatus = useCallback(async (sId: string) => {
    if (!sId || sId === 'new') return;
    try {
      const res = await fetch(`/api/scholars/${sId}/presentations?type=ALL`);
      if (res.ok) {
        const data = await res.json();
        const list: any[] = data.presentations || [];
        
        const drcPlanList = list.filter((p: any) => p.type === 'DRC');
        const srcPlanList = list.filter((p: any) => p.type === 'SRC');
        const drcThesisList = list.filter((p: any) => p.type === 'DRC_THESIS');
        const srcThesisList = list.filter((p: any) => p.type === 'SRC_THESIS');

        // Only show red alert when presentation has been created AND is not yet verified by RDC
        const isCreatedAndNotApproved = (presentations: any[]) => 
          presentations.length > 0 && presentations.some((p: any) => p.verificationStatus !== 'VERIFIED_RDC');

        setPendingPresentations({
          'drc-presentation': isCreatedAndNotApproved(drcPlanList),
          'src-presentation': isCreatedAndNotApproved(srcPlanList),
          'drc-thesis': isCreatedAndNotApproved(drcThesisList),
          'src-thesis': isCreatedAndNotApproved(srcThesisList),
        });
      }
    } catch {
      // fallback
    }
  }, []);

  const checkMatriculationStatus = useCallback(async (sId: string, scholarMode?: string) => {
    if (!sId || sId === 'new') return;
    try {
      const res = await fetch(`/api/scholars/${sId}/matriculation`);
      if (res.ok) {
        const data = await res.json();
        const docs: any[] = data.matriculation?.documents || [];
        const mode = data.matriculation?.mode || scholarMode || 'FULL_TIME';
        const defaultDocs: any[] = data.defaultDocuments || [];
        const isNocDoc = (doc: any) => doc.documentNo === 8 || doc.documentName?.includes('NoC');

        const totalRequired = mode === 'FULL_TIME'
          ? defaultDocs.filter((d: any) => !isNocDoc(d)).length
          : defaultDocs.length;

        const submitted = defaultDocs.filter((defDoc: any) => {
          if (isNocDoc(defDoc) && mode === 'FULL_TIME') return false;
          const found = docs.find((d: any) => 
            (d.documentNo === defDoc.documentNo || d.documentName === defDoc.documentName) && !!d.filePath
          );
          return !!found;
        }).length;

        setHasPendingMatriculationDocs(submitted < totalRequired);
      }
    } catch {
      // fallback
    }
  }, []);

  const checkAwardStatus = useCallback(async (sId: string) => {
    if (!sId || sId === 'new') return;
    try {
      const res = await fetch(`/api/scholars/${sId}/award`);
      if (res.ok) {
        const data = await res.json();
        setHasAwardAlert(Boolean(data.award?.has50DaysAlert || data.award?.isExpired));
      }
    } catch {
      // fallback
    }
  }, []);

  const checkSemProgressStatus = useCallback(async (sId: string) => {
    if (!sId || sId === 'new') return;
    try {
      const res = await fetch(`/api/scholars/${sId}/sem-progress`);
      if (res.ok) {
        const data = await res.json();
        const reports: any[] = data.reports || [];
        // Only show red alert when semester progress has been created AND is not yet approved
        const hasUnapproved = reports.length > 0 && reports.some((r: any) => r.verificationStatus !== 'APPROVED');
        setHasPendingSemProgress(hasUnapproved);
      }
    } catch {
      // fallback
    }
  }, []);

  const checkExamsStatus = useCallback(async (sId: string) => {
    if (!sId || sId === 'new') return;
    try {
      const res = await fetch(`/api/scholars/${sId}/exams?t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        const examsList: any[] = data.exams || [];
        // Condition: result declared but not verified
        const hasUnverifiedResult = examsList.some((e: any) => 
          e.results && e.results.length > 0 && e.results.some((r: any) => r.verificationStatus !== 'VERIFIED_RDC')
        );
        setHasPendingExamsVerification(hasUnverifiedResult);
      }
    } catch {
      // fallback
    }
  }, []);

  const initialForm = useMemo(() => ({
    id: '',
    scholarId: '',
    enrollmentNumber: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'India',
    state: '',
    religion: '',
    category: '',
    isEws: false,
    dateOfBirth: '',
    gender: '',
    address: '',
    schoolId: '',
    departmentId: '',
    program: '',
    status: 'ACTIVE',
    supervisorId: '',
    coSupervisorId: '',
    rdcMember1Id: '',
    rdcMember2Id: '',
    courseIds: [] as string[]
  }), []);
  
  const [formData, setFormData] = useState(initialForm);

  const setHeader = useLayoutStore((state) => state.setHeader);
  const resetHeader = useLayoutStore((state) => state.resetHeader);

  const fetchDependencies = async () => {
    try {
      const [schoolsRes, deptsRes, authRes, coursesRes, supRes] = await Promise.all([
        fetch('/api/schools'),
        fetch('/api/departments'),
        fetch('/api/auth/me'),
        fetch('/api/courses'),
        fetch('/api/supervisors')
      ]);
      
      if (schoolsRes.ok) setSchools((await schoolsRes.json()).schools || []);
      if (deptsRes.ok) setDepartments((await deptsRes.json()).departments || []);
      if (authRes.ok) setCurrentUser(await authRes.json());
      if (coursesRes.ok) setCourses((await coursesRes.json()).courses || []);
      if (supRes.ok) {
        const supData = await supRes.json();
        setSupervisors(supData.supervisors || []);
        setCoSupervisors(supData.coSupervisors || []);
        setRdcMembers(supData.rdcMembers || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchScholar = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/scholars/${scholarIdParam}`);
      const data = await res.json();
      
      if (res.ok && data.scholar) {
        const fullScholar = data.scholar;
        setScholarDetails(fullScholar);
        setFormData({
          id: fullScholar.id,
          scholarId: fullScholar.scholarId,
          enrollmentNumber: fullScholar.enrollmentNumber,
          firstName: fullScholar.firstName,
          lastName: fullScholar.lastName,
          email: fullScholar.email,
          phone: fullScholar.phone || '',
          country: fullScholar.country || 'India',
          state: fullScholar.state || '',
          religion: fullScholar.religion || '',
          category: fullScholar.category || '',
          isEws: Boolean(fullScholar.isEws),
          dateOfBirth: fullScholar.dateOfBirth ? new Date(fullScholar.dateOfBirth).toISOString().split('T')[0] : '',
          gender: fullScholar.gender || '',
          address: fullScholar.address || '',
          schoolId: fullScholar.schoolId,
          departmentId: fullScholar.departmentId,
          program: fullScholar.program || '',
          status: fullScholar.status,
          supervisorId: fullScholar.supervisor?.supervisorId ? String(fullScholar.supervisor.supervisorId) : '',
          coSupervisorId: fullScholar.supervisor?.coSupervisorId ? String(fullScholar.supervisor.coSupervisorId) : '',
          rdcMember1Id: fullScholar.supervisor?.rdcMember1Id ? String(fullScholar.supervisor.rdcMember1Id) : '',
          rdcMember2Id: fullScholar.supervisor?.rdcMember2Id ? String(fullScholar.supervisor.rdcMember2Id) : '',
          courseIds: fullScholar.courses?.map((c: any) => String(c.courseId)) || []
        });
        checkMatriculationStatus(fullScholar.id, fullScholar.mode);
        checkPresentationsStatus(fullScholar.id);
        checkAwardStatus(fullScholar.id);
        checkSemProgressStatus(fullScholar.id);
        checkExamsStatus(fullScholar.id);
      } else {
        toast.error('Failed to load scholar details');
        router.push('/scholars');
      }
    } catch (e) {
      toast.error('An error occurred while loading scholar');
      router.push('/scholars');
    } finally {
      setLoading(false);
    }
  }, [scholarIdParam, router]);

  useEffect(() => {
    fetchDependencies();
    if (!isNew) {
      fetchScholar();
    } else {
      setLoading(false);
    }
  }, [isNew, fetchScholar]);

  const isScholar = currentUser?.rawRole === 'STUDENT' || currentUser?.rawRole === 'SCHOLAR';

  useEffect(() => {
    const title = isNew ? "New Scholar" : `${formData.firstName} ${formData.lastName}`;
    const subtitle = isNew ? "Add a new Ph.D. Scholar to the system" : `Manage details for ${formData.scholarId}`;
    
    setHeader(
      title,
      subtitle,
      <Link 
        href={isScholar ? "/dashboard" : "/scholars"} 
        className="px-4 py-2.5 rounded-[5px] hover:bg-slate-200 bg-slate-100 text-slate-700 font-semibold text-sm transition-colors flex items-center gap-2"
        aria-label={isScholar ? "Back to Dashboard" : "Back to Scholars list"}
      >
        <ArrowLeft className="w-4 h-4" />
        {isScholar ? "Back to Dashboard" : "Back to Scholars"}
      </Link>
    );
    return () => resetHeader();
  }, [setHeader, resetHeader, isNew, formData.firstName, formData.lastName, formData.scholarId, isScholar]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isNew) {
      if (!['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(currentUser?.rawRole)) {
        toast.error('You do not have permission to add scholars.');
        return;
      }
    } else {
      if (!['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(currentUser?.rawRole)) {
        toast.error('Only RDC Admin or Super Admin can update scholar profiles.');
        return;
      }
    }
    if (!formData.scholarId || !formData.enrollmentNumber || !formData.firstName || !formData.lastName || !formData.email || !formData.schoolId || !formData.departmentId) {
      toast.error('Please fill all required fields');
      return;
    }
    setSubmitting(true);
    try {
      const url = isNew ? '/api/scholars' : `/api/scholars/${formData.id}`;
      const method = isNew ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      
      if (!res.ok) {
        toast.error(data.error || 'Failed to save scholar');
      } else {
        toast.success(isNew ? 'Scholar added successfully!' : 'Scholar updated successfully!');
        if (isNew && data.scholar?.id) {
          router.push(`/scholars/${data.scholar.id}`);
        } else {
          fetchDependencies();
          fetchScholar();
        }
      }
    } catch (e) {
      toast.error('An error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  const canEditProfile = isNew
    ? (!isScholar && ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(currentUser?.rawRole))
    : (!isScholar && ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(currentUser?.rawRole));
  const isRdcMember = !isScholar && ['SUPER_ADMIN', 'ADMIN', 'VC', 'RDC_ADMIN', 'DEAN_RESEARCH'].includes(currentUser?.rawRole);

  const hasSupervisor = Boolean(formData.supervisorId || scholarDetails?.supervisor);
  const hasCourses = Boolean((formData.courseIds && formData.courseIds.length > 0) || (scholarDetails?.courses && scholarDetails.courses.length > 0));

  const isSupervisorPending = hasSupervisor && scholarDetails?.supervisor?.status !== 'VERIFIED_RDC';
  const isCoursesPending = hasCourses && (
    scholarDetails?.courses && scholarDetails.courses.length > 0
      ? scholarDetails.courses.some((c: any) => c.status !== 'VERIFIED_RDC')
      : true
  );

  const hasPendingProfileApproval = !isNew && Boolean(formData.id) && (isSupervisorPending || isCoursesPending);

  const handleVerifyAssignment = async (stage: string) => {
    try {
      const res = await fetch(`/api/scholars/${formData.id}/assignments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage })
      });
      if (res.ok) {
        toast.success(`Assignments verified by RDC!`);
        fetchScholar();
        fetchDependencies();
      } else {
        toast.error(`Verification failed`);
      }
    } catch(e) {}
  };

  const navItems = [
    { id: 'profile', icon: <User className="w-4 h-4" />, label: 'Profile Details' },
    { id: 'matriculation', icon: <FileCheck className="w-4 h-4" />, label: 'Matriculation Checklist' },
    { id: 'exams', icon: <BookOpen className="w-4 h-4" />, label: 'Pre Ph.D Course Work' },
    { id: 'drc-presentation', icon: <MonitorPlay className="w-4 h-4" />, label: 'DRC Presentation', subtitle: 'Research Plan Approval' },
    { id: 'src-presentation', icon: <MonitorPlay className="w-4 h-4" />, label: 'SRC Presentation', subtitle: 'Research Plan Approval' },
    { id: 'sem-progress', icon: <ClipboardList className="w-4 h-4" />, label: 'Sem Progress Report', subtitle: 'Sem Registration Form' },
    { id: 'drc-thesis', icon: <MonitorPlay className="w-4 h-4" />, label: 'DRC Presentation', subtitle: 'Thesis Submission' },
    { id: 'src-thesis', icon: <MonitorPlay className="w-4 h-4" />, label: 'SRC Presentation', subtitle: 'Thesis Submission' },
    { id: 'award', icon: <Award className="w-4 h-4" />, label: 'Award' },
  ] as const;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20" role="status" aria-label="Loading scholar details">
        <div className="text-muted text-sm">Loading scholar details...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row gap-6">
      
      {/* Sidebar Navigation */}
      <div className="w-full md:w-64 shrink-0">
        <div className="bg-surface rounded-[5px] border border-border shadow-sm p-3 sticky top-6">
          <nav className="flex flex-col gap-1" aria-label="Scholar Sections Navigation">
            {navItems.map((item) => {
              const isDisabled = !formData.id && item.id !== 'profile';
              const isPresPending = item.id in pendingPresentations && pendingPresentations[item.id as keyof typeof pendingPresentations];
              const showAlert = 
                (item.id === 'profile' && hasPendingProfileApproval) ||
                (item.id === 'matriculation' && hasPendingMatriculationDocs) ||
                (item.id === 'exams' && hasPendingExamsVerification) ||
                (item.id === 'sem-progress' && hasPendingSemProgress) ||
                (item.id === 'award' && hasAwardAlert) ||
                Boolean(isPresPending);

              return (
                <button
                  key={item.id}
                  disabled={isDisabled}
                  onClick={() => !isDisabled && setActiveTab(item.id)}
                  aria-label={`Switch to ${item.label} tab`}
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  className={`
                    w-full flex items-center gap-3 px-3 py-2.5 rounded-[5px] text-sm font-medium transition-colors
                    ${activeTab === item.id 
                      ? 'bg-primary-light text-primary' 
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }
                    ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  <span className={`${activeTab === item.id ? 'text-primary' : 'text-slate-400'}`}>
                    {item.icon}
                  </span>
                  <div className="flex-1 text-left flex flex-col min-w-0">
                    <span className="truncate">{item.label}</span>
                    {'subtitle' in item && item.subtitle && (
                      <span className={`text-[11px] font-normal leading-tight ${activeTab === item.id ? 'text-primary/80 font-medium' : 'text-slate-400'}`}>
                        {item.subtitle}
                      </span>
                    )}
                  </div>
                  {showAlert && (
                    <span 
                      className="flex items-center gap-1.5 shrink-0 ml-auto" 
                      title={`${item.label} not approved / pending`}
                    >
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
                      </span>
                      <AlertCircle className="w-4 h-4 text-red-600 animate-pulse" />
                    </span>
                  )}
                  {activeTab === item.id && (
                    <ChevronRight className={`w-4 h-4 ${showAlert ? 'ml-1.5' : 'ml-auto'}`} />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-8 pt-4 border-t border-border">
            <div className="flex items-center gap-3 px-3 py-2 text-sm text-slate-500">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-700">{formData.scholarId || 'Unassigned'}</p>
                <p className="text-xs">{formData.status}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        <div className="bg-surface rounded-[5px] border border-border shadow-sm overflow-hidden min-h-[600px]">
          
          {activeTab === 'profile' && (
            <form onSubmit={handleSubmit} className="flex flex-col h-full">
              <fieldset disabled={!canEditProfile} className="contents">
                <div className="p-6 md:p-8 space-y-8 flex-1">
                
                {/* Profile Details Not Approved Alert Banner */}
                {hasPendingProfileApproval && (
                  <div className="p-4 rounded-[5px] bg-red-50 border border-red-200 flex items-start justify-between gap-4 shadow-2xs">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0 mt-0.5">
                        <AlertCircle className="w-5 h-5 text-red-600 animate-pulse" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-red-900 flex items-center gap-2">
                          Profile Details Not Approved
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-red-200/80 text-red-800 tracking-wider">
                            Pending Verification
                          </span>
                        </h4>
                        <p className="text-xs text-red-700 mt-1 leading-relaxed">
                          Course and supervisor assignments for this scholar are awaiting official verification and approval by RDC Admin.
                        </p>
                      </div>
                    </div>

                    {isRdcMember && (formData.supervisorId || (formData.courseIds && formData.courseIds.length > 0)) && (
                      <button 
                        type="button"
                        onClick={() => handleVerifyAssignment('RDC')}
                        className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-[5px] shadow-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                      >
                        Verify as RDC Admin
                      </button>
                    )}
                  </div>
                )}
                
                {/* Read-Only Notice for Existing Scholar */}
                {!isNew && !canEditProfile && !isScholar && (
                  <div className="p-3.5 rounded-[5px] bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-600">
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>This scholar profile is read-only. Updates and changes can only be made by RDC Admin or Super Admin.</span>
                  </div>
                )}
                
                {/* Academic Identity */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-muted uppercase tracking-wider border-b border-border pb-2">Academic Identity</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="scholarId" className="block text-sm font-medium text-foreground mb-1.5">System ID *</label>
                      <input 
                        id="scholarId"
                        name="scholarId"
                        required 
                        type="text" 
                        value={formData.scholarId} 
                        onChange={(e) => setFormData({ ...formData, scholarId: e.target.value })} 
                        placeholder="e.g. STU1004" 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                      />
                    </div>
                    <div>
                      <label htmlFor="enrollmentNumber" className="block text-sm font-medium text-foreground mb-1.5">Roll No. *</label>
                      <input 
                        id="enrollmentNumber"
                        name="enrollmentNumber"
                        required 
                        type="text" 
                        value={formData.enrollmentNumber} 
                        onChange={(e) => setFormData({ ...formData, enrollmentNumber: e.target.value })} 
                        placeholder="e.g. 20261234" 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                      />
                    </div>
                  </div>
                </div>

                {/* Personal Information */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-muted uppercase tracking-wider border-b border-border pb-2">Personal Information</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="firstName" className="block text-sm font-medium text-foreground mb-1.5">First Name *</label>
                      <input 
                        id="firstName"
                        name="firstName"
                        required 
                        type="text" 
                        value={formData.firstName} 
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} 
                        placeholder="First Name" 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                      />
                    </div>
                    <div>
                      <label htmlFor="lastName" className="block text-sm font-medium text-foreground mb-1.5">Last Name *</label>
                      <input 
                        id="lastName"
                        name="lastName"
                        required 
                        type="text" 
                        value={formData.lastName} 
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} 
                        placeholder="Last Name" 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                      />
                    </div>
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1.5">Email *</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                        <input 
                          id="email"
                          name="email"
                          required 
                          type="email" 
                          value={formData.email} 
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })} 
                          placeholder="scholar@domain.edu" 
                          className="w-full pl-9 pr-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="phone" className="block text-sm font-medium text-foreground mb-1.5">Phone</label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                        <input 
                          id="phone"
                          name="phone"
                          type="tel" 
                          value={formData.phone} 
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })} 
                          placeholder="+91 98765 43210" 
                          className="w-full pl-9 pr-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="country" className="block text-sm font-medium text-foreground mb-1.5">Country</label>
                      <select 
                        id="country"
                        name="country"
                        value={formData.country} 
                        onChange={(e) => {
                          const newCountry = e.target.value;
                          setFormData({ 
                            ...formData, 
                            country: newCountry,
                            state: newCountry === 'India' ? formData.state : '' 
                          });
                        }} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        <option value="">Select Country</option>
                        {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>

                    {formData.country === 'India' ? (
                      <div>
                        <label htmlFor="state" className="block text-sm font-medium text-foreground mb-1.5">State (India)</label>
                        <select 
                          id="state"
                          name="state"
                          value={formData.state} 
                          onChange={(e) => setFormData({ ...formData, state: e.target.value })} 
                          className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                        >
                          <option value="">Select State</option>
                          {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="state" className="block text-sm font-medium text-foreground mb-1.5">State / Province</label>
                        <input 
                          id="state"
                          name="state"
                          type="text" 
                          value={formData.state} 
                          onChange={(e) => setFormData({ ...formData, state: e.target.value })} 
                          placeholder="State / Province" 
                          className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="religion" className="block text-sm font-medium text-foreground mb-1.5">Religion</label>
                      <select 
                        id="religion"
                        name="religion"
                        value={formData.religion} 
                        onChange={(e) => setFormData({ ...formData, religion: e.target.value })} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        <option value="">Select Religion</option>
                        {RELIGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="category" className="block text-sm font-medium text-foreground mb-1.5">Category</label>
                      <select 
                        id="category"
                        name="category"
                        value={formData.category} 
                        onChange={(e) => setFormData({ ...formData, category: e.target.value })} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        <option value="">Select Category</option>
                        {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="gender" className="block text-sm font-medium text-foreground mb-1.5">Gender</label>
                      <select 
                        id="gender"
                        name="gender"
                        value={formData.gender} 
                        onChange={(e) => setFormData({ ...formData, gender: e.target.value })} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="dateOfBirth" className="block text-sm font-medium text-foreground mb-1.5">Date of Birth</label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                        <input 
                          id="dateOfBirth"
                          name="dateOfBirth"
                          type="date" 
                          value={formData.dateOfBirth} 
                          onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })} 
                          className="w-full pl-9 pr-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                        />
                      </div>
                    </div>

                    <div className="md:col-span-2 pt-1">
                      <label htmlFor="isEws" className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm font-medium text-foreground bg-background/50 hover:bg-background border border-border px-3.5 py-2.5 rounded-[5px] transition-colors">
                        <input 
                          id="isEws"
                          name="isEws"
                          type="checkbox" 
                          checked={formData.isEws} 
                          onChange={(e) => setFormData({ ...formData, isEws: e.target.checked })} 
                          className="w-4 h-4 rounded text-primary border-border focus:ring-primary/20 cursor-pointer"
                        />
                        <span>EWS (Economically Weaker Section)</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Academic Placement */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-muted uppercase tracking-wider border-b border-border pb-2">Academic Placement</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="schoolId" className="block text-sm font-medium text-foreground mb-1.5">School *</label>
                      <select 
                        id="schoolId"
                        name="schoolId"
                        required 
                        value={formData.schoolId} 
                        onChange={(e) => setFormData({ ...formData, schoolId: e.target.value })} 
                        disabled={currentUser?.rawRole === 'COORDINATOR'}
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="">Select School</option>
                        {schools.map(s => <option key={s.id} value={s.id}>{s.schoolName}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="departmentId" className="block text-sm font-medium text-foreground mb-1.5">Department *</label>
                      <select 
                        id="departmentId"
                        name="departmentId"
                        required 
                        value={formData.departmentId} 
                        onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        <option value="">Select Department</option>
                        {departments.filter(d => !formData.schoolId || d.schoolId === formData.schoolId).map(d => (
                          <option key={d.id} value={d.id}>{d.departmentName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="program" className="block text-sm font-medium text-foreground mb-1.5">Program Name</label>
                      <input 
                        id="program"
                        name="program"
                        type="text" 
                        value={formData.program} 
                        onChange={(e) => setFormData({ ...formData, program: e.target.value })} 
                        placeholder="e.g. Ph.D. in AI" 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm" 
                      />
                    </div>
                    <div>
                      <label htmlFor="status" className="block text-sm font-medium text-foreground mb-1.5">Status</label>
                      <select 
                        id="status"
                        name="status"
                        value={formData.status} 
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })} 
                        className="w-full px-4 py-2 rounded-[5px] border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                      >
                        {SCHOLAR_STATUSES.map(st => (
                          <option key={st.value} value={st.value}>{st.label}</option>
                        ))}
                      </select>
                    </div>

                    {/* Supervisor Assignment */}
                    {(() => {
                      const currentScholar = scholarDetails;
                      const canAssign = isNew
                        ? ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(currentUser?.rawRole)
                        : ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(currentUser?.rawRole);

                      const currentCourseId = formData.courseIds?.[0];
                      const currentCourse = courses.find(c => c.id === currentCourseId);
                      const currentSupervisor = supervisors.find(s => s.id === formData.supervisorId);
                      const currentCoSupervisor = coSupervisors.find(s => s.id === formData.coSupervisorId);
                      const currentRdcMember1 = rdcMembers.find(s => s.id === formData.rdcMember1Id);
                      const currentRdcMember2 = rdcMembers.find(s => s.id === formData.rdcMember2Id);

                      const currentStatus = currentScholar?.supervisor?.status;
                      const canVerifyRdc = isRdcMember && currentStatus !== 'VERIFIED_RDC';
                      const stageName = 'RDC';

                      let displayStatus = currentStatus === 'VERIFIED_RDC' ? 'VERIFIED BY RDC' : (currentStatus ? 'PENDING RDC VERIFICATION' : 'UNASSIGNED');

                      if (!canAssign) {
                        return (
                          <div className="md:col-span-2 mt-2 space-y-4">
                            <div className="p-5 rounded-[5px] border border-slate-200 bg-slate-50">
                              <div className="flex justify-between items-start mb-4">
                                <div>
                                  <h4 className="text-sm font-bold text-slate-800">Course & Supervisor Assignment</h4>
                                  <p className="text-xs text-slate-500 mt-1">Review the assignments. Status: <span className="font-semibold text-blue-600">{displayStatus}</span></p>
                                </div>
                                {canVerifyRdc && (formData.supervisorId || (formData.courseIds && formData.courseIds.length > 0)) && (
                                  <button 
                                    type="button"
                                    onClick={() => handleVerifyAssignment(stageName)}
                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-[5px] shadow-sm transition-colors"
                                  >
                                    Verify as RDC Admin
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs font-medium text-slate-500 mb-1">Assigned Course</label>
                                  <div className="text-sm font-medium text-slate-800">
                                    {currentCourse ? `${currentCourse.courseCode} - ${currentCourse.courseName}` : 'No course assigned yet'}
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-500 mb-1">Assigned Supervisor</label>
                                  <div className="text-sm font-medium text-slate-800">
                                    {currentSupervisor ? `${currentSupervisor.name} (${currentSupervisor.email})` : 'No supervisor assigned yet'}
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-500 mb-1">Assigned Co-Supervisor (Optional)</label>
                                  <div className="text-sm font-medium text-slate-800">
                                    {currentCoSupervisor ? `${currentCoSupervisor.name} (${currentCoSupervisor.email})` : 'Not assigned'}
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-500 mb-1">DRC Member 1</label>
                                  <div className="text-sm font-medium text-slate-800">
                                    {currentRdcMember1 ? `${currentRdcMember1.name} (${currentRdcMember1.email})` : 'Not assigned'}
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-500 mb-1">DRC Member 2</label>
                                  <div className="text-sm font-medium text-slate-800">
                                    {currentRdcMember2 ? `${currentRdcMember2.name} (${currentRdcMember2.email})` : 'Not assigned'}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      
                      return (
                        <div className="md:col-span-2 mt-2 space-y-4">
                          <div className="flex flex-wrap justify-between items-center pb-2 border-b border-border gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-foreground">Course & Supervisor Assignment</h4>
                              <p className="text-xs text-muted mt-0.5">
                                Status: <span className={`font-semibold ${currentStatus === 'VERIFIED_RDC' ? 'text-emerald-600' : currentStatus ? 'text-blue-600' : 'text-slate-500'}`}>{displayStatus}</span>
                              </p>
                            </div>
                            {canVerifyRdc && (formData.supervisorId || (formData.courseIds && formData.courseIds.length > 0)) && (
                              <button 
                                type="button"
                                onClick={() => handleVerifyAssignment(stageName)}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-[5px] shadow-sm transition-colors cursor-pointer"
                              >
                                Verify as RDC Admin
                              </button>
                            )}
                          </div>

                          <div className="p-5 rounded-[5px] border border-blue-100 bg-blue-50/50">
                            <h4 className="text-sm font-bold text-slate-800 mb-3">Course Assignment</h4>
                            <div className="relative">
                              <label htmlFor="assignCourseSelect" className="block text-sm font-medium text-slate-600 mb-1.5">Assign Course</label>
                              <select 
                                id="assignCourseSelect"
                                name="assignCourseSelect"
                                value={formData.courseIds?.[0] || ''} 
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormData({ ...formData, courseIds: val ? [val] : [] });
                                }}
                                className="w-full px-4 py-2 rounded-[5px] border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                              >
                                <option value="">-- Select Course --</option>
                                {courses
                                  .filter(c => !formData.departmentId || c.departmentId === formData.departmentId || (c.courseCode && c.courseCode.startsWith('PHD')))
                                  .map(c => <option key={c.id} value={c.id}>{c.courseCode} - {c.courseName}</option>)}
                              </select>
                            </div>
                          </div>

                          <div className="p-5 rounded-[5px] border border-blue-100 bg-blue-50/50 space-y-4">
                            <h4 className="text-sm font-bold text-slate-800">Supervisor Assignment</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="relative">
                                <label htmlFor="assignSupervisorSelect" className="block text-sm font-medium text-slate-600 mb-1.5">Assign Supervisor</label>
                                <select 
                                  id="assignSupervisorSelect"
                                  name="assignSupervisorSelect"
                                  value={formData.supervisorId || ''} 
                                  onChange={(e) => setFormData({ ...formData, supervisorId: e.target.value })} 
                                  className="w-full px-4 py-2 rounded-[5px] border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                                >
                                  <option value="">-- Select Supervisor --</option>
                                  {supervisors
                                    .filter(s => !formData.departmentId || s.departmentId === formData.departmentId)
                                    .map(s => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
                                </select>
                              </div>

                              <div className="relative">
                                <label htmlFor="assignCoSupervisorSelect" className="block text-sm font-medium text-slate-600 mb-1.5">
                                  Assign Co-Supervisor <span className="text-xs text-slate-400 font-normal">(Optional)</span>
                                </label>
                                <select 
                                  id="assignCoSupervisorSelect"
                                  name="assignCoSupervisorSelect"
                                  value={formData.coSupervisorId || ''} 
                                  onChange={(e) => setFormData({ ...formData, coSupervisorId: e.target.value })} 
                                  className="w-full px-4 py-2 rounded-[5px] border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                                >
                                  <option value="">-- Select Co-Supervisor (Optional) --</option>
                                  {coSupervisors
                                    .filter(s => !formData.departmentId || !s.departmentId || s.departmentId === formData.departmentId)
                                    .map(s => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
                                </select>
                              </div>

                              <div className="relative">
                                <label htmlFor="assignRdcMember1Select" className="block text-sm font-medium text-slate-600 mb-1.5">DRC Member 1</label>
                                <select 
                                  id="assignRdcMember1Select"
                                  name="assignRdcMember1Select"
                                  value={formData.rdcMember1Id || ''} 
                                  onChange={(e) => setFormData({ ...formData, rdcMember1Id: e.target.value })} 
                                  className="w-full px-4 py-2 rounded-[5px] border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                                >
                                  <option value="">-- Select DRC Member 1 --</option>
                                  {rdcMembers
                                    .filter(m => !formData.rdcMember2Id || m.id !== formData.rdcMember2Id)
                                    .map(m => <option key={m.id} value={m.id}>{m.name} ({m.email})</option>)}
                                </select>
                              </div>

                              <div className="relative">
                                <label htmlFor="assignRdcMember2Select" className="block text-sm font-medium text-slate-600 mb-1.5">DRC Member 2</label>
                                <select 
                                  id="assignRdcMember2Select"
                                  name="assignRdcMember2Select"
                                  value={formData.rdcMember2Id || ''} 
                                  onChange={(e) => setFormData({ ...formData, rdcMember2Id: e.target.value })} 
                                  className="w-full px-4 py-2 rounded-[5px] border border-blue-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                                >
                                  <option value="">-- Select DRC Member 2 --</option>
                                  {rdcMembers
                                    .filter(m => !formData.rdcMember1Id || m.id !== formData.rdcMember1Id)
                                    .map(m => <option key={m.id} value={m.id}>{m.name} ({m.email})</option>)}
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                  </div>
                </div>
              </div>
            </fieldset>
              <div className="px-6 md:px-8 py-5 border-t border-border bg-background/50 flex justify-end shrink-0">
                {canEditProfile && (
                  <button
                    type="submit"
                    disabled={submitting}
                    aria-label="Save profile details"
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-primary hover:bg-primary-hover rounded-[5px] shadow-sm hover:shadow transition-all disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {submitting ? 'Saving...' : 'Save Profile'}
                  </button>
                )}
              </div>
            </form>
          )}

          {activeTab === 'matriculation' && (
            <MatriculationView 
              scholarId={formData.id || scholarIdParam} 
              onDocumentsChange={() => checkMatriculationStatus(formData.id || scholarIdParam, scholarDetails?.mode)}
            />
          )}
          {activeTab === 'exams' && (
            <ExamsView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              onExamsChange={() => checkExamsStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'drc-presentation' && (
            <PresentationView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              type="DRC" 
              onPresentationChange={() => checkPresentationsStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'src-presentation' && (
            <PresentationView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              type="SRC" 
              subtitle="Research Plan Approval" 
              onPresentationChange={() => checkPresentationsStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'sem-progress' && (
            <SemProgressView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              onReportsChange={() => checkSemProgressStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'drc-thesis' && (
            <PresentationView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              type="DRC_THESIS" 
              subtitle="Thesis Submission" 
              onPresentationChange={() => checkPresentationsStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'src-thesis' && (
            <PresentationView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              type="SRC_THESIS" 
              subtitle="Thesis Submission" 
              onPresentationChange={() => checkPresentationsStatus(formData.id || scholarIdParam)}
            />
          )}
          {activeTab === 'award' && (
            <AwardView 
              scholarId={formData.id || scholarIdParam} 
              currentUser={currentUser} 
              scholarDetails={scholarDetails}
              onScholarUpdate={() => {
                fetchScholar();
                checkAwardStatus(formData.id || scholarIdParam);
              }}
              onAlertChange={(alertActive) => setHasAwardAlert(alertActive)}
            />
          )}

        </div>
      </div>
    </div>
  );
}
