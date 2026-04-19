import { google } from 'googleapis';
import nodemailer from 'nodemailer';

const credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS);

const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1zPmA5oZLOfVeRVTC-tjF0fin1xt2ILxOGXYbMmd9YC4';
const SHEET_NAME = 'Thevar customers';

const TOPIC_LABELS = {
  gbs: 'GBS Design & Operating Model',
  finance: 'Finance Transformation',
  programme: 'Programme Leadership & Recovery',
  bpo: 'BPO Governance & Performance',
  change: 'Change Management & Adoption',
  interim: 'Interim & Fractional Leadership',
  other: 'Other'
};

const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive'
  ]
});

const sheets = google.sheets({ version: 'v4', auth });

async function submitToSheet(formData) {
  const values = [
    formData.timestamp,
    formData.firstName,
    formData.lastName,
    formData.organisation,
    formData.email,
    formData.topic,
    formData.message
  ];

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: 'Sheet1!A:G',
    valueInputOption: 'USER_ENTERED',
    resource: { values: [values] }
  });

  return { spreadsheetId: SPREADSHEET_ID, rowAdded: true };
}

async function sendEmail(formData) {
  const GMAIL_USER = process.env.GMAIL_USER;
  const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;

  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    console.log('Email credentials not configured');
    return;
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });

  const topicLabel = TOPIC_LABELS[formData.topic] || formData.topic || 'Not specified';

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; padding: 20px; background: #faf8f4;">
      <h2 style="color: #b8935a; border-bottom: 2px solid #b8935a; padding-bottom: 10px;">New Contact Form Submission</h2>
      <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
        <tr><td style="padding: 8px 0; color: #8a8278; width: 140px;">Name</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: bold;">${formData.firstName} ${formData.lastName}</td></tr>
        <tr><td style="padding: 8px 0; color: #8a8278;">Organisation</td><td style="padding: 8px 0; color: #1a1a1a;">${formData.organisation || '—'}</td></tr>
        <tr><td style="padding: 8px 0; color: #8a8278;">Email</td><td style="padding: 8px 0; color: #1a1a1a;"><a href="mailto:${formData.email}" style="color: #b8935a;">${formData.email}</a></td></tr>
        <tr><td style="padding: 8px 0; color: #8a8278;">Topic</td><td style="padding: 8px 0; color: #1a1a1a;">${topicLabel}</td></tr>
        <tr><td style="padding: 8px 0; color: #8a8278; vertical-align: top;">Message</td><td style="padding: 8px 0; color: #1a1a1a; line-height: 1.6;">${formData.message.replace(/\n/g, '<br>')}</td></tr>
        <tr><td style="padding: 8px 0; color: #8a8278;">Received</td><td style="padding: 8px 0; color: #8a8278; font-size: 12px;">${new Date(formData.timestamp).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td></tr>
      </table>
    </div>
  `;

  await transporter.sendMail({
    from: `"Thevar Consulting" <${GMAIL_USER}>`,
    to: GMAIL_USER,
    subject: `New Contact: ${formData.firstName} ${formData.lastName} - ${topicLabel}`,
    html: htmlContent
  });
}

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { firstName, lastName, organisation, email, topic, message } = JSON.parse(event.body);

    if (!firstName || !lastName || !email || !message) {
      return { statusCode: 400, body: JSON.stringify({ success: false, error: 'Missing required fields' }) };
    }

    const formData = {
      timestamp: new Date().toISOString(),
      firstName,
      lastName,
      organisation: organisation || '',
      email,
      topic: topic || '',
      message
    };

    await Promise.all([submitToSheet(formData), sendEmail(formData)]);

    return { statusCode: 200, body: JSON.stringify({ success: true, message: 'Form submitted successfully' }) };
  } catch (error) {
    console.error('Error processing contact form:', error);
    return { statusCode: 500, body: JSON.stringify({ success: false, error: 'Internal server error' }) };
  }
};