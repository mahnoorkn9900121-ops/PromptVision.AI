// Centralized API client holding auth Bearer token in JS memory (never in localStorage)

let authTokenInMemory: string | null = null;

export function setAuthToken(token: string | null) {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (authTokenInMemory) {
    headers['Authorization'] = `Bearer ${authTokenInMemory}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const errMsg = typeof data === 'object' && data?.error ? data.error : `Request failed (${res.status})`;
    const errCode = typeof data === 'object' ? data?.code : undefined;
    throw new ApiRequestError(errMsg, res.status, errCode);
  }

  return data as T;
}

export async function fetchPrivateImageBlobUrl(imageUrl: string): Promise<string> {
  if (!imageUrl.startsWith('/api/images/')) {
    return imageUrl;
  }
  const headers: Record<string, string> = {};
  if (authTokenInMemory) {
    headers['Authorization'] = `Bearer ${authTokenInMemory}`;
  }
  const res = await fetch(imageUrl, { headers });
  if (!res.ok) {
    throw new Error('Failed to load private image');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// Client-side non-destructive preview thumbnail generator (keeps original File/data intact for upload)
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}
