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
