const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return transporter;
}

async function sendEmail({ to, subject, text }) {
  const t = getTransporter();
  if (!t) {
    // Graceful fallback: log instead of failing the request flow.
    console.log(`[emailService] (no SMTP configured) Would send email to ${to}\nSubject: ${subject}\n${text}\n`);
    return { delivered: false, mode: 'console' };
  }

  try {
    await t.sendMail({
      from: process.env.SMTP_FROM || 'no-reply@rentflat.local',
      to,
      subject,
      text,
    });
    return { delivered: true, mode: 'smtp' };
  } catch (err) {
    console.error('[emailService] Failed to send email, logging instead:', err.message);
    console.log(`Subject: ${subject}\n${text}`);
    return { delivered: false, mode: 'error', error: err.message };
  }
}

function notifyOwnerHighMatchInterest({ ownerEmail, tenantName, listingLocation, score }) {
  return sendEmail({
    to: ownerEmail,
    subject: `High-match interest (${score}/100) in your room in ${listingLocation}`,
    text: `${tenantName} expressed interest in your listing in ${listingLocation} with a compatibility score of ${score}/100. Log in to review and respond.`,
  });
}

function notifyOwnerNewInterest({ ownerEmail, tenantName, listingLocation, score }) {
  return sendEmail({
    to: ownerEmail,
    subject: `New interest in your room in ${listingLocation}`,
    text: `${tenantName} expressed interest in your listing in ${listingLocation} (compatibility score: ${score}/100). Log in to review and respond.`,
  });
}

function notifyTenantInterestDecision({ tenantEmail, listingLocation, decision }) {
  return sendEmail({
    to: tenantEmail,
    subject: `Your interest in the room in ${listingLocation} was ${decision}`,
    text: `The owner has ${decision} your interest request for the room in ${listingLocation}. ${
      decision === 'accepted' ? 'You can now chat with the owner in the app.' : ''
    }`,
  });
}

module.exports = {
  sendEmail,
  notifyOwnerHighMatchInterest,
  notifyOwnerNewInterest,
  notifyTenantInterestDecision,
};
