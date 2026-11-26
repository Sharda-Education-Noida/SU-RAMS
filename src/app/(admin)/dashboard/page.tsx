'use client';

import { 
  Building2, 
  Briefcase, 
  BookOpen, 
  UserCheck, 
  GraduationCap, 
  Users,
  FileCheck,
  Award,
  MonitorPlay,
  Calendar,
  Clock,
  Activity,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { formatNumber, timeAgo, formatRoleName } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { useLayoutStore } from '@/store/useLayoutStore';
import Link from 'next/link';
import SchoolScholarsChart, { SchoolStat } from '@/components/dashboard/SchoolScholarsChart';
import SchoolScholarsPie3D from '@/components/dashboard/SchoolScholarsPie3D';

const iconMap: Record<string, any> = {
  Building2,
  Briefcase,
  BookOpen,
  UserCheck,
  GraduationCap,
  Users,
  FileCheck,
  Award,
  MonitorPlay,
  Calendar,
  Clock,
  Activity,
  CheckCircle2
};

const statColors = [
  { bg: 'bg-primary-light', text: 'text-primary' },
  { bg: 'bg-success-light', text: 'text-success' },
  { bg: 'bg-warning-light', text: 'text-warning' },
  { bg: 'bg-info-light', text: 'text-info' },
];

export default function DashboardPage() {
  const setHeader = useLayoutStore((state) => state.setHeader);
  const resetHeader = useLayoutStore((state) => state.resetHeader);

  const [data, setData] = useState<{
    name: string;
    role?: string;
    canViewAnalytics?: boolean;
    schoolScholarStats?: SchoolStat[];
    isScholar?: boolean;
    stats: any[];
    recentScholars?: any[];
    recentUsers?: any[];
    recentActivities?: any[];
    scholarInfo?: any;
  } | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/dashboard/stats')
      .then(res => res.json())
      .then(resData => {
        if (resData.stats) {
          setData(resData);
        }
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const today = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    if (data?.name) {
      setHeader(`Welcome back, ${data.name}`, today);
    } else {
      setHeader('Dashboard', today);
    }

    return () => resetHeader();
  }, [data?.name, setHeader, resetHeader]);

  if (loading) {
    return <div className="p-6 text-center text-muted text-sm">Loading dashboard data...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${data?.stats?.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-4 xl:grid-cols-5'} gap-4`}>
        {(data?.stats || []).map((stat, index) => {
          const IconComponent = iconMap[stat.icon] || Users;
          const colors = statColors[index % statColors.length];

          return (
            <div
              key={stat.label}
              className="bg-surface rounded-xl shadow-sm border border-border p-6 hover:shadow-md transition-shadow duration-200"
            >
              <div className="flex items-start justify-between">
                <div className={`p-2.5 rounded-[5px] ${colors.bg}`}>
                  <IconComponent className={`w-5 h-5 ${colors.text}`} />
                </div>
              </div>
              <p className="text-sm text-muted mt-3">{stat.label}</p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {typeof stat.value === 'number' ? formatNumber(stat.value) : stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* School-wise Scholars Distribution Pillar Graph & 2D Pie Distribution (Exclusively for VC, RDC Admin, and Super Admin) */}
      {!data?.isScholar && data?.canViewAnalytics && data?.schoolScholarStats && data.schoolScholarStats.length > 0 && (
        <>
          <SchoolScholarsChart data={data.schoolScholarStats} />
          <SchoolScholarsPie3D data={data.schoolScholarStats} />
        </>
      )}

      {data?.isScholar ? (
        /* Scholar Specific View: Shows only logged-in scholar's Recent Activities on Left, and Supervisor, Course & Exam Details on Right */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Left Column: Recent Activities of Logged-in Scholar */}
          <div className="bg-surface rounded-xl shadow-sm border border-border p-6 flex flex-col min-h-[460px]">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <Activity className="w-5 h-5 text-primary" />
                Recent Activities
              </h2>
              <span className="text-xs text-muted font-medium bg-background px-2.5 py-1 rounded-md border border-border">
                {data.recentActivities?.length || 0} updates
              </span>
            </div>

            <div className="flex-1 overflow-x-auto">
              {(!data.recentActivities || data.recentActivities.length === 0) ? (
                <div className="py-20 text-center text-sm text-muted">
                  No recent activities recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.recentActivities.map((act: any) => {
                    const badgeColor =
                      act.badge === 'Passed' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      act.badge === 'Presentation' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                      act.badge === 'Verification' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                      act.badge === 'Exam' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                      'bg-slate-50 text-slate-700 border-slate-200';

                    return (
                      <div
                        key={act.id}
                        className="p-3.5 rounded-lg border border-border bg-background hover:bg-surface-hover/50 transition-all flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-foreground">
                              {act.title}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${badgeColor}`}>
                              {act.badge}
                            </span>
                          </div>
                          <p className="text-xs text-muted line-clamp-2">
                            {act.description}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="text-xs text-muted font-medium whitespace-nowrap">
                            {timeAgo(act.date)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column (replaces Recently Added Users): Supervisor, Course, Department, Subjects Exam Date, Award Progress Status */}
          <div className="bg-surface rounded-xl shadow-sm border border-border p-6 flex flex-col justify-between min-h-[460px] space-y-6">
            <div className="space-y-5">
              
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-primary" />
                  Supervisor & Academic Details
                </h2>
                {data.scholarInfo?.awardedProgressStatus && (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded border uppercase tracking-wider ${
                    data.scholarInfo.awardedProgressStatus === 'Awarded'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : data.scholarInfo.awardedProgressStatus === 'Thesis Submitted'
                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {data.scholarInfo.awardedProgressStatus}
                  </span>
                )}
              </div>

              {data.scholarInfo ? (
                <div className="space-y-4">
                  
                  {/* Supervisor & Department Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Supervisor Card */}
                    <div className="p-3.5 bg-background rounded-lg border border-border">
                      <span className="text-[10px] uppercase font-bold text-muted tracking-wider block mb-1">
                        Supervisor
                      </span>
                      {data.scholarInfo.supervisorName ? (
                        <>
                          <p className="text-sm font-bold text-foreground truncate">
                            {data.scholarInfo.supervisorName}
                          </p>
                          {data.scholarInfo.supervisorEmail && (
                            <p className="text-xs text-muted truncate mt-0.5">
                              {data.scholarInfo.supervisorEmail}
                            </p>
                          )}
                          <span className="inline-block mt-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.2 rounded border border-emerald-200">
                            Assigned
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-amber-600 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200 inline-block">
                          Pending Assignment
                        </span>
                      )}
                    </div>

                    {/* Department & Program Card */}
                    <div className="p-3.5 bg-background rounded-lg border border-border">
                      <span className="text-[10px] uppercase font-bold text-muted tracking-wider block mb-1">
                        Department & School
                      </span>
                      <p className="text-sm font-bold text-foreground truncate">
                        {data.scholarInfo.departmentName}
                      </p>
                      <p className="text-xs text-muted truncate mt-0.5">
                        {data.scholarInfo.schoolName}
                      </p>
                      <span className="inline-block mt-1 text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.2 rounded border border-primary/20">
                        {data.scholarInfo.program} • {String(data.scholarInfo.mode || '').toLowerCase().replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Subjects and Exam Date (if assigned) */}
                  <div className="bg-background rounded-lg border border-border p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] uppercase font-bold text-foreground flex items-center gap-1.5 tracking-wider">
                        <BookOpen className="w-3.5 h-3.5 text-primary" />
                        Subjects & Exam Schedule
                      </span>
                      <span className="text-[10px] text-muted font-medium">
                        {(data.scholarInfo.subjects || []).length} Course Work Subjects
                      </span>
                    </div>

                    {(!data.scholarInfo.subjects || data.scholarInfo.subjects.length === 0) ? (
                      <p className="text-xs text-muted italic py-2">No course work subjects allocated yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                        {data.scholarInfo.subjects.map((subj: any) => (
                          <div 
                            key={subj.id}
                            className="p-2.5 rounded-md border border-border bg-surface text-xs flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-foreground truncate">
                                {subj.name}
                              </p>
                              <span className="text-[10px] font-mono text-muted uppercase">
                                Code: {subj.code || 'N/A'}{subj.credits ? ` • ${subj.credits} Credits` : ''}
                              </span>
                            </div>

                            <div className="text-right shrink-0">
                              {subj.hasExam ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    <Calendar className="w-3 h-3 text-emerald-600" />
                                    {new Date(subj.examDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </span>
                                  {subj.examTime && (
                                    <p className="text-[10px] text-muted">{subj.examTime}</p>
                                  )}
                                  {subj.result && (
                                    <span className="text-[10px] font-bold text-primary block">
                                      {subj.result.status} ({subj.result.marks})
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-block text-[10px] text-muted font-medium bg-background px-2 py-0.5 rounded border border-border">
                                  Exam Date Not Assigned
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Awarded Progress Status Details */}
                  <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-primary tracking-wider block">
                        Ph.D. Award & Defense Status
                      </span>
                      <p className="font-semibold text-foreground mt-0.5">
                        {data.scholarInfo.awardedProgressStatus}
                      </p>
                      {data.scholarInfo.awardDetails?.thesisDate && (
                        <p className="text-[11px] text-muted mt-0.5">
                          Thesis Date: {new Date(data.scholarInfo.awardDetails.thesisDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                      {data.scholarInfo.awardDetails?.defanceVivaDate && (
                        <p className="text-[11px] text-muted">
                          Defense Viva: {new Date(data.scholarInfo.awardDetails.defanceVivaDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="font-mono text-[11px] font-bold text-primary bg-surface px-2 py-1 rounded border border-primary/30 inline-block">
                        ID: {data.scholarInfo.scholarId}
                      </span>
                    </div>
                  </div>

                </div>
              ) : (
                <p className="text-xs text-muted">No scholar profile found for this account.</p>
              )}
            </div>

            {/* Quick Action Button */}
            {data.scholarInfo?.id && (
              <div className="pt-3 border-t border-border">
                <Link
                  href={`/scholars/${data.scholarInfo.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[5px] bg-primary hover:bg-primary-hover text-white font-semibold text-xs transition-colors shadow-2xs cursor-pointer"
                >
                  Go to My Ph.D. Profile & Submissions
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

        </div>
      ) : (
        /* Admins / Supervisors / Staff View: Shows university stats, recent scholars and users */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Recent Scholars */}
          <div className="bg-surface rounded-xl shadow-sm border border-border p-6 flex flex-col min-h-[400px]">
            <h2 className="text-lg font-semibold text-foreground mb-5 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              Recently Registered Scholars
            </h2>
            <div className="overflow-x-auto flex-1">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-light">
                    <th className="text-left text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">Scholar</th>
                    <th className="text-left text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">Program</th>
                    <th className="text-right text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.recentScholars?.map((scholar) => (
                    <tr
                      key={scholar.id}
                      className="border-b border-border-light last:border-0 hover:bg-surface-hover transition-colors"
                    >
                      <td className="py-3 px-2">
                        <p className="text-sm font-semibold text-foreground truncate max-w-[200px]">
                          {scholar.firstName} {scholar.lastName}
                        </p>
                        <p className="text-xs text-muted truncate max-w-[200px]">{scholar.email}</p>
                      </td>
                      <td className="py-3 px-2">
                        <p className="text-sm font-medium text-foreground">{scholar.program || 'N/A'}</p>
                        <p className="text-xs text-muted">{scholar.department?.departmentCode || 'No Dept'}</p>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <span className="text-sm text-muted">{timeAgo(scholar.createdAt)}</span>
                      </td>
                    </tr>
                  ))}
                  {(!data?.recentScholars || data.recentScholars.length === 0) && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-sm text-muted">No recent scholars found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Users */}
          <div className="bg-surface rounded-xl shadow-sm border border-border p-6 flex flex-col min-h-[400px]">
            <h2 className="text-lg font-semibold text-foreground mb-5 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-primary" />
              Recently Added Users
            </h2>
            <div className="overflow-x-auto flex-1">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-light">
                    <th className="text-left text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">User</th>
                    <th className="text-left text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">Role</th>
                    <th className="text-right text-xs font-semibold text-muted uppercase tracking-wide pb-3 px-2">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.recentUsers?.map((user) => (
                    <tr
                      key={user.id}
                      className="border-b border-border-light last:border-0 hover:bg-surface-hover transition-colors"
                    >
                      <td className="py-3 px-2">
                        <p className="text-sm font-semibold text-foreground truncate max-w-[200px]">
                          {user.name}
                        </p>
                        <p className="text-xs text-muted truncate max-w-[200px]">{user.email}</p>
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[5px] text-xs font-semibold bg-primary-light text-primary border border-primary/20 whitespace-nowrap">
                          {formatRoleName(user.role?.name)}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <span className="text-sm text-muted whitespace-nowrap">{timeAgo(user.createdAt)}</span>
                      </td>
                    </tr>
                  ))}
                  {(!data?.recentUsers || data.recentUsers.length === 0) && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-sm text-muted">No recent users found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
