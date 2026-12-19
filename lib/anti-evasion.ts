export interface SanitizedResult {
  sanitizedBody: string;
  wasRedacted: boolean;
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_RE = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const PHONE_RE = /(\+?\d[\d\s\-().]{6,}\d)/g;

export function sanitizePreContractMessage(body: string): SanitizedResult {
  let sanitized = body;
  let redacted = false;

  if (EMAIL_RE.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(EMAIL_RE, "[correo protegido hasta iniciar contrato]");
  }
  if (URL_RE.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(URL_RE, "[enlace protegido hasta iniciar contrato]");
  }
  if (PHONE_RE.test(sanitized)) {
    redacted = true;
    sanitized = sanitized.replace(PHONE_RE, "[teléfono protegido hasta iniciar contrato]");
  }

  return { sanitizedBody: sanitized, wasRedacted: redacted };
}
