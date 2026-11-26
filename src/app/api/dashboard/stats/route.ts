import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import prisma from '@/lib/prisma';
import { stripSensitiveUserData } from '@/lib/validation';

const secretKey = process.env.JWT_SECRET || 'super-secret-fallback-key-change-in-production';
const key = new TextEncoder().encode(secretKey);

export async function GET(request: NextRequest) {
  const token = request.cookies.get('auth-token')?.value;

  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { payload } = await jwtVerify(token, key);
    
    // Always trust DB as source of truth to avoid stale JWT bugs
    const user = await prisma.user.findUnique({
      where: { id: payload.id as string },
      select: { id: true, name: true, email: true, role: true, schoolId: true, departmentId: true }
    });

    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const roleName = user.role.name;
    const schoolId = user.schoolId;

    // Scholar / Student specific dashboard data (Show only logged-in scholar's info & activities)
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      const scholar = await prisma.scholar.findFirst({
        where: { email: user.email },
        include: {
          school: true,
          department: true,
          supervisor: { include: { supervisor: true } },
          courses: { include: { course: true } },
          documents: { orderBy: { updatedAt: 'desc' } },
          presentations: { orderBy: { updatedAt: 'desc' } },
          verifications: { include: { verifiedBy: true }, orderBy: { createdAt: 'desc' } },
          exams: { include: { course: true }, orderBy: { updatedAt: 'desc' } },
          results: { include: { exam: { include: { course: true } } }, orderBy: { createdAt: 'desc' } }
        }
      });

      if (!scholar) {
        return NextResponse.json({
          name: user.name || 'Scholar',
          isScholar: true,
          stats: [],
          recentActivities: [],
          scholarInfo: null
        });
      }

      const submittedDocsCount = scholar.documents.filter((d: any) => d.isSubmitted).length;
      const totalDocsCount = Math.max(scholar.documents.length, 10);
      const passedResultsCount = scholar.results.filter((r: any) => r.result === 'PASS').length;
      const scheduledExamsCount = scholar.exams.filter((e: any) => e.status === 'SCHEDULED').length;

      const stats = [
        { 
          label: 'Matriculation Documents', 
          value: `${submittedDocsCount}/${totalDocsCount}`, 
          change: 0, 
          icon: 'FileCheck' 
        },
        { 
          label: 'Pre Ph.D Courses', 
          value: scholar.courses.length, 
          change: 0, 
          icon: 'BookOpen' 
        },
        { 
          label: 'Exams & Results', 
          value: `${passedResultsCount} Passed${scheduledExamsCount > 0 ? ` (${scheduledExamsCount} Exam)` : ''}`, 
          change: 0, 
          icon: 'Award' 
        },
        { 
          label: 'Presentations', 
          value: scholar.presentations.length, 
          change: 0, 
          icon: 'MonitorPlay' 
        },
      ];

      // Fetch Audit logs for this scholar
      const auditLogs = await prisma.auditLog.findMany({
        where: {
          OR: [
            { entityId: scholar.id },
            { userId: user.id }
          ]
        },
        orderBy: { createdAt: 'desc' },
        take: 15
      });

      const activities: any[] = [];

      for (const log of auditLogs) {
        let title = log.action.replace(/_/g, ' ');
        if (log.action === 'ASSIGN_DEAN_NOMINEES') title = 'Dean Research Nominees Assigned';
        else if (log.action === 'ASSIGN_VC_NOMINEES') title = 'VC Nominees Assigned';
        else if (log.action === 'ASSIGN_EXTERNAL_EXPERTS') title = 'External Experts Assigned';
        else if (log.action === 'UPDATE_MATRICULATION') title = 'Matriculation Details Updated';
        else if (log.action === 'VERIFY_MATRICULATION') title = 'Matriculation Verified';

        activities.push({
          id: `audit-${log.id}`,
          title,
          description: log.newValue || `${log.entity} details updated`,
          date: log.createdAt,
          type: 'AUDIT',
          badge: 'Update'
        });
      }

      for (const p of scholar.presentations) {
        const typeLabel = p.type === 'DRC'
          ? 'DRC Presentation (Research Plan)'
          : p.type === 'SRC'
          ? 'SRC Presentation (Research Plan)'
          : p.type === 'DRC_THESIS'
          ? 'DRC Thesis Presentation'
          : p.type === 'SRC_THESIS'
          ? 'SRC Thesis Presentation'
          : p.type;

        activities.push({
          id: `pres-${p.id}`,
          title: `${typeLabel} Updated`,
          description: `Verification: ${p.verificationStatus} • Nominees Status: ${p.nomineesStatus}${p.presentationDate ? ` • Date: ${p.presentationDate}` : ''}`,
          date: p.updatedAt,
          type: 'PRESENTATION',
          badge: 'Presentation'
        });
      }

      for (const v of scholar.verifications) {
        activities.push({
          id: `verif-${v.id}`,
          title: `${v.stage} Stage Verification`,
          description: `Status: ${v.status}${v.remarks ? ` • ${v.remarks}` : ''}${v.verifiedBy ? ` (by ${v.verifiedBy.name})` : ''}`,
          date: v.verifiedAt || v.createdAt,
          type: 'VERIFICATION',
          badge: 'Verification'
        });
      }

      for (const r of scholar.results) {
        activities.push({
          id: `res-${r.id}`,
          title: `Result Published: ${r.exam.course.courseName}`,
          description: `Score: ${r.marksObtained}/${r.maximumMarks} (${r.result}) • Verification: ${r.verificationStatus}`,
          date: r.updatedAt || r.createdAt,
          type: 'RESULT',
          badge: r.result === 'PASS' ? 'Passed' : 'Result'
        });
      }

      for (const e of scholar.exams) {
        activities.push({
          id: `exam-${e.id}`,
          title: `Exam Scheduled: ${e.course.courseName}`,
          description: `Date: ${new Date(e.examDate).toLocaleDateString()} • Timing: ${e.startTime} - ${e.endTime}`,
          date: e.createdAt,
          type: 'EXAM',
          badge: 'Exam'
        });
      }

      if (scholar.supervisor) {
        activities.push({
          id: `sup-${scholar.supervisor.id}`,
          title: 'Supervisor Assigned',
          description: `Assigned Supervisor: ${scholar.supervisor.supervisor.name} (${scholar.supervisor.supervisor.email})`,
          date: scholar.supervisor.assignedAt || scholar.supervisor.createdAt,
          type: 'SUPERVISOR',
          badge: 'Supervisor'
        });
      }

      // Award Doc & Progress Status
      const awardDoc = await prisma.scholarDocument.findFirst({
        where: {
          scholarId: scholar.id,
          documentType: "AWARD"
        },
        orderBy: { updatedAt: "desc" }
      });

      let awardData: any = {};
      if (awardDoc?.remarks) {
        try { awardData = JSON.parse(awardDoc.remarks); } catch {}
      }

      const awardedProgressStatus = 
        scholar.status === 'AWARDED' ? 'Awarded' :
        awardData.phdStatus === 'AWARDED' ? 'Awarded' :
        awardData.phdStatus === 'THESIS_SUBMITTED' ? 'Thesis Submitted' :
        awardData.phdStatus === 'WITHDRAW' ? 'Withdrawn' :
        awardData.phdStatus === 'NA' ? 'N/A' :
        (scholar.status === 'ACTIVE' ? 'In Progress (Active)' : scholar.status || 'In Progress');

      const PRE_PHD_CREDITS: Record<string, number> = {
        PHD101: 4,
        PHD601: 2,
        PHD602: 2,
        PHD211: 2,
        PHD620: 4,
      };

      // Map subjects/courses and their exam dates
      const subjectsWithExams: any[] = (scholar.courses || []).map((sc: any) => {
        const course = sc.course;
        const exam = scholar.exams.find((e: any) => e.courseId === course.id);
        const result = scholar.results.find((r: any) => r.courseId === course.id);

        return {
          id: course.id,
          code: course.courseCode,
          name: course.courseName,
          credits: PRE_PHD_CREDITS[course.courseCode] ?? course.credits ?? null,
          hasExam: Boolean(exam && exam.examDate),
          examDate: exam?.examDate ? new Date(exam.examDate).toISOString() : null,
          examTime: (exam?.startTime && exam?.endTime) ? `${exam.startTime} - ${exam.endTime}` : (exam?.startTime || null),
          examType: exam?.examType || 'REGULAR',
          examStatus: exam?.status || 'NOT_ASSIGNED',
          result: result ? {
            marks: `${result.marksObtained}/${result.maximumMarks}`,
            status: result.result
          } : null
        };
      });

      for (const e of scholar.exams) {
        if (!subjectsWithExams.some((s: any) => s.id === e.courseId) && e.course) {
          const result = scholar.results.find((r: any) => r.courseId === e.course.id);
          subjectsWithExams.push({
            id: e.course.id,
            code: e.course.courseCode,
            name: e.course.courseName,
            credits: PRE_PHD_CREDITS[e.course.courseCode] ?? e.course.credits ?? null,
            hasExam: Boolean(e.examDate),
            examDate: e.examDate ? new Date(e.examDate).toISOString() : null,
            examTime: (e.startTime && e.endTime) ? `${e.startTime} - ${e.endTime}` : (e.startTime || null),
            examType: e.examType || 'REGULAR',
            examStatus: e.status || 'SCHEDULED',
            result: result ? {
              marks: `${result.marksObtained}/${result.maximumMarks}`,
              status: result.result
            } : null
          });
        }
      }

      activities.push({
        id: `reg-${scholar.id}`,
        title: 'Ph.D. Scholar Registration',
        description: `Enrolled in ${scholar.program || 'Ph.D. Program'} • System ID: ${scholar.scholarId}`,
        date: scholar.createdAt,
        type: 'REGISTRATION',
        badge: 'Enrolled'
      });

      // Sort by date descending
      activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      return NextResponse.json({
        name: `${scholar.firstName} ${scholar.lastName}`,
        isScholar: true,
        stats,
        recentActivities: activities.slice(0, 10),
        scholarInfo: {
          id: scholar.id,
          scholarId: scholar.scholarId,
          enrollmentNumber: scholar.enrollmentNumber,
          fullName: `${scholar.firstName} ${scholar.lastName}`,
          email: scholar.email,
          schoolName: scholar.school?.schoolName || 'N/A',
          departmentName: scholar.department?.departmentName || 'N/A',
          program: scholar.program || 'Ph.D.',
          mode: scholar.mode || 'FULL_TIME',
          supervisorName: scholar.supervisor?.supervisor?.name || null,
          supervisorEmail: scholar.supervisor?.supervisor?.email || null,
          admissionDate: scholar.admissionDate || scholar.createdAt,
          subjects: subjectsWithExams,
          awardedProgressStatus,
          awardDetails: {
            thesisDate: awardData.thesisDate || null,
            defanceVivaDate: awardData.defanceVivaDate || awardData.vivaDate || null,
            daysCompleted: awardData.daysCompleted || 0,
            daysRemaining: awardData.daysRemaining || 60,
            isExpired: Boolean(awardData.isExpired)
          }
        }
      });
    }

    let schools = await prisma.school.count();
    let departments = await prisma.department.count();
    let courses = await prisma.course.count();
    let supervisors = await prisma.user.count({ where: { role: { name: 'SUPERVISOR' } } });
    let scholars = await prisma.scholar.count();

    if ((roleName === 'COORDINATOR' || roleName === 'DEAN') && schoolId) {
      departments = await prisma.department.count({ where: { schoolId: schoolId as string } });
      courses = await prisma.course.count({ where: { department: { schoolId: schoolId as string } } });
      scholars = await prisma.scholar.count({ where: { schoolId: schoolId as string } });
      supervisors = await prisma.user.count({ 
        where: { 
          role: { name: 'SUPERVISOR' },
          schoolId: schoolId as string 
        } 
      });
    } else if (roleName === 'HOD' && user.departmentId) {
      courses = await prisma.course.count({ where: { departmentId: user.departmentId as string } });
      scholars = await prisma.scholar.count({ where: { departmentId: user.departmentId as string } });
      supervisors = await prisma.user.count({ 
        where: { 
          role: { name: 'SUPERVISOR' },
          departmentId: user.departmentId as string 
        } 
      });
    }

    if (roleName === 'SUPERVISOR') {
      scholars = await prisma.scholar.count({ where: { supervisor: { supervisorId: user.id } } });
    }

    let stats = [];

    if (roleName === 'COORDINATOR' || roleName === 'DEAN') {
      stats = [
        { label: 'Departments', value: departments, change: 0, icon: 'Briefcase' },
        { label: 'Courses', value: courses, change: 0, icon: 'BookOpen' },
        { label: 'Supervisors', value: supervisors, change: 0, icon: 'UserCheck' },
        { label: 'Ph.D. Scholars', value: scholars, change: 0, icon: 'GraduationCap' },
      ];
    } else if (roleName === 'HOD') {
      stats = [
        { label: 'Courses', value: courses, change: 0, icon: 'BookOpen' },
        { label: 'Supervisors', value: supervisors, change: 0, icon: 'UserCheck' },
        { label: 'Ph.D. Scholars', value: scholars, change: 0, icon: 'GraduationCap' },
      ];
    } else if (roleName === 'SUPERVISOR') {
      stats = [
        { label: 'My Ph.D. Scholars', value: scholars, change: 0, icon: 'GraduationCap' },
      ];
    } else {
      stats = [
        { label: 'Total Schools', value: schools, change: 0, icon: 'Building2' },
        { label: 'Departments', value: departments, change: 0, icon: 'Briefcase' },
        { label: 'Courses', value: courses, change: 0, icon: 'BookOpen' },
        { label: 'Supervisors', value: supervisors, change: 0, icon: 'UserCheck' },
        { label: 'Ph.D. Scholars', value: scholars, change: 0, icon: 'GraduationCap' },
      ];
    }

    let recentScholarsWhere: any = {};
    if ((roleName === 'COORDINATOR' || roleName === 'DEAN') && schoolId) {
      recentScholarsWhere = { schoolId: schoolId as string };
    } else if (roleName === 'HOD' && user.departmentId) {
      recentScholarsWhere = { departmentId: user.departmentId as string };
    } else if (roleName === 'SUPERVISOR') {
      recentScholarsWhere = { supervisor: { supervisorId: user.id } };
    }

    const recentScholars = await prisma.scholar.findMany({
      where: recentScholarsWhere,
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: { department: true }
    });

    let recentUsersWhere: any = {};
    if ((roleName === 'COORDINATOR' || roleName === 'DEAN') && schoolId) {
      recentUsersWhere = { schoolId: schoolId as string };
    } else if (roleName === 'HOD' && user.departmentId) {
      recentUsersWhere = { departmentId: user.departmentId as string };
    }

    const recentUsers = await prisma.user.findMany({
      where: recentUsersWhere,
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: { role: true }
    });

    // Count pending verifications generically across the system (e.g., pending scholars)
    const pendingVerifications = await prisma.scholar.count({
      where: { matriculationStatus: 'PENDING_APPROVAL' }
    });

    // Add pendingVerifications as a stat card for admin
    if (roleName === 'SUPER_ADMIN' || roleName === 'RDC_ADMIN') {
      stats.unshift({ label: 'Pending Approvals', value: pendingVerifications, change: 0, icon: 'BookOpen' });
    }

    // School-wise scholars distribution analytics for VC, RDC_ADMIN, SUPER_ADMIN, ADMIN
    let schoolScholarStats: any[] = [];
    const isAnalyticsViewer = ['VC', 'RDC_ADMIN', 'SUPER_ADMIN', 'ADMIN'].includes(roleName);

    if (isAnalyticsViewer) {
      const schoolsList = await prisma.school.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          schoolCode: true,
          schoolName: true,
        },
        orderBy: { schoolCode: 'asc' }
      });

      const scholarsList = await prisma.scholar.findMany({
        select: {
          id: true,
          schoolId: true,
          status: true,
          documents: {
            where: { documentType: 'AWARD' },
            select: { remarks: true },
            take: 1
          }
        }
      });

      const schoolStatsMap: Record<string, {
        schoolId: string;
        schoolCode: string;
        schoolName: string;
        total: number;
        byStatus: Record<string, number>;
      }> = {};

      for (const s of schoolsList) {
        schoolStatsMap[s.id] = {
          schoolId: s.id,
          schoolCode: s.schoolCode,
          schoolName: s.schoolName,
          total: 0,
          byStatus: {
            ALL: 0,
            ACTIVE: 0,
            THESIS_SUBMITTED: 0,
            AWARDED: 0,
            WITHDRAW: 0,
            INACTIVE: 0,
          }
        };
      }

      for (const sc of scholarsList) {
        if (!sc.schoolId || !schoolStatsMap[sc.schoolId]) continue;

        let awardData: any = null;
        if (sc.documents && sc.documents[0]?.remarks) {
          try {
            awardData = JSON.parse(sc.documents[0].remarks);
          } catch {
            awardData = null;
          }
        }

        const pStatus = awardData?.phdStatus || awardData?.progressStatus;
        let category = 'ACTIVE';

        if (pStatus === 'AWARDED' || sc.status === 'AWARDED') {
          category = 'AWARDED';
        } else if (pStatus === 'THESIS_SUBMITTED') {
          category = 'THESIS_SUBMITTED';
        } else if (pStatus === 'WITHDRAW' || sc.status === 'WITHDRAW' || sc.status === 'WITHDRAWN') {
          category = 'WITHDRAW';
        } else if (sc.status === 'INACTIVE' || pStatus === 'INACTIVE') {
          category = 'INACTIVE';
        } else {
          category = 'ACTIVE';
        }

        const entry = schoolStatsMap[sc.schoolId];
        entry.total += 1;
        entry.byStatus.ALL += 1;
        entry.byStatus[category] = (entry.byStatus[category] || 0) + 1;
      }

      schoolScholarStats = Object.values(schoolStatsMap);
    }

    return NextResponse.json({
      name: user.name || 'User',
      role: roleName,
      canViewAnalytics: isAnalyticsViewer,
      schoolScholarStats: isAnalyticsViewer ? schoolScholarStats : undefined,
      stats,
      recentScholars,
      recentUsers: stripSensitiveUserData(recentUsers)
    });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
  }
}