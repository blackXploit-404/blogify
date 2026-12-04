const Brevo = require('@getbrevo/brevo');
const { TransactionalEmailsApi, SendSmtpEmail } = Brevo;
require('dotenv').config();

const client = new TransactionalEmailsApi();
client.authentications.apiKey.apiKey = process.env.BREVO_API_KEY;

const SUPPORT_EMAIL = 'blogify-support@devsecinnovations.tech';
const FROM_EMAIL = process.env.EMAIL_FROM || 'noreply@devsecinnovations.tech';
const APP_URL = process.env.FRONTEND_URL 
  .split(',')[0]
  .trim()
  .replace(/\/$/, '');

const COLORS = {
  primary: '#4f46e5',
  heading: '#111827',
  text: '#374151',
  muted: '#6b7280',
  faint: '#9ca3af',
  border: '#e5e7eb',
  tint: '#eef2ff',
  tintBorder: '#c7d2fe',
  danger: '#dc2626',
  dangerText: '#991b1b',
  dangerTint: '#fef2f2',
  dangerBorder: '#fecaca',
  successTint: '#ecfdf5',
  successBorder: '#a7f3d0',
  successText: '#065f46',
  footerBg: '#fafafa'
};

const FONT = 'Arial, Helvetica, sans-serif';
const MONO = "'Courier New', Courier, monospace";

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

const paragraph = (html, color = COLORS.text) =>
  `<p><font color="${color}" face="${FONT}">${html}</font></p>`;

const renderLayout = ({ title, heading, content, footerNote }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td bgcolor="${COLORS.primary}">
              <table width="100%" cellpadding="20" cellspacing="0" border="0">
                <tr>
                  <td>
                    <font color="#ffffff" size="5" face="${FONT}"><b>Blogify</b></font><br />
                    <font color="#c7d2fe" size="2" face="${FONT}">Stories worth sharing</font>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td>
              <table width="100%" cellpadding="24" cellspacing="0" border="0">
                <tr>
                  <td>
                    <font face="${FONT}">
                      <h2><font color="${COLORS.heading}">${heading}</font></h2>
                      ${content}
                    </font>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="${COLORS.footerBg}">
              <table width="100%" cellpadding="20" cellspacing="0" border="0">
                <tr>
                  <td>
                    <font color="${COLORS.muted}" size="2" face="${FONT}">
                      <p>${footerNote}</p>
                      <p>Need help? Contact <a href="mailto:${SUPPORT_EMAIL}"><font color="${COLORS.primary}">${SUPPORT_EMAIL}</font></a></p>
                      <p><font color="${COLORS.faint}" size="1">&copy; ${new Date().getFullYear()} Blogify. All rights reserved.</font></p>
                    </font>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const renderOtpBox = ({ label, otp, accent = COLORS.primary, tint = COLORS.tint, border = COLORS.tintBorder }) => `
<table width="100%" cellpadding="18" cellspacing="0" border="1" bordercolor="${border}">
  <tr>
    <td align="center" bgcolor="${tint}">
      <font color="${accent}" size="1" face="${FONT}"><b>${label}</b></font><br /><br />
      <font color="${COLORS.heading}" size="6" face="${MONO}"><b>${otp}</b></font><br /><br />
      <font color="${COLORS.muted}" size="2" face="${FONT}">This code expires in 10 minutes</font>
    </td>
  </tr>
</table>`;

const renderNotice = (html, { bg = '#f9fafb', border = COLORS.border, color = COLORS.muted } = {}) => `
<table width="100%" cellpadding="12" cellspacing="0" border="1" bordercolor="${border}">
  <tr>
    <td bgcolor="${bg}">
      <font color="${color}" size="2" face="${FONT}">${html}</font>
    </td>
  </tr>
</table>`;

const renderLink = (label, href) =>
  `<p><a href="${href}"><font color="${COLORS.primary}" size="3" face="${FONT}"><b>${label}</b></font></a></p>`;

const sendEmail = async ({ toEmail, toName, subject, htmlContent, textContent, tags = [] }) => {
  if (!toEmail) throw new Error('Recipient email is required');

  const email = new SendSmtpEmail();
  email.subject = subject;
  email.htmlContent = htmlContent;
  email.textContent = textContent;
  email.sender = { email: FROM_EMAIL, name: 'Blogify' };
  email.replyTo = { email: SUPPORT_EMAIL, name: 'Blogify Support' };
  email.to = [toName ? { email: toEmail, name: toName } : { email: toEmail }];
  if (tags.length) email.tags = tags;

  return client.sendTransacEmail(email);
};

const sendVerificationEmail = async ({ toEmail, otp }) => {
  if (!toEmail || !otp) throw new Error('Email and OTP are required');

  const htmlContent = renderLayout({
    title: 'Verify your Blogify email',
    heading: 'Verify your email address',
    content: `
      ${paragraph('Thanks for signing up for Blogify! Confirm your email address with the 6-digit code below.')}
      ${renderOtpBox({ label: 'Verification code', otp })}
      ${paragraph('Enter this code on the verification screen to activate your account. Do not share it with anyone.', COLORS.muted)}
      ${renderNotice("If you didn't create a Blogify account, you can safely ignore this email.")}
    `,
    footerNote: "You're receiving this email because this address was used to sign up for Blogify."
  });

  const textContent = [
    'Verify your email address',
    'Thanks for signing up for Blogify! Confirm your email address with the 6-digit code below.',
    `Verification code: ${otp}`,
    'This code expires in 10 minutes. Enter it on the verification screen to activate your account. Do not share it with anyone.',
    "If you didn't create a Blogify account, you can safely ignore this email.",
    `Need help? Contact ${SUPPORT_EMAIL}`
  ].join('\n\n');

  return sendEmail({
    toEmail,
    subject: 'Your Blogify verification code',
    htmlContent,
    textContent,
    tags: ['verification']
  });
};

const sendPasswordResetEmail = async ({ toEmail, otp }) => {
  if (!toEmail || !otp) throw new Error('Email and OTP are required');

  const htmlContent = renderLayout({
    title: 'Reset your Blogify password',
    heading: 'Reset your password',
    content: `
      ${paragraph('We received a request to reset the password for your Blogify account. Use the code below to continue.')}
      ${renderOtpBox({
        label: 'Password reset code',
        otp,
        accent: COLORS.danger,
        tint: COLORS.dangerTint,
        border: COLORS.dangerBorder
      })}
      ${paragraph('Enter this code on the reset screen and choose a new password. Do not share it with anyone.', COLORS.muted)}
      ${renderNotice("If you didn't request a password reset, you can ignore this email — your password will stay the same.", {
        bg: COLORS.dangerTint,
        border: COLORS.dangerBorder,
        color: COLORS.dangerText
      })}
    `,
    footerNote: "You're receiving this email because a password reset was requested for your Blogify account."
  });

  const textContent = [
    'Reset your Blogify password',
    'We received a request to reset the password for your Blogify account. Use the code below to continue.',
    `Password reset code: ${otp}`,
    'This code expires in 10 minutes. Enter it on the reset screen and choose a new password. Do not share it with anyone.',
    "If you didn't request a password reset, you can ignore this email — your password will stay the same.",
    `Need help? Contact ${SUPPORT_EMAIL}`
  ].join('\n\n');

  return sendEmail({
    toEmail,
    subject: 'Reset your Blogify password',
    htmlContent,
    textContent,
    tags: ['password-reset']
  });
};

const sendSuccessResetEmail = async ({ toEmail }) => {
  if (!toEmail) throw new Error('Email is required');

  const htmlContent = renderLayout({
    title: 'Your Blogify password was changed',
    heading: 'Password changed successfully',
    content: `
      ${paragraph('The password for your Blogify account was changed successfully. You can now sign in with your new password.')}
      ${renderLink('Sign in to Blogify', `${APP_URL}/login`)}
      ${renderNotice('If you did not make this change, reset your password immediately and contact our support team.', {
        bg: COLORS.dangerTint,
        border: COLORS.dangerBorder,
        color: COLORS.dangerText
      })}
    `,
    footerNote: "You're receiving this email because your Blogify password was changed."
  });

  const textContent = [
    'Your Blogify password was changed',
    'The password for your Blogify account was changed successfully. You can now sign in with your new password.',
    `Sign in: ${APP_URL}/login`,
    'If you did not make this change, reset your password immediately and contact our support team.',
    `Need help? Contact ${SUPPORT_EMAIL}`
  ].join('\n\n');

  return sendEmail({
    toEmail,
    subject: 'Your Blogify password was changed',
    htmlContent,
    textContent,
    tags: ['password-reset-success']
  });
};

const sendWelcomeEmail = async ({ toEmail, name }) => {
  if (!toEmail) throw new Error('Email is required');

  const safeName = escapeHtml(name || 'there');

  const htmlContent = renderLayout({
    title: 'Welcome to Blogify',
    heading: `Welcome to Blogify, ${safeName}!`,
    content: `
      ${paragraph('Your email is verified and your account is now active. You can start writing, publishing and sharing your stories with the community.')}
      ${renderLink('Start writing on Blogify', `${APP_URL}/blogs`)}
      ${renderNotice('Tip: add a profile picture and a short bio so readers can get to know you.', {
        bg: COLORS.successTint,
        border: COLORS.successBorder,
        color: COLORS.successText
      })}
    `,
    footerNote: "You're receiving this email because you verified your Blogify account."
  });

  const textContent = [
    `Welcome to Blogify, ${name || 'there'}!`,
    'Your email is verified and your account is now active. You can start writing, publishing and sharing your stories with the community.',
    `Start writing: ${APP_URL}/blogs`,
    'Tip: add a profile picture and a short bio so readers can get to know you.',
    `Need help? Contact ${SUPPORT_EMAIL}`
  ].join('\n\n');

  return sendEmail({
    toEmail,
    toName: name || undefined,
    subject: 'Welcome to Blogify!',
    htmlContent,
    textContent,
    tags: ['welcome']
  });
};

module.exports = { sendVerificationEmail, sendPasswordResetEmail, sendSuccessResetEmail, sendWelcomeEmail };
