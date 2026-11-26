import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';
import { validateEmail, validateText, validatePhone, validateId } from '@/lib/validation';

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

  // Get the full user to know their role and school/dept
  const user = await prisma.user.findUnique({
    where: { id: auth.id as string },
    include: { role: true }
  });

  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  let whereClause = {};
  const roleName = user.role.name;
  const schoolId = user.schoolId || (auth.schoolId as string);
  const departmentId = user.departmentId || (auth.departmentId as string);

  if (roleName === 'COORDINATOR' || roleName === 'DEAN') {
    if (schoolId) whereClause = { schoolId };
    else whereClause = { id: 'none' }; // Prevent fetching all if schoolId is unexpectedly missing
  } else if (roleName === 'HOD') {
    if (departmentId) whereClause = { departmentId };
    else whereClause = { id: 'none' };
  } else if (roleName === 'SUPERVISOR') {
    whereClause = { supervisor: { supervisorId: user.id } };
  } else if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
    whereClause = { email: user.email };
  } else {
    whereClause = {};
  }

  const scholars = await prisma.scholar.findMany({
    where: whereClause,
    select: {
      id: true,
      scholarId: true,
      enrollmentNumber: true,
      firstName: true,
      lastName: true,
      program: true,
      createdAt: true,
      verificationStatus: true,
      status: true,
      schoolId: true,
      departmentId: true,
      school: { select: { schoolName: true } },
      department: { select: { departmentName: true } },
      supervisor: { select: { status: true } },
      verifications: { select: { stage: true } }
    },
    orderBy: { createdAt: 'desc' }
  });
  
  return NextResponse.json({ scholars });
}
export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth || !['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(auth.role as string)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const data = await req.json();
    const { 
      scholarId, enrollmentNumber, firstName, lastName, email, phone, country, state, religion, category, isEws,
      dateOfBirth, gender, address, schoolId, departmentId, program, status 
    } = data;

    // Strict Input Validation
    const emailVal = validateEmail(email, 'Scholar Email');
    if (!emailVal.isValid) return NextResponse.json({ error: emailVal.error }, { status: 400 });

    const firstNameVal = validateText(firstName, { fieldName: 'First Name', minLength: 1, maxLength: 60 });
    if (!firstNameVal.isValid) return NextResponse.json({ error: firstNameVal.error }, { status: 400 });

    const lastNameVal = validateText(lastName, { fieldName: 'Last Name', minLength: 1, maxLength: 60 });
    if (!lastNameVal.isValid) return NextResponse.json({ error: lastNameVal.error }, { status: 400 });

    const scholarIdVal = validateText(scholarId, { fieldName: 'Scholar ID', maxLength: 50 });
    if (!scholarIdVal.isValid) return NextResponse.json({ error: scholarIdVal.error }, { status: 400 });

    const enrollVal = validateText(enrollmentNumber, { fieldName: 'Enrollment Number', maxLength: 50 });
    if (!enrollVal.isValid) return NextResponse.json({ error: enrollVal.error }, { status: 400 });

    const schoolIdVal = validateId(schoolId, 'School ID');
    if (!schoolIdVal.isValid) return NextResponse.json({ error: schoolIdVal.error }, { status: 400 });

    const deptIdVal = validateId(departmentId, 'Department ID');
    if (!deptIdVal.isValid) return NextResponse.json({ error: deptIdVal.error }, { status: 400 });

    const phoneVal = validatePhone(phone, { required: false, fieldName: 'Phone' });
    if (!phoneVal.isValid) return NextResponse.json({ error: phoneVal.error }, { status: 400 });

    const user = await prisma.user.findUnique({ where: { id: auth.id as string }, include: { role: true } });
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    if (user.role.name === 'COORDINATOR' && user.schoolId !== schoolIdVal.value!) {
      return NextResponse.json({ error: 'Forbidden: Coordinators can only create scholars for their own school.' }, { status: 403 });
    }

    const dept = await prisma.department.findUnique({ where: { id: deptIdVal.value! } });
    if (!dept || dept.schoolId !== schoolIdVal.value!) {
      return NextResponse.json({ error: 'Invalid department for the selected school.' }, { status: 400 });
    }

    // Pre-check for duplicate unique identifiers
    const existingEnrollment = await prisma.scholar.findUnique({
      where: { enrollmentNumber: enrollVal.value! },
      select: { id: true, firstName: true, lastName: true }
    });
    if (existingEnrollment) {
      return NextResponse.json({
        error: `Roll No. / Enrollment Number "${enrollVal.value}" is already registered with scholar ${existingEnrollment.firstName} ${existingEnrollment.lastName}. Please enter a unique Roll No.`
      }, { status: 409 });
    }

    const existingScholarId = await prisma.scholar.findUnique({
      where: { scholarId: scholarIdVal.value! },
      select: { id: true, firstName: true, lastName: true }
    });
    if (existingScholarId) {
      return NextResponse.json({
        error: `System ID "${scholarIdVal.value}" is already in use by scholar ${existingScholarId.firstName} ${existingScholarId.lastName}. Please enter a unique System ID.`
      }, { status: 409 });
    }

    const existingEmail = await prisma.scholar.findUnique({
      where: { email: emailVal.value! },
      select: { id: true, firstName: true, lastName: true }
    });
    if (existingEmail) {
      return NextResponse.json({
        error: `Email address "${emailVal.value}" is already registered. Please enter a unique email address.`
      }, { status: 409 });
    }

    const newScholar = await prisma.scholar.create({
      data: {
        scholarId: scholarIdVal.value!,
        enrollmentNumber: enrollVal.value!,
        firstName: firstNameVal.value!,
        lastName: lastNameVal.value!,
        email: emailVal.value!,
        phone: phoneVal.value || null,
        country: country ? validateText(country, { fieldName: 'Country', required: false }).value : null,
        state: state ? validateText(state, { fieldName: 'State', required: false }).value : null,
        religion: religion ? validateText(religion, { fieldName: 'Religion', required: false }).value : null,
        category: category ? validateText(category, { fieldName: 'Category', required: false }).value : null,
        isEws: Boolean(isEws),
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender: gender ? validateText(gender, { fieldName: 'Gender', required: false }).value : null,
        address: address ? validateText(address, { fieldName: 'Address', required: false, maxLength: 500, allowLineBreaks: true }).value : null,
        schoolId: schoolIdVal.value!,
        departmentId: deptIdVal.value!,
        program: program ? validateText(program, { fieldName: 'Program', required: false }).value : null,
        status: status || 'ACTIVE',
      }
    });

    return NextResponse.json({ message: 'Scholar created', scholar: newScholar });
  } catch (error: any) {
    console.error('Error creating scholar:', error);
    if (error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target) ? error.meta.target.join(', ') : String(error.meta?.target || '');
      if (target.includes('enrollmentNumber')) {
        return NextResponse.json({
          error: 'This Roll No. / Enrollment Number is already in use by another scholar. Please provide a different, unique Roll No.'
        }, { status: 409 });
      }
      if (target.includes('scholarId')) {
        return NextResponse.json({
          error: 'This System ID is already assigned to another scholar. Please provide a different System ID.'
        }, { status: 409 });
      }
      if (target.includes('email')) {
        return NextResponse.json({
          error: 'This Email is already registered with another scholar. Please provide a different Email.'
        }, { status: 409 });
      }
      return NextResponse.json({
        error: 'A scholar with this unique information already exists. Please check System ID, Roll No., and Email.'
      }, { status: 409 });
    }
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
