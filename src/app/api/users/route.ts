import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { validateEmail, validateText, validateId, stripSensitiveUserData } from '@/lib/validation';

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

  // Only administrative and faculty roles can view user roster
  const ALLOWED_VIEW_ROLES = ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR', 'DEAN', 'HOD', 'VC', 'DEAN_RESEARCH'];
  if (!ALLOWED_VIEW_ROLES.includes(auth.role as string)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: {
      role: {
        name: {
          notIn: ['SCHOLAR']
        }
      }
    },
    include: { role: true, school: true, department: true },
    orderBy: { createdAt: 'desc' }
  });
  
  const schools = await prisma.school.findMany();
  const departments = await prisma.department.findMany();
  
  const roles = await prisma.role.findMany({
    where: {
      name: {
        notIn: ['SCHOLAR']
      }
    }
  });

  return NextResponse.json({ 
    users: stripSensitiveUserData(users), 
    schools, 
    departments, 
    roles 
  });
}

export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth || (auth.role !== 'SUPER_ADMIN' && auth.role !== 'RDC_ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const data = await req.json();
    const { name, email, password, roleId, schoolId, departmentId } = data;

    // Strict Input Validation
    const nameVal = validateText(name, { fieldName: 'Name', minLength: 2, maxLength: 100 });
    if (!nameVal.isValid) return NextResponse.json({ error: nameVal.error }, { status: 400 });

    const emailVal = validateEmail(email, 'Email');
    if (!emailVal.isValid) return NextResponse.json({ error: emailVal.error }, { status: 400 });

    const passwordVal = validateText(password, { fieldName: 'Password', minLength: 6, maxLength: 128 });
    if (!passwordVal.isValid) return NextResponse.json({ error: passwordVal.error }, { status: 400 });

    const roleIdVal = validateId(roleId, 'Role ID');
    if (!roleIdVal.isValid) return NextResponse.json({ error: roleIdVal.error }, { status: 400 });

    const safeEmail = emailVal.value!;
    const safeName = nameVal.value!;
    const safePassword = passwordVal.value!;

    const existingUser = await prisma.user.findUnique({ where: { email: safeEmail } });
    if (existingUser) {
      return NextResponse.json({ error: 'Email already exists' }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(safePassword, 10);
    const role = await prisma.role.findUnique({ where: { id: roleIdVal.value! } });

    if (!role) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    }

    let finalSchoolId = null;
    let finalDepartmentId = null;

    if (role.name === 'DEAN') {
      if (!schoolId) return NextResponse.json({ error: 'School is required for this role' }, { status: 400 });
      
      const existingDean = await prisma.user.findFirst({
        where: {
          schoolId: schoolId,
          role: { name: 'DEAN' }
        }
      });
      if (existingDean) {
        return NextResponse.json({ error: 'This School already has an assigned Dean' }, { status: 400 });
      }
      
      finalSchoolId = schoolId;
    } else if (role.name === 'COORDINATOR') {
      if (!schoolId) return NextResponse.json({ error: 'School is required for this role' }, { status: 400 });
      finalSchoolId = schoolId;
    } else if (role.name === 'HOD') {
      if (!departmentId) return NextResponse.json({ error: 'Department is required for this role' }, { status: 400 });
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      finalDepartmentId = departmentId;
      finalSchoolId = dept?.schoolId; // implicitly link to school
    } else if (role.name === 'VC' || role.name === 'RDC_ADMIN' || role.name === 'SUPER_ADMIN' || role.name === 'DEAN_RESEARCH') {
      finalSchoolId = null;
      finalDepartmentId = null;
    } else if (role.name === 'SUPERVISOR') {
      finalSchoolId = schoolId || null;
      finalDepartmentId = departmentId || null;
    } else {
       finalSchoolId = schoolId || null;
       finalDepartmentId = departmentId || null;
    }

    const newUser = await prisma.user.create({
      data: {
        name: safeName,
        email: safeEmail,
        passwordHash: hashedPassword,
        roleId: roleIdVal.value!,
        schoolId: finalSchoolId,
        departmentId: finalDepartmentId
      },
      include: { role: true, school: true, department: true }
    });

    return NextResponse.json({ message: 'User created successfully', user: stripSensitiveUserData(newUser) });
  } catch (error: any) {
    console.error('Error creating user:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
