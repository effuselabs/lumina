/**
 * Booking Confirmation Email Template
 * Sent immediately after a client books an appointment
 */

import type { SalonPolicies } from '@/lib/booking/salon-policies';
import { base, brand, email } from '@/lib/design/tokens';
import { policiesHtml, policiesText } from './policies';

export interface BookingConfirmationData {
  clientName: string;
  appointmentDate: string;
  appointmentTime: string;
  serviceName: string;
  servicePrice: string;
  staffName: string;
  businessName: string;
  businessAddress: string;
  businessPhone?: string;
  cancellationLink: string;
  policies?: SalonPolicies;
  businessLogoUrl?: string;
  primaryColor?: string;
}

export const bookingConfirmationHtml = (
  data: BookingConfirmationData
): string => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You're booked</title>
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
    .confirmation-box {
      background-color: ${email.html.panel};
      border-left: 4px solid ${data.primaryColor || brand.gold};
      padding: 20px;
      margin: 30px 0;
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
    .button {
      display: inline-block;
      padding: 14px 32px;
      background-color: ${data.primaryColor || brand.coral};
      color: ${base.white};
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      margin: 20px 0;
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
      <h1 class="header-title">You're booked</h1>
    </div>
    
    <div class="content">
      <p class="greeting">Hi ${data.clientName},</p>
      
      <p>Here's your appointment at ${data.businessName}.</p>
      
      <div class="confirmation-box">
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
        <div class="detail-row">
          <span class="detail-label">Price</span>
          <span class="detail-value">${data.servicePrice}</span>
        </div>
      </div>
      
      <p><strong>Location:</strong><br>
      ${data.businessName}<br>
      ${data.businessAddress}
      ${data.businessPhone ? `<br>Phone: ${data.businessPhone}` : ''}</p>
      
      <p>To change or cancel, open your appointment:</p>
      
      <center>
        <a href="${data.cancellationLink}" class="button">Change or cancel</a>
      </center>
      
      ${policiesHtml(data.policies)}
    </div>
    
    <div class="footer">
      <p>This email was sent by ${data.businessName}</p>
      <p style="margin-top: 10px;">
        Powered by <a href="https://uselumina.app" class="footer-link">Lumina</a>
      </p>
    </div>
  </div>
</body>
</html>
`;

export const bookingConfirmationText = (
  data: BookingConfirmationData
): string => `
You're booked

Hi ${data.clientName},

Here's your appointment at ${data.businessName}.

APPOINTMENT DETAILS
-------------------
Service: ${data.serviceName}
Date: ${data.appointmentDate}
Time: ${data.appointmentTime}
With: ${data.staffName}
Price: ${data.servicePrice}

LOCATION
--------
${data.businessName}
${data.businessAddress}
${data.businessPhone ? `Phone: ${data.businessPhone}` : ''}

CHANGE OR CANCEL
----------------
${data.cancellationLink}

${policiesText(data.policies)}

---
This email was sent by ${data.businessName}
Powered by Lumina - https://uselumina.app
`;
