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

  let whereClause = {};
  if (auth.role === 'HOD' && auth.departmentId) {
    whereClause = { id: auth.departmentId };
  } else if ((auth.role === 'COORDINATOR' || auth.role === 'DEAN') && auth.schoolId) {
    whereClause = { schoolId: auth.schoolId };
  }

  const departments = await prisma.department.findMany({
    where: whereClause,
    include: {
      school: true,
      _count: {
        select: { scholars: true, courses: true, users: { where: { role: { name: 'HOD' } } } }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  let schoolsWhere: any = {};
  if (auth.role === 'HOD') {
    let hodSchoolId = auth.schoolId as string | undefined;
    if (!hodSchoolId && auth.departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: auth.departmentId as string }, select: { schoolId: true } });
      hodSchoolId = dept?.schoolId;
    }
    if (hodSchoolId) schoolsWhere = { id: hodSchoolId };
  } else if ((auth.role === 'COORDINATOR' || auth.role === 'DEAN') && auth.schoolId) {
    schoolsWhere = { id: auth.schoolId };
  }

  const schools = await prisma.school.findMany({
    where: schoolsWhere,
    orderBy: { schoolName: 'asc' }
  });

  return NextResponse.json({ departments, schools });
}

export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth || !['SUPER_ADMIN', 'RDC_ADMIN', 'VC', 'DEAN', 'DEAN_RESEARCH', 'COORDINATOR'].includes(auth.role as string)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const data = await req.json();
    const { departmentCode, departmentName, status, schoolId } = data;

    const codeVal = validateText(departmentCode, { fieldName: 'Department Code', maxLength: 30 });
    if (!codeVal.isValid) return NextResponse.json({ error: codeVal.error }, { status: 400 });

    const nameVal = validateText(departmentName, { fieldName: 'Department Name', maxLength: 150 });
    if (!nameVal.isValid) return NextResponse.json({ error: nameVal.error }, { status: 400 });

    const schoolVal = validateId(schoolId, 'School ID');
    if (!schoolVal.isValid) return NextResponse.json({ error: schoolVal.error }, { status: 400 });

    const newDept = await prisma.department.create({
      data: {
        departmentCode: codeVal.value!,
        departmentName: nameVal.value!,
        status: status || 'ACTIVE',
        schoolId: schoolVal.value!
      }
    });

    return NextResponse.json({ message: 'Department created', department: newDept });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}