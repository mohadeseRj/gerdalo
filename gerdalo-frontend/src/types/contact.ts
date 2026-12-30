/**
 * Types for Contact API:
 * Public: POST api/{lang}/v1/contact (submit form)
 * Admin:  GET/PUT/DELETE api/{lang}/v1/website/contacts (list, get, update, delete)
 */

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  body: string;
  company_name: string | null;
  phone_number: string | null;
  order_number: number | null;
  topic: string;
  reply_channel: string | null;
  designer_name: string | null;
  ip_address: string | null;
  read_at: string | null;
  replied_at: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Public form submission body — provide email and/or phone_number */
export interface ContactSubmitRequest {
  name: string;
  email?: string;
  body: string;
  company_name?: string;
  phone_number?: string;
  order_number?: number;
  designer?: string;
}

/** Admin update body: read_at/replied_at true = set to now, false = clear */
export interface ContactUpdateRequest {
  read_at?: boolean;
  replied_at?: boolean;
  admin_notes?: string | null;
  topic?: string;
  reply_channel?: string | null;
}

export interface ContactPaginatedData {
  current_page: number;
  data: Contact[];
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
}

export interface ContactListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: ContactPaginatedData;
}

export interface ContactSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: Contact;
}

/** Success response for public submit (201) */
export interface ContactSubmitResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: { id: number };
}
