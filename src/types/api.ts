export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code:
      | "VALIDATION_ERROR"
      | "UNAUTHENTICATED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "CONFLICT"
      | "RATE_LIMITED"
      | "INTERNAL_ERROR";
    message: string;
    /** Field-level problems, present on validation errors. */
    details?: { field: string; message: string }[];
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
