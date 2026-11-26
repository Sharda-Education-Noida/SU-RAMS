import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { firebaseAdminAuth } from '@/lib/firebaseAdmin';
import { signToken } from '@/lib/jwt';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { idToken } = body;

    if (!idToken || typeof idToken !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid Google ID token' }, { status: 400 });
    }

    let decodedEmail: string | undefined;

    try {
      const decoded = await firebaseAdminAuth.verifyIdToken(idToken);
      decodedEmail = decoded.email;
    } catch (adminErr) {
      console.warn('Firebase Admin verification failed, trying tokeninfo fallback:', adminErr);
      // Fallback verification using Google's tokeninfo API
      try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
        if (verifyRes.ok) {
          const tokenInfo = await verifyRes.json();
          decodedEmail = tokenInfo.email;
        }
      } catch (fallbackErr) {
        console.error('Fallback tokeninfo verification error:', fallbackErr);
      }
    }

    if (!decodedEmail) {
      return NextResponse.json(
        { error: 'Google authentication verification failed. Please try again.' },
        { status: 401 }
      );
    }

    const safeEmail = decodedEmail.trim();

    // Find registered user in database (check email)
    const user = await prisma.user.findFirst({
      where: {
        email: safeEmail,
      },
      include: { role: true },
    });

    if (!user) {
      return NextResponse.json(
        {
          error: 'User verification unsuccessful. The provided email is not registered',
        },
        { status: 404 }
      );
    }

    if (user.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Your account is currently disabled. Please contact the administrator.' }, { status: 403 });
    }

    // Check Ph.D. scholar status
    if (user.role.name === 'STUDENT' || user.role.name === 'SCHOLAR') {
      const scholar = await prisma.scholar.findUnique({
        where: {
          email: user.email,
        },
        select: { id: true, status: true },
      });

      if (scholar) {
        if (scholar.status === 'WITHDRAW') {
          return NextResponse.json(
            { error: 'Login blocked: Your Ph.D. status is Withdraw.' },
            { status: 403 }
          );
        }

        const awardDoc = await prisma.scholarDocument.findFirst({
          where: { scholarId: scholar.id, documentType: 'AWARD_THESIS_CONFIG' },
          orderBy: { updatedAt: 'desc' },
        });

        if (awardDoc?.remarks) {
          try {
            const awardData = JSON.parse(awardDoc.remarks);
            const phdStatus = awardData?.phdStatus || awardData?.progressStatus;
            if (phdStatus === 'WITHDRAW') {
              return NextResponse.json(
                { error: 'Login blocked: Your Ph.D. status is Withdraw.' },
                { status: 403 }
              );
            }
          } catch {}
        }
      }
    }

    // Sign session JWT
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role.name,
      schoolId: user.schoolId,
      departmentId: user.departmentId,
    };

    const token = await signToken(payload);

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
      },
    });

    response.cookies.set({
      name: 'auth-token',
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    });

    return response;
  } catch (error) {
    console.error('Google login route error:', error);
    return NextResponse.json({ error: 'Internal server error during Google authentication' }, { status: 500 });
  }
}
