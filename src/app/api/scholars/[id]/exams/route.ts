import { NextRequest, NextResponse } from "next/server";
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const secretKey = process.env.JWT_SECRET || 'super-secret-fallback-key-change-in-production';
const key = new TextEncoder().encode(secretKey);

async function checkAuth(req: NextRequest) {
  const token = req.cookies.get('auth-token')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    return payload;
  } catch (error) {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    const scholar = await prisma.scholar.findUnique({ where: { id }, select: { email: true, schoolId: true, departmentId: true } });
    if (!scholar) return NextResponse.json({ error: "Scholar not found" }, { status: 404 });

    const roleName = auth.role as string;
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      if (scholar.email !== auth.email) {
        return NextResponse.json({ error: "Forbidden: You cannot access other scholars' exams." }, { status: 403 });
      }
    }

    // Role-based scoping: DEAN and COORDINATOR can only view scholars from their own school
    if (roleName === 'DEAN' || roleName === 'COORDINATOR') {
      const user = await prisma.user.findUnique({
        where: { id: auth.id as string },
        select: { schoolId: true }
      });
      const userSchoolId = user?.schoolId || (auth.schoolId as string);
      if (userSchoolId && scholar.schoolId !== userSchoolId) {
        return NextResponse.json({ error: "Forbidden: You can only view scholars from your own school." }, { status: 403 });
      }
    }

    // Role-based scoping: HOD can only view scholars from their own department
    if (roleName === 'HOD') {
      const user = await prisma.user.findUnique({
        where: { id: auth.id as string },
        select: { departmentId: true }
      });
      const userDepartmentId = user?.departmentId || (auth.departmentId as string);
      if (userDepartmentId && scholar.departmentId !== userDepartmentId) {
        return NextResponse.json({ error: "Forbidden: You can only view scholars from your own department." }, { status: 403 });
      }
    }

    const exams = await prisma.exam.findMany({
      where: { scholarId: id },
      include: { course: true, results: true },
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json({ exams });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  if (!auth || !['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(auth.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await params;
    const data = await req.json();
    const { courseId, examDate, startTime, endTime, examType } = data;

    let finalCourseId = courseId;
    if (data.customCourseCode && data.customCourseName) {
      const code = String(data.customCourseCode).trim().toUpperCase();
      const name = String(data.customCourseName).trim();

      let course = await prisma.course.findUnique({
        where: { courseCode: code }
      });

      if (!course) {
        const scholar = await prisma.scholar.findUnique({
          where: { id },
          select: { departmentId: true }
        });

        let targetDeptId = scholar?.departmentId;
        if (!targetDeptId) {
          const firstDept = await prisma.department.findFirst();
          targetDeptId = firstDept?.id;
        }

        if (targetDeptId) {
          course = await prisma.course.create({
            data: {
              courseCode: code,
              courseName: name,
              credits: typeof data.credits === 'number' ? data.credits : 4,
              departmentId: targetDeptId,
              status: 'ACTIVE'
            }
          });
        }
      }
      if (course) {
        finalCourseId = course.id;
      }
    }

    if (!finalCourseId || !examDate || !startTime || !endTime || !examType) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const exam = await prisma.exam.create({
      data: {
        scholarId: id,
        courseId: finalCourseId,
        examDate: new Date(examDate),
        startTime,
        endTime,
        examType,
        createdById: auth.id as string
      },
      include: {
        course: true
      }
    });

    // Ensure scholar is enrolled in this course
    try {
      const existingEnrollment = await prisma.scholarCourse.findFirst({
        where: { scholarId: id, courseId: finalCourseId }
      });
      if (!existingEnrollment) {
        await prisma.scholarCourse.create({
          data: {
            scholarId: id,
            courseId: finalCourseId,
            status: 'PENDING_VERIFICATION'
          }
        });
      }
    } catch (e) {
      // non-blocking
    }

    return NextResponse.json({ message: "Exam scheduled", exam });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
