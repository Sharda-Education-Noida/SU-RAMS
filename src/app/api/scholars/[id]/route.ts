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

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const role = auth.role as string;
  const isSuperOrRdcAdmin = ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(role);
  const isVc = role === 'VC';

  if (!isSuperOrRdcAdmin && !isVc) {
    return NextResponse.json({ error: 'Forbidden: Only RDC Admin or Super Admin can update scholar details.' }, { status: 403 });
  }

  try {
    const { id } = await params;
    const data = await req.json();

    // If VC, only allow courseWorkVerifiedByVc verification
    if (isVc && !isSuperOrRdcAdmin) {
      if (data.courseWorkVerifiedByVc === undefined) {
        return NextResponse.json({ error: 'Forbidden: Only RDC Admin or Super Admin can update scholar details.' }, { status: 403 });
      }
      const updatedScholar = await prisma.scholar.update({
        where: { id },
        data: {
          courseWorkVerifiedByVc: Boolean(data.courseWorkVerifiedByVc),
          courseWorkVerifiedByVcAt: data.courseWorkVerifiedByVc ? new Date() : null
        }
      });
      return NextResponse.json({ message: 'Course work verified by VC', scholar: updatedScholar });
    }
    const { 
      scholarId, enrollmentNumber, firstName, lastName, email, phone, country, state, religion, category, isEws,
      dateOfBirth, gender, address, schoolId, departmentId, program, status,
      supervisorId, coSupervisorId, rdcMember1Id, rdcMember2Id, passCredit, cgpa, courseWorkVerifiedByVc
    } = data;

    // Strict validation on inputs if provided
    let safeEmail: string | undefined = undefined;
    if (email !== undefined) {
      const emailVal = validateEmail(email, 'Email');
      if (!emailVal.isValid) return NextResponse.json({ error: emailVal.error }, { status: 400 });
      safeEmail = emailVal.value;
    }

    let safeFirstName: string | undefined = undefined;
    if (firstName !== undefined) {
      const fnVal = validateText(firstName, { fieldName: 'First Name', minLength: 1, maxLength: 60 });
      if (!fnVal.isValid) return NextResponse.json({ error: fnVal.error }, { status: 400 });
      safeFirstName = fnVal.value;
    }

    let safeLastName: string | undefined = undefined;
    if (lastName !== undefined) {
      const lnVal = validateText(lastName, { fieldName: 'Last Name', minLength: 1, maxLength: 60 });
      if (!lnVal.isValid) return NextResponse.json({ error: lnVal.error }, { status: 400 });
      safeLastName = lnVal.value;
    }

    let safePhone: string | null | undefined = undefined;
    if (phone !== undefined) {
      const phoneVal = validatePhone(phone, { required: false, fieldName: 'Phone' });
      if (!phoneVal.isValid) return NextResponse.json({ error: phoneVal.error }, { status: 400 });
      safePhone = phoneVal.value || null;
    }

    let safeScholarId: string | undefined = undefined;
    if (scholarId !== undefined) {
      const sVal = validateText(scholarId, { fieldName: 'Scholar ID', maxLength: 50 });
      if (!sVal.isValid) return NextResponse.json({ error: sVal.error }, { status: 400 });
      safeScholarId = sVal.value;
    }

    let safeEnrollmentNumber: string | undefined = undefined;
    if (enrollmentNumber !== undefined) {
      const eVal = validateText(enrollmentNumber, { fieldName: 'Enrollment Number', maxLength: 50 });
      if (!eVal.isValid) return NextResponse.json({ error: eVal.error }, { status: 400 });
      safeEnrollmentNumber = eVal.value;
    }

    let safeSchoolId: string | undefined = undefined;
    if (schoolId !== undefined) {
      const scVal = validateId(schoolId, 'School ID');
      if (!scVal.isValid) return NextResponse.json({ error: scVal.error }, { status: 400 });
      safeSchoolId = scVal.value;
    }

    let safeDepartmentId: string | undefined = undefined;
    if (departmentId !== undefined) {
      const dpVal = validateId(departmentId, 'Department ID');
      if (!dpVal.isValid) return NextResponse.json({ error: dpVal.error }, { status: 400 });
      safeDepartmentId = dpVal.value;
    }

    // Pre-check for duplicate unique identifiers excluding this scholar
    if (safeEnrollmentNumber) {
      const existingEnrollment = await prisma.scholar.findFirst({
        where: { enrollmentNumber: safeEnrollmentNumber, id: { not: id } },
        select: { id: true, firstName: true, lastName: true }
      });
      if (existingEnrollment) {
        return NextResponse.json({
          error: `Roll No. / Enrollment Number "${safeEnrollmentNumber}" is already registered with scholar ${existingEnrollment.firstName} ${existingEnrollment.lastName}. Please enter a unique Roll No.`
        }, { status: 409 });
      }
    }

    if (safeScholarId) {
      const existingScholarId = await prisma.scholar.findFirst({
        where: { scholarId: safeScholarId, id: { not: id } },
        select: { id: true, firstName: true, lastName: true }
      });
      if (existingScholarId) {
        return NextResponse.json({
          error: `System ID "${safeScholarId}" is already in use by scholar ${existingScholarId.firstName} ${existingScholarId.lastName}. Please enter a unique System ID.`
        }, { status: 409 });
      }
    }

    if (safeEmail) {
      const existingEmail = await prisma.scholar.findFirst({
        where: { email: safeEmail, id: { not: id } },
        select: { id: true, firstName: true, lastName: true }
      });
      if (existingEmail) {
        return NextResponse.json({
          error: `Email address "${safeEmail}" is already registered with another scholar. Please enter a unique email address.`
        }, { status: 409 });
      }
    }
    
    let safePassCredit: number | null | undefined = undefined;
    if (passCredit !== undefined) {
      if (passCredit === null || passCredit === '') {
        safePassCredit = null;
      } else {
        const parsed = Number(passCredit);
        if (!Number.isInteger(parsed) || parsed < 0) {
          return NextResponse.json({ error: 'Pass Credit must be a non-negative whole number' }, { status: 400 });
        }
        safePassCredit = parsed;
      }
    }

    let safeCgpa: number | null | undefined = undefined;
    if (cgpa !== undefined) {
      if (cgpa === null || cgpa === '') {
        safeCgpa = null;
      } else {
        const parsed = Number(cgpa);
        if (isNaN(parsed) || parsed < 0 || parsed > 10) {
          return NextResponse.json({ error: 'CGPA must be between 0 and 10' }, { status: 400 });
        }
        safeCgpa = Math.round(parsed * 100) / 100;
      }
    }

    if (courseWorkVerifiedByVc !== undefined && !['VC', 'ADMIN', 'SUPER_ADMIN'].includes(auth.role as string)) {
      return NextResponse.json({ error: 'Only VC, Admin, or Super Admin can verify by VC' }, { status: 403 });
    }

    if (courseWorkVerifiedByVc === true) {
      const currentScholar = await prisma.scholar.findUnique({
        where: { id },
        select: { passCredit: true, cgpa: true }
      });
      const effectivePassCredit = safePassCredit !== undefined ? safePassCredit : currentScholar?.passCredit;
      const effectiveCgpa = safeCgpa !== undefined ? safeCgpa : currentScholar?.cgpa;
      if (effectivePassCredit === null || effectivePassCredit === undefined || effectiveCgpa === null || effectiveCgpa === undefined) {
        return NextResponse.json({ error: 'Pass Credit and CGPA must be assigned before VC verification' }, { status: 400 });
      }
    }

    const updatedScholar = await prisma.scholar.update({
      where: { id },
      data: {
        scholarId: safeScholarId,
        enrollmentNumber: safeEnrollmentNumber,
        firstName: safeFirstName,
        lastName: safeLastName,
        email: safeEmail,
        phone: safePhone,
        country: country !== undefined ? (country ? validateText(country, { fieldName: 'Country', required: false }).value : null) : undefined,
        state: state !== undefined ? (state ? validateText(state, { fieldName: 'State', required: false }).value : null) : undefined,
        religion: religion !== undefined ? (religion ? validateText(religion, { fieldName: 'Religion', required: false }).value : null) : undefined,
        category: category !== undefined ? (category ? validateText(category, { fieldName: 'Category', required: false }).value : null) : undefined,
        isEws: isEws !== undefined ? Boolean(isEws) : undefined,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : (dateOfBirth === null ? null : undefined),
        gender: gender !== undefined ? (gender ? validateText(gender, { fieldName: 'Gender', required: false }).value : null) : undefined,
        address: address !== undefined ? (address ? validateText(address, { fieldName: 'Address', required: false, maxLength: 500, allowLineBreaks: true }).value : null) : undefined,
        schoolId: safeSchoolId,
        departmentId: safeDepartmentId,
        program: program !== undefined ? (program ? validateText(program, { fieldName: 'Program', required: false }).value : null) : undefined,
        status: status !== undefined ? (status ? validateText(status, { fieldName: 'Status', required: false }).value : undefined) : undefined,
        passCredit: safePassCredit,
        cgpa: safeCgpa,
        courseWorkVerifiedByVc: courseWorkVerifiedByVc !== undefined ? Boolean(courseWorkVerifiedByVc) : undefined,
        courseWorkVerifiedByVcAt: courseWorkVerifiedByVc !== undefined ? (courseWorkVerifiedByVc ? new Date() : null) : undefined
      }
    });

    if (supervisorId !== undefined) {
      if (supervisorId === "") {
        if (coSupervisorId || rdcMember1Id || rdcMember2Id) {
          return NextResponse.json({ error: 'Please select a Supervisor before assigning Co-Supervisor or DRC Members' }, { status: 400 });
        }
        await prisma.supervisorAssignment.deleteMany({ where: { scholarId: id } });
      } else {
        const supIdVal = validateId(supervisorId, 'Supervisor ID');
        if (!supIdVal.isValid) return NextResponse.json({ error: supIdVal.error }, { status: 400 });

        let safeCoSupervisorId: string | null = null;
        if (coSupervisorId) {
          const coVal = validateId(coSupervisorId, 'Co-Supervisor ID');
          if (!coVal.isValid) return NextResponse.json({ error: coVal.error }, { status: 400 });
          safeCoSupervisorId = coVal.value!;
        }

        let safeRdcMember1Id: string | null = null;
        if (rdcMember1Id) {
          const r1Val = validateId(rdcMember1Id, 'DRC Member 1 ID');
          if (!r1Val.isValid) return NextResponse.json({ error: r1Val.error }, { status: 400 });
          safeRdcMember1Id = r1Val.value!;
        }

        let safeRdcMember2Id: string | null = null;
        if (rdcMember2Id) {
          const r2Val = validateId(rdcMember2Id, 'DRC Member 2 ID');
          if (!r2Val.isValid) return NextResponse.json({ error: r2Val.error }, { status: 400 });
          safeRdcMember2Id = r2Val.value!;
        }

        if (safeRdcMember1Id && safeRdcMember2Id && safeRdcMember1Id === safeRdcMember2Id) {
          return NextResponse.json({ error: 'DRC Member 1 and DRC Member 2 must be different users' }, { status: 400 });
        }

        await prisma.supervisorAssignment.upsert({
          where: { scholarId: id },
          create: {
            scholarId: id,
            supervisorId: supIdVal.value!,
            coSupervisorId: safeCoSupervisorId,
            rdcMember1Id: safeRdcMember1Id,
            rdcMember2Id: safeRdcMember2Id,
            assignedById: auth.id as string,
            status: 'ASSIGNED'
          },
          update: {
            supervisorId: supIdVal.value!,
            ...(coSupervisorId !== undefined ? { coSupervisorId: safeCoSupervisorId } : {}),
            ...(rdcMember1Id !== undefined ? { rdcMember1Id: safeRdcMember1Id } : {}),
            ...(rdcMember2Id !== undefined ? { rdcMember2Id: safeRdcMember2Id } : {}),
            assignedById: auth.id as string,
            status: 'ASSIGNED'
          }
        });
      }
    }

    if (data.courseIds !== undefined) {
      await prisma.scholarCourse.deleteMany({ where: { scholarId: id } });
      if (Array.isArray(data.courseIds) && data.courseIds.length > 0) {
        // Validate each course ID
        for (const cid of data.courseIds) {
          const cidVal = validateId(cid, 'Course ID');
          if (!cidVal.isValid) return NextResponse.json({ error: cidVal.error }, { status: 400 });
        }

        await prisma.scholarCourse.createMany({
          data: data.courseIds.map((courseId: string) => ({
            scholarId: id,
            courseId,
            allocatedById: auth.id as string
          }))
        });
        
        // Reset supervisor assignment status so the assignment block gets re-verified
        await prisma.supervisorAssignment.updateMany({
          where: { scholarId: id },
          data: { status: 'ASSIGNED' }
        });
      }
    }

    return NextResponse.json({ message: 'Scholar updated', scholar: updatedScholar });

  } catch (error: any) {
    console.error('Error updating scholar:', error);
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

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  if (!auth || !['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(auth.role as string)) {
    return NextResponse.json({ error: 'Forbidden: Only RDC Admin or Super Admin can delete scholars.' }, { status: 403 });
  }

  try {
    const { id } = await params;
    await prisma.scholar.delete({ where: { id } });
    return NextResponse.json({ message: 'Scholar deleted' });
  } catch (error: any) {
    console.error('Error deleting scholar:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const scholar = await prisma.scholar.findUnique({
      where: { id },
      include: {
        school: true,
        department: true,
        verifications: true,
        supervisor: true,
        courses: { include: { course: true } }
      }
    });

    if (!scholar) {
      return NextResponse.json({ error: 'Scholar not found' }, { status: 404 });
    }

    // IDOR Defense: If logged in user is a SCHOLAR/STUDENT, they are only authorized to access their OWN profile
    const roleName = auth.role as string;
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      if (scholar.email !== auth.email) {
        return NextResponse.json({ error: 'Forbidden: You cannot access other scholars\' records.' }, { status: 403 });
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
        return NextResponse.json({ error: 'Forbidden: You can only view scholars from your own school.' }, { status: 403 });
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
        return NextResponse.json({ error: 'Forbidden: You can only view scholars from your own department.' }, { status: 403 });
      }
    }

    return NextResponse.json({ scholar });
  } catch (error: any) {
    console.error('Error fetching scholar:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
