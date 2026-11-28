export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  rawText: string;
  isNonJsonError: boolean;
}

export async function safeParseResponse<T = Record<string, unknown>>(
  res: Response
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      rawText: '',
      isNonJsonError: true,
    };
  }

  if (!rawText.trim()) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      rawText: '',
      isNonJsonError: !res.ok,
    };
  }

  try {
    const parsed = JSON.parse(rawText) as T;
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      rawText,
      isNonJsonError: false,
    };
  } catch {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      rawText,
      isNonJsonError: true,
    };
  }
}

export function extractErrorMessage(
  result: SafeJsonResult<{ error?: string }>,
  fallback: string
): string {
  if (result.data && typeof result.data.error === 'string' && result.data.error.trim()) {
    return result.data.error;
  }
  if (result.isNonJsonError) {
    if (result.status === 404 || result.rawText.includes('The page could not be found')) {
      return 'Không thể kết nối đến máy chủ xác thực (404).';
    }
    if (result.status >= 500) {
      return 'Máy chủ đang tạm bận hoặc đang khởi động lại. Vui lòng thử lại sau vài giây.';
    }
  }
  return fallback;
}
