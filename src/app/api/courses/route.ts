import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';
import { validateText, validateId } from '@/lib/validation';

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

export async function GET(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const PRE_PHD_CODES = ['PHD101', 'PHD601', 'PHD602', 'PHD211', 'PHD620'];

  let whereClause: any = {};
  if ((auth.role === 'COORDINATOR' || auth.role === 'DEAN') && auth.schoolId) {
    whereClause = {
      OR: [
        { department: { schoolId: auth.schoolId } },
        { courseCode: { in: PRE_PHD_CODES } },
        { courseCode: { startsWith: 'PHD' } }
      ]
    };
  } else if (auth.role === 'HOD' && auth.departmentId) {
    whereClause = {
      OR: [
        { departmentId: auth.departmentId },
        { courseCode: { in: PRE_PHD_CODES } },
        { courseCode: { startsWith: 'PHD' } }
      ]
    };
  }

  const courses = await prisma.course.findMany({
    where: whereClause,
    include: {
      department: true,
      _count: {
        select: { scholarCourses: true }
      }
    },
    orderBy: { courseCode: 'asc' }
  });

  const departments = await prisma.department.findMany({
    orderBy: { departmentName: 'asc' }
  });

  return NextResponse.json({ courses, departments });
}

export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth || !['SUPER_ADMIN', 'RDC_ADMIN', 'VC', 'DEAN', 'DEAN_RESEARCH', 'COORDINATOR', 'HOD'].includes(auth.role as string)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const data = await req.json();
    const { courseCode, courseName, status, departmentId } = data;

    const codeVal = validateText(courseCode, { fieldName: 'Course Code', maxLength: 30 });
    if (!codeVal.isValid) return NextResponse.json({ error: codeVal.error }, { status: 400 });

    const nameVal = validateText(courseName, { fieldName: 'Course Name', maxLength: 150 });
    if (!nameVal.isValid) return NextResponse.json({ error: nameVal.error }, { status: 400 });

    const deptVal = validateId(departmentId, 'Department ID');
    if (!deptVal.isValid) return NextResponse.json({ error: deptVal.error }, { status: 400 });

    const newCourse = await prisma.course.create({
      data: {
        courseCode: codeVal.value!,
        courseName: nameVal.value!,
        status: status || 'ACTIVE',
        departmentId: deptVal.value!
      }
    });

    return NextResponse.json({ message: 'Course created', course: newCourse });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}