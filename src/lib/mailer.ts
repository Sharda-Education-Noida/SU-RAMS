import nodemailer from "nodemailer";

export function getMailTransporter() {
  const host = process.env.EMAIL_HOST?.trim();
  const port = parseInt(process.env.EMAIL_PORT || "587", 10);
  const secure = process.env.EMAIL_SECURE === "true" || port === 465;
  const user = process.env.EMAIL_USER?.trim();
  const rawPass = process.env.EMAIL_PASS?.trim() || "";
  // Gmail app passwords can contain spaces, normalize by removing spaces if Gmail
  const pass = host?.includes("gmail") ? rawPass.replace(/\s+/g, "") : rawPass;

  if (!user || !pass) {
    return null;
  }

  if (host?.includes("gmail")) {
    return nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
      tls: {
        rejectUnauthorized: false
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

// 1. Sent immediately when Thesis Date is assigned
export async function sendThesisAssignedEmail({
  to,
  scholarName,
  scholarId,
  enrollmentNo,
  thesisDate,
}: {
  to: string;
  scholarName: string;
  scholarId: string;
  enrollmentNo: string;
  thesisDate: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const transporter = getMailTransporter();
    const fromAddress = process.env.EMAIL_USER?.trim() || "support@shardatech.org";

    const subject = `Ph.D. Thesis Date Assigned - ${scholarName} (${scholarId})`;
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="background-color: #1e3a8a; color: white; padding: 15px 20px; border-radius: 6px 6px 0 0;">
          <h2 style="margin: 0; font-size: 18px;">🎓 Notice: Ph.D. Thesis Date Assigned</h2>
        </div>
        <div style="padding: 20px; background-color: #ffffff; color: #334155;">
          <p>Dear <strong>${scholarName}</strong>,</p>
          
          <p>
            This is an official communication from the Research & Development Cell (RDC) that your Ph.D. Thesis Date has been assigned on <strong>${thesisDate}</strong>.
          </p>

          <div style="background-color: #eff6ff; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 16px 0; border-radius: 0 4px 4px 0;">
            <p style="margin: 0; font-size: 13px; color: #1e40af; font-weight: bold;">
              Important Expiry Rule:
            </p>
            <p style="margin: 4px 0 0 0; font-size: 13px; color: #1e3a8a;">
              You have a maximum window of <strong>60 days</strong> from the assigned date to submit your final Ph.D. thesis. If not submitted within 50 days, an urgent alert and reminder notifications will be triggered.
            </p>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 6px;">
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold; width: 40%;">Scholar Name:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${scholarName}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Scholar ID:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${scholarId}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Enrollment / Roll No:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${enrollmentNo}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-weight: bold;">Assigned Thesis Date:</td>
              <td style="padding: 10px 14px; color: #1e40af; font-weight: bold;">${thesisDate}</td>
            </tr>
          </table>

          <p>
            Please work closely with your Research Supervisor to ensure your thesis submission is completed in a timely manner.
          </p>

          <p style="margin-top: 25px; font-size: 13px; color: #64748b;">
            Research & Development Cell (RDC)<br/>
            Sharda University, Greater Noida
          </p>
        </div>
        <div style="background-color: #f1f5f9; padding: 12px 20px; font-size: 11px; color: #64748b; text-align: center; border-radius: 0 0 6px 6px;">
          This is an automated system notification from SU-RAMS. Please do not reply directly to this email.
        </div>
      </div>
    `;

    if (!transporter) {
      console.warn("Mail transporter could not be initialized from environment variables.");
      return {
        success: false,
        error: "SMTP credentials not configured in environment variables"
      };
    }

    const info = await transporter.sendMail({
      from: `"SU-RAMS RDC Office" <${fromAddress}>`,
      to,
      subject,
      html: htmlContent
    });

    console.log(`Thesis assigned email sent to ${to}, Message ID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId
    };
  } catch (error: any) {
    console.error("Failed to send thesis assigned email:", error);
    return {
      success: false,
      error: error.message || "Failed to send email"
    };
  }
}

// 2. Sent when 50 days completed AND Thesis has NOT been submitted yet
export async function sendThesisExpiryAlertEmail({
  to,
  scholarName,
  scholarId,
  enrollmentNo,
  thesisDate,
  daysCompleted,
  daysRemaining,
}: {
  to: string;
  scholarName: string;
  scholarId: string;
  enrollmentNo: string;
  thesisDate: string;
  daysCompleted: number;
  daysRemaining: number;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const transporter = getMailTransporter();
    const fromAddress = process.env.EMAIL_USER?.trim() || "support@shardatech.org";

    const isExpired = daysCompleted >= 60;
    const subject = isExpired
      ? `[URGENT] Ph.D. Thesis Date Expired (60 Days Exceeded - Not Submitted) - ${scholarName} (${scholarId})`
      : `[IMPORTANT ALERT] Ph.D. Thesis Not Submitted (50 Days Completed, ${daysRemaining} Days Left) - ${scholarName} (${scholarId})`;

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="background-color: ${isExpired ? '#b91c1c' : '#c2410c'}; color: white; padding: 15px 20px; border-radius: 6px 6px 0 0;">
          <h2 style="margin: 0; font-size: 18px;">
            ${isExpired ? '⚠️ Urgent Notice: Thesis Period Expired (Not Submitted)' : '⚠️ Important Alert: 50 Days Completed - Thesis Not Submitted'}
          </h2>
        </div>
        <div style="padding: 20px; background-color: #ffffff; color: #334155;">
          <p>Dear <strong>${scholarName}</strong>,</p>
          
          <p>
            ${
              isExpired
                ? `This is an urgent notification that <strong>60 days</strong> have passed since your Ph.D. Thesis Date (<strong>${thesisDate}</strong>), and your thesis has <strong>not been marked as Thesis Submitted</strong>. The assigned thesis period is now officially expired.`
                : `This is an urgent alert that <strong>${daysCompleted} days</strong> have been completed since your Ph.D. Thesis Date was assigned on <strong>${thesisDate}</strong>, and your thesis status is currently <strong>Not Thesis Submitted</strong>. You have only <strong>${daysRemaining} day(s)</strong> remaining before the 60-day expiry deadline.`
            }
          </p>

          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background-color: #f8fafc; border-radius: 6px;">
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold; width: 40%;">Scholar Name:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${scholarName}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Scholar ID:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${scholarId}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Enrollment / Roll No:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${enrollmentNo}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Thesis Date:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${thesisDate}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Days Completed:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: ${daysCompleted >= 50 ? '#dc2626' : '#2563eb'}; font-weight: bold;">${daysCompleted} / 60 Days</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">Progress Status:</td>
              <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #dc2626; font-weight: bold;">Not Thesis Submitted</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-weight: bold;">Expiry Deadline:</td>
              <td style="padding: 10px 14px; color: ${isExpired ? '#dc2626' : '#ea580c'}; font-weight: bold;">
                ${isExpired ? 'EXPIRED' : `${daysRemaining} Days Remaining`}
              </td>
            </tr>
          </table>

          <p>
            Please coordinate immediately with your Research Supervisor and the Research & Development Cell (RDC) Office to submit your thesis before the deadline.
          </p>

          <p style="margin-top: 25px; font-size: 13px; color: #64748b;">
            Research & Development Cell (RDC)<br/>
            Sharda University, Greater Noida
          </p>
        </div>
        <div style="background-color: #f1f5f9; padding: 12px 20px; font-size: 11px; color: #64748b; text-align: center; border-radius: 0 0 6px 6px;">
          This is an automated system notification from SU-RAMS. Please do not reply directly to this email.
        </div>
      </div>
    `;

    if (!transporter) {
      console.warn("Mail transporter could not be initialized from environment variables.");
      return {
        success: false,
        error: "SMTP credentials not configured in environment variables"
      };
    }

    const info = await transporter.sendMail({
      from: `"SU-RAMS RDC Office" <${fromAddress}>`,
      to,
      subject,
      html: htmlContent
    });

    console.log(`Alert email sent to ${to}, Message ID: ${info.messageId}`);
    return {
      success: true,
      messageId: info.messageId
    };
  } catch (error: any) {
    console.error("Failed to send thesis expiry alert email:", error);
    return {
      success: false,
      error: error.message || "Failed to send email"
    };
  }
}
