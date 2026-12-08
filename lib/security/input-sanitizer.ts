/**
 * Input sanitisation. Moved out of `rate-limiter.ts`, whose module scope
 * starts cleanup timers: anything that only needed to clean a string got
 * those timers too, which kept test runs from exiting.
 */
export class InputSanitizer {
  // Sanitize string inputs to prevent XSS
  static sanitizeString(input: string): string {
    return input
      .replace(/[<>]/g, '') // Remove angle brackets
      .replace(/javascript:/gi, '') // Remove javascript: protocol
      .replace(/on\w+=/gi, '') // Remove event handlers
      .trim();
  }

  // Sanitize appointment notes and comments
  static sanitizeNotes(notes: string): string {
    return this.sanitizeString(notes)
      .replace(/[^\w\s\-.,!?()]/g, '') // Allow only safe characters
      .substring(0, 1000); // Limit length
  }

  // Sanitize client information
  static sanitizeClientInfo(info: {
    name?: string;
    email?: string;
    phone?: string;
  }) {
    return {
      name: info.name
        ? this.sanitizeString(info.name).substring(0, 100)
        : undefined,
      email: info.email ? info.email.toLowerCase().trim() : undefined,
      phone: info.phone
        ? info.phone.replace(/[^\d\s\-\(\)\+]/g, '')
        : undefined,
    };
  }

  // Validate and sanitize business context
  static validateBusinessContext(
    businessId: string,
    userBusinessIds: string[]
  ): boolean {
    if (!businessId || typeof businessId !== 'string') {
      return false;
    }

    // Check if user has access to this business
    return userBusinessIds.includes(businessId);
  }
}
