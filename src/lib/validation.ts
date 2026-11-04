/**
 * Security validation and sanitization utility for SU-RAMS
 * Prevents SQL injection patterns, script injection / XSS, query string injection,
 * and enforces strict type checking (e.g. Email must be a valid email, Text must be sanitized text).
 */

// RFC 5322 compliant email regex
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Phone number regex: optional leading +, digits, spaces, hyphens, parentheses (7 to 20 chars)
const PHONE_REGEX = /^\+?[0-9\s\-().]{7,20}$/;

// Standard CUID / UUID / Alphanumeric ID regex
const ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

// Dangerous SQL query patterns (case-insensitive)
const SQL_QUERY_PATTERNS = [
  /(\b(select\s+.+\s+from)\b)/i,
  /(\b(insert\s+into\s+.+\s+values)\b)/i,
  /(\b(update\s+.+\s+set)\b)/i,
  /(\b(delete\s+from)\b)/i,
  /(\b(drop\s+(table|database|view|index|procedure|trigger))\b)/i,
  /(\b(alter\s+table)\b)/i,
  /(\b(truncate\s+table)\b)/i,
  /(\b(union(\s+all)?\s+select)\b)/i,
  /(\b(exec(\s+xp_|\s+sp_))\b)/i,
  /(\b(waitfor\s+delay)\b)/i,
  /(--\s*$|--\s+)/,
  /(;\s*(drop|delete|update|insert|alter|truncate)\b)/i,
  /(\/\*[\s\S]*?\*\/)/,
];

// Dangerous Script / XSS patterns
const SCRIPT_XSS_PATTERNS = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /<iframe/i,
  /<object/i,
  /<embed/i,
  /\bon\w+\s*=/i, // onload=, onerror=, onclick=, etc.
];

export interface ValidationResult<T = string> {
  isValid: boolean;
  value?: T;
  error?: string;
}

/**
 * Validates that an input is strictly a valid email address.
 * Rejects non-strings, malformed emails, query injection strings, and script payloads.
 */
export function validateEmail(
  input: any,
  fieldName = "Email"
): ValidationResult<string> {
  if (input === undefined || input === null || input === "") {
    return { isValid: false, error: `${fieldName} is required.` };
  }

  if (typeof input !== "string") {
    return { isValid: false, error: `${fieldName} must be a valid text string.` };
  }

  const trimmed = input.trim();

  // Max RFC length
  if (trimmed.length > 254) {
    return { isValid: false, error: `${fieldName} exceeds maximum allowable length of 254 characters.` };
  }

  // Reject newlines, carriage returns, null bytes (header injection prevention)
  if (/[\r\n\0]/.test(trimmed)) {
    return { isValid: false, error: `${fieldName} contains invalid control characters.` };
  }

  // Check for SQL / Script query injection patterns
  for (const pattern of SQL_QUERY_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { isValid: false, error: `${fieldName} contains disallowed query syntax.` };
    }
  }

  for (const pattern of SCRIPT_XSS_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { isValid: false, error: `${fieldName} contains disallowed script syntax.` };
    }
  }

  // Check strict email format
  if (!EMAIL_REGEX.test(trimmed)) {
    return { isValid: false, error: `Invalid ${fieldName.toLowerCase()} format.` };
  }

  return { isValid: true, value: trimmed.toLowerCase() };
}

/**
 * Validates and sanitizes text inputs.
 * Rejects SQL query injections, script payloads, and enforces length bounds.
 */
export function validateText(
  input: any,
  options: {
    fieldName?: string;
    required?: boolean;
    minLength?: number;
    maxLength?: number;
    allowLineBreaks?: boolean;
  } = {}
): ValidationResult<string> {
  const {
    fieldName = "Field",
    required = true,
    minLength = 1,
    maxLength = 255,
    allowLineBreaks = false,
  } = options;

  if (input === undefined || input === null || input === "") {
    if (required) {
      return { isValid: false, error: `${fieldName} is required.` };
    }
    return { isValid: true, value: "" };
  }

  if (typeof input !== "string") {
    return { isValid: false, error: `${fieldName} must be a string.` };
  }

  let sanitized = input.trim();

  // Strip null bytes
  sanitized = sanitized.replace(/\0/g, "");

  if (!allowLineBreaks) {
    sanitized = sanitized.replace(/[\r\n]+/g, " ");
  }

  if (required && sanitized.length < minLength) {
    return { isValid: false, error: `${fieldName} must be at least ${minLength} characters.` };
  }

  if (sanitized.length > maxLength) {
    return { isValid: false, error: `${fieldName} cannot exceed ${maxLength} characters.` };
  }

  // Reject SQL query injection patterns
  for (const pattern of SQL_QUERY_PATTERNS) {
    if (pattern.test(sanitized)) {
      return { isValid: false, error: `${fieldName} contains disallowed query syntax.` };
    }
  }

  // Reject script / XSS patterns
  for (const pattern of SCRIPT_XSS_PATTERNS) {
    if (pattern.test(sanitized)) {
      return { isValid: false, error: `${fieldName} contains disallowed HTML/script syntax.` };
    }
  }

  return { isValid: true, value: sanitized };
}

/**
 * Validates telephone / mobile numbers.
 */
export function validatePhone(
  input: any,
  options: { required?: boolean; fieldName?: string } = {}
): ValidationResult<string> {
  const { required = false, fieldName = "Phone number" } = options;

  if (input === undefined || input === null || input === "") {
    if (required) {
      return { isValid: false, error: `${fieldName} is required.` };
    }
    return { isValid: true, value: "" };
  }

  if (typeof input !== "string") {
    return { isValid: false, error: `${fieldName} must be a string.` };
  }

  const trimmed = input.trim();

  if (!PHONE_REGEX.test(trimmed)) {
    return { isValid: false, error: `Invalid ${fieldName.toLowerCase()} format. Must contain 7 to 20 valid phone digits.` };
  }

  return { isValid: true, value: trimmed };
}

/**
 * Validates identifiers (IDs, foreign keys, codes).
 */
export function validateId(
  input: any,
  fieldName = "ID"
): ValidationResult<string> {
  if (input === undefined || input === null || input === "") {
    return { isValid: false, error: `${fieldName} is required.` };
  }

  if (typeof input !== "string") {
    return { isValid: false, error: `${fieldName} must be a string.` };
  }

  const trimmed = input.trim();

  if (!ID_REGEX.test(trimmed)) {
    return { isValid: false, error: `Invalid ${fieldName.toLowerCase()} format.` };
  }

  return { isValid: true, value: trimmed };
}

/**
 * Strips passwordHash and password from user objects or arrays of objects
 * to eliminate sensitive credential data leakage across APIs.
 */
export function stripSensitiveUserData<T>(data: T): T {
  if (!data) return data;

  if (Array.isArray(data)) {
    return data.map((item) => stripSensitiveUserData(item)) as unknown as T;
  }

  if (typeof data === "object" && data !== null) {
    const clone: any = { ...data };
    delete clone.passwordHash;
    delete clone.password;

    // Also sanitize nested objects (e.g. supervisor, user, verifiedBy)
    for (const key of Object.keys(clone)) {
      if (typeof clone[key] === "object" && clone[key] !== null) {
        clone[key] = stripSensitiveUserData(clone[key]);
      }
    }
    return clone;
  }

  return data;
}
