import { ArrowUpRight, CalendarCheck } from 'lucide-react';
import type { DirectoryKind } from '../../lib/nigeriaDirectory.ts';

interface BusinessBookingActionProps {
  name: string;
  kind: DirectoryKind;
  phone?: string | null;
  email?: string | null;
  officialBookingUrl?: string;
}

const platformEmail = '7seven.com.ng@gmail.com';

function whatsappNumber(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  if (/^0\d{10}$/.test(digits)) return '234' + digits.slice(1);
  if (/^234\d{10}$/.test(digits)) return digits;
  if (value.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15) return digits;
  return null;
}

function requestCopy(name: string, kind: DirectoryKind): { subject: string; body: string } {
  const subject = '7EVEN booking request: ' + name;
  const requested = kind === 'STAY' ? 'room availability' : kind === 'DINING' ? 'a table' : 'an experience';
  const body = 'Hello, I found ' + name + ' on 7EVEN and would like to request ' + requested + '. Please confirm current availability, the final price and applicable terms before I make any payment. Thank you.';
  return { subject, body };
}

export function BusinessBookingAction({
  name,
  kind,
  phone,
  email,
  officialBookingUrl,
}: BusinessBookingActionProps) {
  const request = requestCopy(name, kind);
  const label = kind === 'STAY' ? 'Request room availability' : kind === 'DINING' ? 'Request a table' : 'Request a booking';
  if (officialBookingUrl) {
    return (
      <a className="btn btn-primary seven-business-booking-action" href={officialBookingUrl} target="_blank" rel="noreferrer noopener">
        <CalendarCheck size={17} aria-hidden="true" />
        Check availability with venue
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    );
  }
  const number = phone ? whatsappNumber(phone) : null;
  if (number) {
    return (
      <a
        className="btn btn-primary seven-business-booking-action"
        href={`https://wa.me/${number}?text=${encodeURIComponent(request.body)}`}
        target="_blank"
        rel="noreferrer noopener"
      >
        <CalendarCheck size={17} aria-hidden="true" />
        {label}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    );
  }
  const recipient = email?.trim() || platformEmail;
  return (
    <a
      className="btn btn-primary seven-business-booking-action"
      href={`mailto:${recipient}?subject=${encodeURIComponent(request.subject)}&body=${encodeURIComponent(request.body)}`}
    >
      <CalendarCheck size={17} aria-hidden="true" />
      {email ? label : 'Request via 7EVEN'}
      <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}
