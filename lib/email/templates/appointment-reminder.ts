/**
 * Appointment Reminder Email Templates
 * Sent 24 hours and 2 hours before appointments
 */

import type { SalonPolicies } from '@/lib/booking/salon-policies';
import { base, brand, email } from '@/lib/design/tokens';
import { policiesHtml, policiesText } from './policies';

export interface AppointmentReminderData {
  clientName: string;
  appointmentDate: string;
  appointmentTime: string;
  serviceName: string;
  staffName: string;
  businessName: string;
  businessAddress: string;
  businessPhone?: string;
  rescheduleLink: string;
  cancellationLink: string;
  policies?: SalonPolicies;
  reminderType: '24h' | '2h';
  businessLogoUrl?: string;
  primaryColor?: string;
}

export const appointmentReminderHtml = (
  data: AppointmentReminderData
): string => {
  const when = data.reminderType === '24h' ? 'tomorrow' : 'in 2 hours';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your appointment is ${when}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background-color: ${email.html.page};
      line-height: 1.6;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background-color: ${base.white};
    }
    .header {
      background: linear-gradient(135deg, ${data.primaryColor || brand.gold} 0%, ${data.primaryColor || brand.coral} 100%);
      padding: 40px 20px;
      text-align: center;
    }
    .logo {
      max-width: 150px;
      height: auto;
      margin-bottom: 20px;
    }
    .header-title {
      color: ${base.white};
      font-size: 28px;
      font-weight: 600;
      margin: 0;
    }
    .content {
      padding: 40px 30px;
    }
    .greeting {
      font-size: 18px;
      color: ${email.html.body};
      margin-bottom: 20px;
    }
    .reminder-box {
      background-color: ${email.html.reminderSurface};
      border: 2px solid ${data.primaryColor || brand.gold};
      border-radius: 8px;
      padding: 25px;
      margin: 30px 0;
      text-align: center;
    }
    .reminder-time {
      font-size: 24px;
      font-weight: 700;
      color: ${brand.coral};
      margin-bottom: 10px;
    }
    .detail-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid ${email.html.rule};
    }
    .detail-row:last-child {
      border-bottom: none;
    }
    .detail-label {
      font-weight: 600;
      color: ${email.html.bodyMuted};
    }
    .detail-value {
      color: ${email.html.body};
      text-align: right;
    }
    .button-group {
      margin: 30px 0;
      text-align: center;
    }
    .button {
      display: inline-block;
      padding: 14px 28px;
      margin: 5px;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      font-size: 14px;
    }
    .button-primary {
      background-color: ${data.primaryColor || brand.coral};
      color: ${base.white};
    }
    .button-secondary {
      background-color: ${base.white};
      color: ${data.primaryColor || brand.coral};
      border: 2px solid ${data.primaryColor || brand.coral};
    }
    .footer {
      background-color: ${brand.deepTeal};
      color: ${base.white};
      padding: 30px;
      text-align: center;
      font-size: 14px;
    }
    .footer-link {
      color: ${brand.gold};
      text-decoration: none;
    }
    @media only screen and (max-width: 600px) {
      .content {
        padding: 30px 20px;
      }
      .button {
        display: block;
        margin: 10px 0;
      }
      .detail-row {
        flex-direction: column;
      }
      .detail-value {
        text-align: left;
        margin-top: 5px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      ${data.businessLogoUrl ? `<img src="${data.businessLogoUrl}" alt="${data.businessName}" class="logo">` : ''}
      <h1 class="header-title">Your appointment is ${when}</h1>
    </div>
    
    <div class="content">
      <p class="greeting">Hi ${data.clientName},</p>
      
      <p>Here's your appointment at ${data.businessName}.</p>
      
      <div class="reminder-box">
        <div class="reminder-time">${data.appointmentTime}</div>
        <p style="margin: 0; color: ${email.html.bodyMuted};">${data.appointmentDate}</p>
      </div>
      
      <div style="margin: 30px 0;">
        <div class="detail-row">
          <span class="detail-label">Service</span>
          <span class="detail-value">${data.serviceName}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Date</span>
          <span class="detail-value">${data.appointmentDate}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Time</span>
          <span class="detail-value">${data.appointmentTime}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">With</span>
          <span class="detail-value">${data.staffName}</span>
        </div>
      </div>
      
      <p><strong>Location:</strong><br>
      ${data.businessName}<br>
      ${data.businessAddress}
      ${data.businessPhone ? `<br>Phone: ${data.businessPhone}` : ''}</p>
      
      <div class="button-group">
        <a href="${data.rescheduleLink}" class="button button-secondary">Reschedule</a>
        <a href="${data.cancellationLink}" class="button button-secondary">Cancel</a>
      </div>
      
      ${policiesHtml(data.policies)}
    </div>
    
    <div class="footer">
      <p>This email was sent by ${data.businessName}</p>
      <p style="margin-top: 10px;">
        Powered by <a href="https://uselumina.app" class="footer-link">Lumina</a>
      </p>
      <p style="margin-top: 15px; font-size: 12px;">
        <a href="{{{unsubscribeLink}}}" class="footer-link">Unsubscribe from reminders</a>
      </p>
    </div>
  </div>
</body>
</html>
`;
};

export const appointmentReminderText = (
  data: AppointmentReminderData
): string => {
  const when = data.reminderType === '24h' ? 'tomorrow' : 'in 2 hours';

  return `
Your appointment is ${when}

Hi ${data.clientName},

Here's your appointment at ${data.businessName}.

APPOINTMENT DETAILS
-------------------
Service: ${data.serviceName}
Date: ${data.appointmentDate}
Time: ${data.appointmentTime}
With: ${data.staffName}

LOCATION
--------
${data.businessName}
${data.businessAddress}
${data.businessPhone ? `Phone: ${data.businessPhone}` : ''}

CHANGE OR CANCEL
----------------
Reschedule: ${data.rescheduleLink}
Cancel: ${data.cancellationLink}

${policiesText(data.policies)}

---
This email was sent by ${data.businessName}
Powered by Lumina - https://uselumina.app

Unsubscribe from reminders: {{{unsubscribeLink}}}
`;
};
