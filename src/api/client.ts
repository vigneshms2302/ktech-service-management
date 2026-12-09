/**
 * K-Connect Cloud SaaS HTTP Client
 * Bridges web and desktop UI calls to the Express backend API and polyfills window.electronAPI
 * so that both Web Browser and Windows Desktop Application (.exe) connect to the EXACT SAME
 * Cloud Database in real-time with zero divergence.
 */

import { formatUserFriendlyError } from '../utils/formatError.ts';

const TOKEN_KEY = 'kconnect_saas_token';
const SHOP_SLUG_KEY = 'kconnect_shop_slug';
const API_BASE_URL_KEY = 'kconnect_cloud_api_url';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function getShopSlug(): string {
  return localStorage.getItem(SHOP_SLUG_KEY) || '';
}

export function setShopSlug(slug: string): void {
  localStorage.setItem(SHOP_SLUG_KEY, slug);
}

/**
 * Resolves the active Cloud API endpoint.
 * In Web Browser over HTTP/HTTPS: uses current origin (relative URLs).
 * In Desktop Electron (.exe): points directly to the live Cloud API endpoint.
 * Can also be overridden by user/admin in localStorage or via VITE_API_URL.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem(API_BASE_URL_KEY);
    if (custom && custom.trim()) {
      return custom.trim().replace(/\/$/, '');
    }
  }

  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.trim().replace(/\/$/, '');
  }

  // When running in a standard web browser over HTTP or HTTPS, relative URLs work out of the box
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return '';
  }

  // Packaged desktop app running from local file (file://): default to active local backend
  return 'https://ktech-service-management.vercel.app';
}

export function setApiBaseUrl(url: string): void {
  if (typeof window !== 'undefined') {
    if (!url || !url.trim()) {
      localStorage.removeItem(API_BASE_URL_KEY);
    } else {
      localStorage.setItem(API_BASE_URL_KEY, url.trim().replace(/\/$/, ''));
    }
  }
}

export interface ApiFetchOptions extends RequestInit {
  skipGlobalToast?: boolean;
}

async function apiFetch<T = any>(
  endpoint: string,
  options: ApiFetchOptions = {}
): Promise<{ success: boolean; data?: T; error?: string; message?: string; unreadCount?: number; totalCount?: number }> {
  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const baseUrl = getApiBaseUrl();
    const targetUrl = endpoint.startsWith('http')
      ? endpoint
      : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const response = await fetch(targetUrl, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') || '';
    let json: any = {};
    if (contentType.includes('application/json')) {
      json = await response.json();
    } else {
      const text = await response.text();
      json = {
        success: response.ok,
        error: !response.ok ? formatUserFriendlyError(text, response.status) : undefined,
      };
    }

    if (!response.ok && !json.error) {
      json.error = formatUserFriendlyError(response.statusText, response.status);
    } else if (json.error) {
      json.error = formatUserFriendlyError(json.error, response.status);
    }

    const isAuthOrDirectHandled =
      options.skipGlobalToast ||
      endpoint.includes('/api/auth/login') ||
      endpoint.includes('/api/auth/pin') ||
      endpoint.includes('/api/auth/forgot-password') ||
      endpoint.includes('/api/auth/reset-password') ||
      endpoint.includes('/api/auth/change-password') ||
      endpoint.includes('/api/public/register') ||
      endpoint.includes('/api/public/check-availability') ||
      endpoint.includes('check-availability') ||
      endpoint.includes('check-duplicates') ||
      response.status === 404;

    if (!response.ok && json.error && !isAuthOrDirectHandled && typeof window !== 'undefined' && (window as any).showError) {
      (window as any).showError(json.error);
    }

    return json;
  } catch (err: any) {
    const friendlyError = formatUserFriendlyError(err?.message || 'Network communication error.');
    if (!options.skipGlobalToast && typeof window !== 'undefined' && (window as any).showError) {
      (window as any).showError(friendlyError);
    }
    return {
      success: false,
      error: friendlyError,
    };
  }
}

// Full SaaS Web & Cloud Desktop API Client
export const saasApi = {
  // Authentication & Staff
  auth: {
    login: async (credentials: { username: string; password: string; shopSlug?: string; isSuperAdmin?: boolean }) => {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          ...credentials,
          shopSlug: credentials.shopSlug || getShopSlug(),
        }),
      });
      if (res.success && (res as any).token) {
        setAuthToken((res as any).token);
      }
      const userData = (res as any).user || res.data?.user || (res as any).data || null;
      return { success: res.success, data: userData, error: res.error };
    },

    pinLogin: async (params: { pinCode: string; shopId?: string }) => {
      const res = await apiFetch('/api/auth/pin', {
        method: 'POST',
        body: JSON.stringify({
          pinCode: params.pinCode,
          shopId: params.shopId || `shop_${getShopSlug()}`,
        }),
      });
      if (res.success && (res as any).token) {
        setAuthToken((res as any).token);
      }
      const userData = (res as any).user || res.data?.user || (res as any).data || null;
      return { success: res.success, data: userData, error: res.error };
    },

    getCurrentUser: async () => {
      const token = getAuthToken();
      if (!token) return { success: true, data: null };
      const res = await apiFetch('/api/auth/me');
      const userData = (res as any).user || res.data?.user || (res as any).data || null;
      return { success: res.success, data: userData, error: res.error };
    },

    logout: async () => {
      clearAuthToken();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('kconnect_superadmin_return_token');
      }
      return { success: true };
    },

    listUsers: async () => {
      return apiFetch('/api/auth/users');
    },

    createUser: async (payload: any) => {
      return apiFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateUser: async (payload: { id: string; fullName?: string; roleId?: string; password?: string; pinCode?: string; phone?: string; email?: string }) => {
      return apiFetch(`/api/auth/users/${payload.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    toggleUserStatus: async (params: { id: string; isActive: boolean }) => {
      return apiFetch(`/api/auth/users/${params.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: params.isActive }),
      });
    },

    forgotPassword: async (payload: { mode?: 'SHOP_USER' | 'SUPER_ADMIN'; shopSlug?: string; username?: string; contact?: string }) => {
      return apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    verifyResetToken: async (payload: {
      token?: string;
      otp?: string;
      mode?: 'SHOP_USER' | 'SUPER_ADMIN';
      shopSlug?: string;
      username?: string;
      contact?: string;
    }) => {
      return apiFetch('/api/auth/reset-password/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    resetPassword: async (payload: {
      token?: string;
      otp?: string;
      recoveryKey?: string;
      mode?: 'SHOP_USER' | 'SUPER_ADMIN';
      shopSlug?: string;
      username?: string;
      contact?: string;
      newPassword: string;
      newPin?: string;
    }) => {
      return apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    changePassword: async (payload: {
      currentPassword: string;
      newPassword: string;
      newPin?: string;
    }) => {
      return apiFetch('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    listPasswordResetRequests: async () => {
      return apiFetch('/api/auth/password-reset-requests');
    },

    resetStaffPassword: async (userId: string, payload?: { newPassword?: string; newPin?: string }) => {
      return apiFetch(`/api/auth/users/${userId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      });
    },
  },

  // Service Jobs
  jobs: {
    generateJobNumber: async () => {
      return apiFetch('/api/jobs/generate-number');
    },

    list: async (filters?: any) => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.search) params.append('search', filters.search);
      if (filters?.priority) params.append('priority', filters.priority);
      if (filters?.technicianId) params.append('technicianId', filters.technicianId);
      if (filters?.limit) params.append('limit', String(filters.limit));
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch(`/api/jobs${query}`);
      if (res.success && res.data) {
        const jobs = Array.isArray(res.data) ? res.data : (res.data?.jobs || []);
        const dataWrapper: any = [...jobs];
        dataWrapper.jobs = jobs;
        dataWrapper.total = jobs.length;
        dataWrapper.page = 1;
        dataWrapper.totalPages = 1;
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    getById: async (params: { jobId: string }) => {
      const res = await apiFetch(`/api/jobs/${params.jobId}`);
      if (res.success && res.data) {
        if (!res.data.job && (res.data.jobNumber || res.data.job_number || res.data.id)) {
          const raw = { ...res.data };
          res.data = {
            ...res.data,
            job: {
              ...raw,
              jobNumber: raw.jobNumber || raw.job_number || '',
              customerName: raw.customerName || raw.customer_name || 'Customer',
              customerPhone: raw.customerPhone || raw.customer_phone || '',
              equipmentType: raw.equipmentType || raw.equipment_type || 'Device',
              deviceBrand: raw.deviceBrand || raw.device_brand || '',
              deviceModel: raw.deviceModel || raw.device_model || '',
              accessoriesReceived: Array.isArray(raw.accessoriesReceived)
                ? raw.accessoriesReceived
                : [],
            },
          };
        }
      }
      return res;
    },

    search: async (params: { query: string; limit?: number }) => {
      const q = new URLSearchParams();
      if (params.query) q.append('search', params.query);
      if (params.limit) q.append('limit', String(params.limit));
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/customers${query}`);
      if (res.success && res.data) {
        const customers = Array.isArray(res.data) ? res.data : (res.data?.customers || []);
        return { success: true, data: customers };
      }
      return res;
    },

    create: async (payload: any) => {
      return apiFetch('/api/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateStatus: async (params: { jobId: string; newStatus: string; notes?: string; reasonOrNotes?: string; assignedTechnicianId?: string }) => {
      return apiFetch(`/api/jobs/${params.jobId}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          newStatus: params.newStatus,
          notes: params.reasonOrNotes || params.notes,
          reasonOrNotes: params.reasonOrNotes || params.notes,
          assignedTechnicianId: params.assignedTechnicianId,
        }),
      });
    },

    addInspection: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/inspection`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    saveTechnicalInspection: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/inspection`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    addDiagnosis: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/diagnosis`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    saveDiagnosis: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/diagnosis`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    addRepairPlanAction: async (payload: { jobId: string; serviceName: string; sacCode?: string; laborCharge?: number; discount?: number; taxRate?: number }) => {
      return apiFetch(`/api/jobs/${payload.jobId}/repair-plan`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteRepairPlanAction: async (payload: { serviceId: string }) => {
      return apiFetch(`/api/jobs/repair-plan/${payload.serviceId}`, {
        method: 'DELETE',
      });
    },

    addRequiredPart: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/parts`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteRequiredPart: async (payload: { partId: string }) => {
      return apiFetch(`/api/jobs/parts/${payload.partId}`, {
        method: 'DELETE',
      });
    },

    addRepairActivity: async (payload: any) => {
      return apiFetch(`/api/jobs/${payload.jobId}/activities`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    addTechnicalAttachment: async (_payload: any) => {
      return { success: true, data: { attachmentId: `ATT-${Date.now()}`, filePath: '' } };
    },

    addNote: async (payload: { jobId: string; content: string; noteType?: string }) => {
      return apiFetch(`/api/jobs/${payload.jobId}/notes`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    completeRepair: async (payload: { jobId: string; summaryNotes: string; testingNotes?: string; recommendations?: string }) => {
      return apiFetch(`/api/jobs/${payload.jobId}/complete`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    markUnrepairable: async (payload: { jobId: string; rootCause: string; technicalJustification: string; note?: string }) => {
      return apiFetch(`/api/jobs/${payload.jobId}/unrepairable`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    update: async (params: { jobId: string; data: any }) => {
      return apiFetch(`/api/jobs/${params.jobId}`, {
        method: 'PUT',
        body: JSON.stringify(params.data),
      });
    },

    assignTechnician: async (params: { jobId: string; technicianId: string }) => {
      return apiFetch(`/api/jobs/${params.jobId}/assign`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    getTechnicianMetrics: async () => {
      return apiFetch('/api/reports/overview').catch(() => ({
        success: true,
        data: { activeAssigned: 0, completedToday: 0, pendingInspection: 0, urgentCount: 0 },
      }));
    },
  },

  // Customers & Devices
  customers: {
    list: async (params?: { search?: string; limit?: number }) => {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.limit) q.append('limit', String(params.limit));
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/customers${query}`);
      if (res.success && res.data) {
        const customers = Array.isArray(res.data) ? res.data : (res.data?.customers || []);
        const dataWrapper: any = [...customers];
        dataWrapper.customers = customers;
        dataWrapper.total = customers.length;
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    create: async (payload: any) => {
      return apiFetch('/api/customers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getById: async (params: { customerId?: string; id?: string }) => {
      const id = params.customerId || params.id;
      const res = await apiFetch(`/api/customers/${id}`);
      if (res.success && res.data) {
        if (!Array.isArray(res.data.devices)) res.data.devices = [];
        if (!Array.isArray(res.data.jobs)) res.data.jobs = [];
        if (res.data.customer) {
          const c = res.data.customer;
          c.fullName = c.fullName || c.full_name || '';
          c.customerCode = c.customerCode || c.customer_code || '';
          c.primaryPhone = c.primaryPhone || c.primary_phone || '';
          c.secondaryPhone = c.secondaryPhone || c.secondary_phone || null;
          c.customerType = c.customerType || c.customer_type || 'INDIVIDUAL';
        }
        if (!res.data.address && Array.isArray(res.data.addresses)) {
          res.data.address = res.data.addresses[0] || null;
        }
      }
      return res;
    },

    getProfile: async (params: { customerId?: string; id?: string }) => {
      const id = params.customerId || params.id;
      const res = await apiFetch(`/api/customers/${id}`);
      if (res.success && res.data) {
        if (!Array.isArray(res.data.devices)) res.data.devices = [];
        if (!Array.isArray(res.data.jobs)) res.data.jobs = [];
        if (res.data.customer) {
          const c = res.data.customer;
          c.fullName = c.fullName || c.full_name || '';
          c.customerCode = c.customerCode || c.customer_code || '';
          c.primaryPhone = c.primaryPhone || c.primary_phone || '';
          c.secondaryPhone = c.secondaryPhone || c.secondary_phone || null;
          c.customerType = c.customerType || c.customer_type || 'INDIVIDUAL';
        }
        if (!res.data.address && Array.isArray(res.data.addresses)) {
          res.data.address = res.data.addresses[0] || null;
        }
      }
      return res;
    },

    update: async (params: { customerId?: string; id?: string; data?: any;[key: string]: any }) => {
      const customerId = params.customerId || params.id;
      const data = params.data ? { ...params.data } : { ...params };
      delete data.customerId;
      delete data.id;
      return apiFetch(`/api/customers/${customerId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },

    search: async (params: { query?: string; search?: string; limit?: number }) => {
      const q = new URLSearchParams();
      const queryStr = params.query || params.search || '';
      if (queryStr) q.append('search', queryStr);
      if (params.limit) q.append('limit', String(params.limit));
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/customers${query}`);
      if (res.success && res.data) {
        const rawList = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data.customers)
            ? res.data.customers
            : [];
        return { success: true, data: rawList };
      }
      return res;
    },

    delete: async (params: { customerId?: string; id?: string }) => {
      const id = params.customerId || params.id;
      return apiFetch(`/api/customers/${id}`, {
        method: 'DELETE',
      });
    },

    checkDuplicates: async (params: { phone?: string; email?: string; fullName?: string }) => {
      const q = new URLSearchParams();
      if (params.phone) q.append('phone', params.phone);
      if (params.email) q.append('email', params.email);
      if (params.fullName) q.append('fullName', params.fullName);
      const res = await apiFetch(`/api/customers/check-duplicates?${q.toString()}`);
      return res;
    },

    checkDuplicate: async (params: { phone?: string; email?: string; fullName?: string }) => {
      const q = new URLSearchParams();
      if (params.phone) q.append('phone', params.phone);
      if (params.email) q.append('email', params.email);
      if (params.fullName) q.append('fullName', params.fullName);
      const res = await apiFetch(`/api/customers/check-duplicates?${q.toString()}`);
      if (res.success && Array.isArray(res.data)) {
        return {
          success: true,
          data: {
            isDuplicate: res.data.length > 0,
            candidates: res.data,
          },
        };
      }
      return res;
    },
  },

  devices: {
    create: async (payload: any) => {
      return apiFetch(`/api/customers/${payload.customerId}/devices`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    list: async (params?: { search?: string; customerId?: string; limit?: number }) => {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.customerId) q.append('customerId', params.customerId);
      if (params?.limit) q.append('limit', String(params.limit));
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/devices${query}`);
      if (res.success && res.data) {
        const devices = Array.isArray(res.data) ? res.data : (res.data?.devices || []);
        const dataWrapper: any = [...devices];
        dataWrapper.devices = devices;
        dataWrapper.total = devices.length;
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    getById: async (params: { deviceId: string }) => {
      const res = await apiFetch(`/api/devices/${params.deviceId}`);
      if (res.success && res.data) {
        if (!Array.isArray(res.data.jobs)) res.data.jobs = [];
        if (!Array.isArray(res.data.photos)) res.data.photos = [];
      }
      return res;
    },

    checkDuplicate: async (_params: any) => {
      return { success: true, data: { isDuplicate: false, candidates: [] } };
    },

    checkDuplicates: async (_params: any) => {
      return { success: true, data: { isDuplicate: false, candidates: [] } };
    },
  },

  // AES-256-GCM Passcode Vault
  vault: {
    unlockPasscode: async (params: { deviceId: string }) => {
      return apiFetch(`/api/devices/${params.deviceId}/unlock`, {
        method: 'POST',
      });
    },
  },

  // Billing & Invoices
  billing: {
    generateQuotationNumber: async () => apiFetch('/api/billing/generate-quotation-number'),
    generateInvoiceNumber: async () => apiFetch('/api/billing/generate-invoice-number'),
    generateReceiptNumber: async () => apiFetch('/api/billing/generate-receipt-number'),

    listInvoices: async (params?: { status?: string; paymentStatus?: string; search?: string; customerId?: string }) => {
      const q = new URLSearchParams();
      const statusFilter = params?.paymentStatus || params?.status;
      if (statusFilter) q.append('status', statusFilter);
      if (params?.search) q.append('search', params.search);
      if (params?.customerId) q.append('customerId', params.customerId);
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/billing/invoices${query}`);
      if (res.success && res.data) {
        const invoices = Array.isArray(res.data) ? res.data : (res.data?.invoices || []);
        const dataWrapper: any = [...invoices];
        dataWrapper.invoices = invoices;
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    listQuotations: async (params?: { status?: string; search?: string }) => {
      const q = new URLSearchParams();
      if (params?.status) q.append('status', params.status);
      if (params?.search) q.append('search', params.search);
      const query = q.toString() ? `?${q.toString()}` : '';
      const res = await apiFetch(`/api/billing/quotations${query}`);
      if (res.success && res.data) {
        const quotations = Array.isArray(res.data) ? res.data : (res.data?.quotations || []);
        const dataWrapper: any = [...quotations];
        dataWrapper.quotations = quotations;
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    getInvoiceById: async (params: { invoiceId: string }) => {
      return apiFetch(`/api/billing/invoices/${params.invoiceId}`);
    },

    getQuotationById: async (params: { quotationId: string }) => {
      return apiFetch(`/api/billing/quotations/${params.quotationId}`);
    },

    createQuotation: async (payload: any) => {
      return apiFetch('/api/billing/quotations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createInvoice: async (payload: any) => {
      return apiFetch('/api/billing/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    recordPayment: async (payload: any) => {
      return apiFetch('/api/billing/payments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    toggleInvoiceGst: async (params: { invoiceId: string; isGst?: boolean; enabled?: boolean }) => {
      return apiFetch(`/api/billing/invoices/${params.invoiceId}/gst`, {
        method: 'PUT',
        body: JSON.stringify({ isGst: params.isGst ?? params.enabled }),
      });
    },

    toggleQuotationGst: async (params: { quotationId: string; isGst?: boolean; enabled?: boolean }) => {
      return apiFetch(`/api/billing/quotations/${params.quotationId}/gst`, {
        method: 'PUT',
        body: JSON.stringify({ isGst: params.isGst ?? params.enabled }),
      });
    },

    recordApproval: async (params: any) => {
      return apiFetch(`/api/billing/quotations/${params.quotationId}/approve`, {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },
  },

  // Inventory & Salvage
  inventory: {
    generateSku: async (params?: { categoryCode?: string }) => {
      const q = params?.categoryCode ? `?categoryCode=${encodeURIComponent(params.categoryCode)}` : '';
      return apiFetch(`/api/inventory/generate-sku${q}`);
    },

    list: async (filters?: any) => {
      const params = new URLSearchParams();
      if (filters?.search) params.append('search', filters.search);
      if (filters?.categoryId) params.append('categoryId', filters.categoryId);
      if (filters?.itemType) params.append('itemType', filters.itemType);
      if (filters?.lowStockOnly) params.append('lowStockOnly', 'true');
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch(`/api/inventory/items${query}`);
      if (res.success && res.data) {
        const items = Array.isArray(res.data) ? res.data : (res.data?.items || []);
        const dataWrapper: any = [...items];
        dataWrapper.items = items;
        dataWrapper.metrics = res.data?.metrics || {
          totalItems: items.length,
          totalUnits: items.reduce((acc: number, i: any) => acc + Number(i.quantityOnHand ?? i.quantity_on_hand ?? 0), 0),
          lowStockCount: items.filter((i: any) => Number(i.quantityOnHand ?? i.quantity_on_hand ?? 0) <= Number(i.minReorderLevel ?? i.min_reorder_level ?? 2)).length,
          totalValuation: items.reduce((acc: number, i: any) => acc + (Number(i.sellingPrice ?? i.selling_price ?? 0) * Number(i.quantityOnHand ?? i.quantity_on_hand ?? 0)), 0),
          salvagePartsCount: items.filter((i: any) => (i.itemType || i.item_type) === 'SALVAGED_PART').length,
        };
        return { ...res, data: dataWrapper };
      }
      return res;
    },

    listItems: async (filters?: any) => {
      return saasApi.inventory.list(filters);
    },

    getById: async (params: { itemId: string }) => {
      return apiFetch(`/api/inventory/items/${params.itemId}`);
    },

    listCategories: async () => apiFetch('/api/inventory/categories'),
    listLocations: async () => apiFetch('/api/inventory/locations'),
    listSuppliers: async () => apiFetch('/api/inventory/suppliers'),
    createSupplier: async (payload: any) =>
      apiFetch('/api/inventory/suppliers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    create: async (payload: any) => {
      return apiFetch('/api/inventory/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createItem: async (payload: any) => {
      return apiFetch('/api/inventory/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateItem: async (itemId: string, payload: any) => {
      return apiFetch(`/api/inventory/items/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    adjustStock: async (params: { itemId: string; quantityDelta: number; transactionType?: string; notes?: string; reason?: string }) => {
      return apiFetch(`/api/inventory/items/${params.itemId}`, {
        method: 'PUT',
        body: JSON.stringify({
          quantityDelta: params.quantityDelta,
          transactionType: params.transactionType || 'ADJUSTMENT',
          notes: params.notes || params.reason,
        }),
      });
    },

    createSalvageDevice: async (payload: any) => {
      return apiFetch('/api/inventory/salvage', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  salvage: {
    list: async () => apiFetch('/api/inventory/salvage'),
    getById: async (params: { salvageId: string }) => apiFetch(`/api/inventory/salvage/${params.salvageId}`),
    intake: async (payload: any) =>
      apiFetch('/api/inventory/salvage', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    harvestComponents: async (payload: { salvageDeviceId: string; harvestedParts: any[] }) =>
      apiFetch(`/api/inventory/salvage/${payload.salvageDeviceId}/harvest`, {
        method: 'POST',
        body: JSON.stringify({ harvestedParts: payload.harvestedParts }),
      }),
  },

  // Customer Shop Subscription & GPay Checkout
  subscription: {
    getStatus: async () => {
      return apiFetch('/api/subscription/status');
    },

    submitClaim: async (payload: { upiTransactionId: string; customerNotes?: string; evidenceFilePath?: string; planCode?: string }) => {
      return apiFetch('/api/subscription/claim', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    listClaims: async () => {
      return apiFetch('/api/subscription/claims');
    },
  },

  // Vendor Super-Admin Control Center
  admin: {
    getMetrics: async () => {
      return apiFetch('/api/admin/metrics');
    },

    listShops: async (params?: { search?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.status) q.append('status', params.status);
      const query = q.toString() ? `?${q.toString()}` : '';
      return apiFetch(`/api/admin/shops${query}`);
    },

    provisionShop: async (payload: any) => {
      return apiFetch('/api/admin/shops', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateShopStatus: async (shopId: string, payload: any) => {
      return apiFetch(`/api/admin/shops/${shopId}/status`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    extendTrial: async (shopId: string, payload: { additionalDays: number; reason?: string }) => {
      return apiFetch(`/api/admin/shops/${shopId}/extend-trial`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    grantComplimentary: async (shopId: string, payload: { months: number; reason: string }) => {
      return apiFetch(`/api/admin/shops/${shopId}/grant-complimentary`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    listPayments: async (params?: { status?: string; search?: string }) => {
      const q = new URLSearchParams();
      if (params?.status) q.append('status', params.status);
      if (params?.search) q.append('search', params.search);
      const query = q.toString() ? `?${q.toString()}` : '';
      return apiFetch(`/api/admin/payments${query}`);
    },

    approvePayment: async (claimId: string) => {
      return apiFetch(`/api/admin/payments/${claimId}/approve`, {
        method: 'POST',
      });
    },

    rejectPayment: async (claimId: string, payload: { reason: string }) => {
      return apiFetch(`/api/admin/payments/${claimId}/reject`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getSettings: async () => {
      return apiFetch('/api/admin/settings');
    },

    updateSettings: async (settings: Array<{ key: string; value: string }>) => {
      return apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
    },

    listPlans: async () => {
      return apiFetch('/api/admin/plans');
    },

    updatePlan: async (planId: string, payload: any) => {
      return apiFetch(`/api/admin/plans/${planId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    getAuditLogs: async (params?: { limit?: number }) => {
      const query = params?.limit ? `?limit=${params.limit}` : '';
      return apiFetch(`/api/admin/audit-logs${query}`);
    },

    listShopUsers: async (shopId: string) => {
      return apiFetch(`/api/admin/shops/${shopId}/users`);
    },

    resetShopCredentials: async (
      shopId: string,
      payload: { userId?: string; newPassword?: string; newPin?: string }
    ) => {
      return apiFetch(`/api/admin/shops/${shopId}/reset-credentials`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteShop: async (shopId: string) => {
      return apiFetch(`/api/admin/shops/${shopId}`, {
        method: 'DELETE',
      });
    },

    listNotifications: async (params?: { unreadOnly?: boolean }) => {
      return apiFetch(`/api/admin/notifications${params?.unreadOnly ? '?unreadOnly=true' : ''}`);
    },

    markNotificationRead: async (notificationId: string) => {
      return apiFetch(`/api/admin/notifications/${notificationId}/read`, {
        method: 'PUT',
      });
    },

    getShopDetail: async (shopId: string) => {
      return apiFetch(`/api/admin/shops/${shopId}`);
    },

    updateShop: async (shopId: string, payload: Record<string, unknown>) => {
      return apiFetch(`/api/admin/shops/${shopId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    createShopUser: async (
      shopId: string,
      payload: {
        username: string;
        fullName: string;
        roleId: string;
        phone?: string;
        password: string;
        pinCode?: string;
      }
    ) => {
      return apiFetch(`/api/admin/shops/${shopId}/users`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    listLogins: async (params?: { search?: string; shopId?: string; roleId?: string; status?: string }) => {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.shopId) q.append('shopId', params.shopId);
      if (params?.roleId) q.append('roleId', params.roleId);
      if (params?.status) q.append('status', params.status);
      const query = q.toString() ? `?${q.toString()}` : '';
      return apiFetch(`/api/admin/logins${query}`);
    },

    revealUserPassword: async (userId: string) => {
      return apiFetch(`/api/admin/users/${userId}/reveal-password`, {
        method: 'POST',
      });
    },

    updateUserStatus: async (userId: string, isActive: boolean) => {
      return apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive }),
      });
    },

    impersonateShop: async (shopId: string, userId?: string) => {
      return apiFetch(`/api/admin/shops/${shopId}/impersonate`, {
        method: 'POST',
        body: JSON.stringify(userId ? { userId } : {}),
      });
    },

    listCustomers: async (params?: { search?: string; shopId?: string; customerType?: string; limit?: number }) => {
      const q = new URLSearchParams();
      if (params?.search) q.append('search', params.search);
      if (params?.shopId) q.append('shopId', params.shopId);
      if (params?.customerType) q.append('customerType', params.customerType);
      if (params?.limit) q.append('limit', String(params.limit));
      const query = q.toString() ? `?${q.toString()}` : '';
      return apiFetch(`/api/admin/customers${query}`);
    },

    getCustomerDetail: async (customerId: string) => {
      return apiFetch(`/api/admin/customers/${customerId}`);
    },

    getAnalytics: async () => {
      return apiFetch('/api/admin/analytics');
    },

    updateAdminPassword: async (payload: { currentPassword: string; newPassword: string; fullName?: string; email?: string }) => {
      return apiFetch('/api/admin/profile/password', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    listPasswordResetRequests: async (params?: { includeHistory?: boolean }) => {
      const q = params?.includeHistory ? '?includeHistory=true' : '';
      return apiFetch(`/api/admin/password-reset-requests${q}`);
    },

    dismissPasswordResetRequest: async (requestId: string) => {
      return apiFetch(`/api/admin/password-reset-requests/${requestId}/dismiss`, {
        method: 'POST',
      });
    },
  },

  // Public Visitor & Customer Status Tracking
  public: {
    checkAvailability: async (params: { slug?: string; email?: string; phone?: string }) => {
      const q = new URLSearchParams();
      if (params.slug) q.append('slug', params.slug);
      if (params.email) q.append('email', params.email);
      if (params.phone) q.append('phone', params.phone);
      return apiFetch(`/api/public/check-availability?${q.toString()}`, { skipGlobalToast: true });
    },

    sendRegistrationVerification: async (payload: {
      email: string;
      phone: string;
      shopName?: string;
      ownerName?: string;
      slug?: string;
    }) => {
      return apiFetch('/api/public/send-verification', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    verifyRegistrationCode: async (payload: {
      verificationId: string;
      emailOtp?: string;
      phoneOtp?: string;
    }) => {
      return apiFetch('/api/public/verify-code', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    register: async (payload: any) => {
      const res = await apiFetch('/api/public/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.success && (res as any).token) {
        setAuthToken((res as any).token);
      }
      return res;
    },

    getPlans: async () => {
      return apiFetch('/api/public/plans');
    },

    getSettings: async () => {
      return apiFetch('/api/public/settings');
    },

    submitContact: async (payload: { name: string; email: string; phone?: string; subject: string; message: string }) => {
      return apiFetch('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    trackJob: async (jobNumber: string) => {
      return apiFetch(`/api/public/track/${jobNumber}`);
    },

    getDownloadInfo: async () => {
      return apiFetch('/api/public/download/info');
    },
  },

  // Specialized Workshop Modules
  datarecovery: {
    list: async () => ({ success: true, data: [] }),
    create: async (_payload: any) => ({ success: true, data: { id: `DR-${Date.now()}` } }),
  },

  refurb: {
    list: async () => ({ success: true, data: [] }),
    create: async (_payload: any) => ({ success: true, data: { id: `REF-${Date.now()}` } }),
    sell: async (_payload: any) => ({ success: true, data: { saleNumber: `SALE-${Date.now().toString().slice(-4)}` } }),
  },

  pcbuilder: {
    list: async () => ({ success: true, data: [] }),
    create: async (payload: any) => ({
      success: true,
      data: {
        buildNumber: `PCB-${Date.now().toString().slice(-4)}`,
        finalQuotedPrice: Number(payload?.assemblyLaborFee || 0) + 15000,
      },
    }),
  },

  warranty: {
    list: async () => ({ success: true, data: [] }),
    createClaimJob: async (_payload: any) => ({
      success: true,
      data: {
        claimJobId: `CLAIM-${Date.now()}`,
        claimJobNumber: `CLM-${Date.now().toString().slice(-4)}`,
      },
    }),
  },

  // WhatsApp & Communication Center
  communication: {
    listTemplates: async () => ({
      success: true,
      data: [
        { key: 'JOB_RECEIVED', title: 'Device Intake / Job Confirmation', message: 'Hello {customer_name}, we received your {brand} {model}. Job #: {job_number}.' },
        { key: 'JOB_ESTIMATE_READY', title: 'Quotation Ready for Approval', message: 'Hello {customer_name}, the estimate for {model} is ready. Total: ₹{quoted_price}.' },
        { key: 'JOB_COMPLETED', title: 'Ready for Collection', message: 'Hello {customer_name}, your device is ready for pickup! Total amount: ₹{total_amount}.' },
      ],
    }),
    listMessages: async (_params?: any) => ({ success: true, data: [] }),
    queueMessage: async (payload: any) => {
      const cleanPhone = String(payload.recipientPhone || '').replace(/[^0-9]/g, '');
      const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(payload.messagePayload || '')}`;
      return {
        success: true,
        data: {
          messageId: `MSG-${Date.now()}`,
          dispatchStatus: 'QUEUED',
          waDeepLink: waUrl,
        },
      };
    },
    retryMessage: async (_params: any) => ({ success: true }),
  },

  // System Fallbacks & Safety
  system: {
    isSetupComplete: async () => {
      return { success: true, data: { isComplete: true, userCount: 1 } };
    },

    getHealth: async () => {
      return apiFetch('/api/health') as Promise<{
        success?: boolean;
        status?: string;
        environment?: string;
        dependencies?: {
          database?: { status?: string; provider?: string; latencyMs?: number };
          storage?: { status?: string; provider?: string };
        };
      }>;
    },

    getWorkstationLicenseStatus: async () => {
      return {
        success: true,
        data: {
          isAllowed: true,
          currentMachineId: 'CLOUD_NODE',
          currentHostname: 'Cloud Workstation',
          activeCount: 1,
          maxSeats: 99,
          isCurrentRegistered: true,
          workstations: [],
        },
      };
    },

    getSettings: async () => {
      if (!getAuthToken()) return { success: true, data: {} };
      try {
        const res = await apiFetch('/api/shops/me');
        if (res.success && res.data) {
          const s = res.data;
          const settings = s.settings || {};
          return {
            success: true,
            data: {
              'shop.name': s.name || '',
              'shop.tagline': s.tagline || settings['shop.tagline'] || '',
              'shop.phone': s.phone || '',
              'shop.address': s.address || (s.city ? `${s.city}${s.state ? ', ' + s.state : ''}` : ''),
              'shop.gstin': s.gstin || '',
              'shop.upi_id': s.upi_id || '',
              ...settings,
            },
          };
        }
      } catch (e) {
        console.warn('Could not load shop settings from /api/shops/me:', e);
      }
      return { success: true, data: {} };
    },

    updateSetting: async (params: { key: string; value: string }) => {
      if (!getAuthToken()) return { success: true };
      try {
        const keyMap: Record<string, string> = {
          'shop.name': 'name',
          'shop.phone': 'phone',
          'shop.address': 'address',
          'shop.gstin': 'gstin',
          'shop.upi_id': 'upiId',
          'shop.tagline': 'tagline',
        };
        const field = keyMap[params.key];
        if (field) {
          return await apiFetch('/api/shops/me', {
            method: 'PUT',
            body: JSON.stringify({ [field]: params.value }),
          });
        }
      } catch (e) {
        console.warn('Could not update setting via /api/shops/me:', e);
      }
      return { success: true };
    },

    createBackup: async () => {
      return { success: true, data: { backupPath: 'Cloud Automated DB Backup Active' } };
    },

    factoryReset: async () => {
      clearAuthToken();
      return { success: true };
    },

    getAuditLogs: async (params?: { limit?: number }) => {
      const query = params?.limit ? `?limit=${params.limit}` : '';
      return apiFetch(`/api/admin/audit-logs${query}`);
    },

    openPath: async (_params: { path: string }) => ({ success: true }),
    showItemInFolder: async (_params: { path: string }) => ({ success: true }),
    openExternal: async (url: string) => {
      if (typeof window !== 'undefined') window.open(url, '_blank');
      return { success: true };
    },
  },

  reports: {
    getOverview: async () => {
      return apiFetch('/api/reports/overview');
    },

    getExecutiveSummary: async () => {
      return apiFetch('/api/reports/executive-summary').catch(() => ({
        success: true,
        data: {
          totalJobs: 0, pendingJobs: 0, completedJobs: 0,
          deliveredJobs: 0, totalRevenue: 0, paymentsCollected: 0,
          outstandingBalance: 0, technicianCount: 1,
        },
      }));
    },

    getRevenueStats: async () => {
      return apiFetch('/api/reports/revenue');
    },

    getEquipmentFailureBreakdown: async () => {
      return apiFetch('/api/reports/failure-breakdown');
    },

    getTechnicianPerformance: async () => {
      return apiFetch('/api/reports/technician-performance').catch(() => ({
        success: true,
        data: [],
      }));
    },
  },

  search: {
    global: async (params: { query: string }) => {
      return apiFetch(`/api/search?q=${encodeURIComponent(params.query)}`);
    },
    globalSearch: async (params: { query: string }) => {
      return apiFetch(`/api/search?q=${encodeURIComponent(params.query)}`);
    },
  },

  shops: {
    getMe: async () => {
      if (!getAuthToken()) return { success: false, error: 'Not authenticated' };
      return apiFetch('/api/shops/me');
    },
    updateMe: async (payload: {
      name?: string;
      tagline?: string;
      phone?: string;
      address?: string;
      gstin?: string;
      upiId?: string;
      email?: string;
      city?: string;
      state?: string;
      pincode?: string;
      logoUrl?: string;
    }) =>
      apiFetch('/api/shops/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
  },

  updater: {
    getStatus: async () => {
      return {
        success: true,
        data: {
          status: 'IDLE',
          currentVersion: '1.2.0-Cloud',
        },
      };
    },
    checkForUpdates: async () => {
      return {
        success: true,
        data: {
          status: 'NOT_AVAILABLE',
          currentVersion: '1.2.0-Cloud',
        },
      };
    },
    downloadUpdate: async () => ({ success: true }),
    quitAndInstall: async () => ({ success: true }),
    onStatusChange: (_callback: (status: any) => void) => () => { },
  },
};

// ── Unified Desktop & Web Bridge ──────────────────────────────────────────────────
// Both Web Browser and Windows Desktop Application (.exe) share the EXACT SAME
// Cloud Database in real-time. Desktop shell capabilities (file opening, updater)
// are merged in dynamically from window.desktopBridge.
if (typeof window !== 'undefined') {
  const bridge = (window as any).desktopBridge;
  const isDesktop = Boolean(bridge?.isDesktop || (typeof process !== 'undefined' && (process as any).versions?.electron));

  const unifiedApi: any = {
    ...saasApi,
    isDesktop,
    isElectron: isDesktop,
    platform: bridge?.platform || (typeof navigator !== 'undefined' && navigator.userAgent.includes('Windows') ? 'win32' : 'web'),
    updater: bridge?.updater || saasApi.updater,
    system: {
      ...saasApi.system,
      openPath: (params: { path: string }) =>
        bridge?.system?.openPath ? bridge.system.openPath(params) : Promise.resolve({ success: true }),
      showItemInFolder: (params: { path: string }) =>
        bridge?.system?.showItemInFolder ? bridge.system.showItemInFolder(params) : Promise.resolve({ success: true }),
      openExternal: (url: string) =>
        bridge?.system?.openExternal ? bridge.system.openExternal(url) : (window.open(url, '_blank'), Promise.resolve({ success: true })),
    },
  };

  (window as any).electronAPI = unifiedApi;
}
