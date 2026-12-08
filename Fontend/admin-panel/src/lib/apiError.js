// RTK Query hands the component the raw server payload. The API answers with
// RFC 7807 ProblemDetails, so `detail` exists for business errors, but it is
// missing for model-validation (400) and authorization (401/403) failures, and
// for proxy/network failures there is no JSON at all. Those cases used to be
// reported as a generic "save failed" with no hint about the real cause, so the
// status, title and validation errors are folded into the message.
function serverMessage(data) {
  if (!data) return ''
  if (typeof data === 'string') return data.trim().slice(0, 300)
  return data.detail || data.title || data.message || ''
}

function validationMessage(data) {
  if (!data || typeof data !== 'object' || !data.errors) return ''
  return Object.entries(data.errors)
    .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join('، ') : messages}`)
    .join(' | ')
}

export function describeApiError(error, fallback) {
  const parts = [fallback]
  if (error?.status) parts.push(`(HTTP ${error.status})`)

  const message = serverMessage(error?.data)
  if (message) parts.push(`— ${message}`)

  const validation = validationMessage(error?.data)
  if (validation) parts.push(`— ${validation}`)

  if (!message && !validation && error?.status === 'FETCH_ERROR') {
    parts.push('— ارتباط با سرور برقرار نشد؛ آیا بک‌اند در حال اجراست و آدرس پروکسی درست است؟')
  }

  return parts.join(' ')
}

// Full request/response detail for the browser console: open DevTools while
// reproducing the problem to see exactly what was sent and what came back.
export function logApiError(scope, error, context = {}) {
  console.error(`[${scope}] درخواست ناموفق بود — ${context.method ?? ''} ${context.url ?? ''}`.trim(), {
    status: error?.status,
    statusText: error?.statusText,
    requestBody: context.body,
    response: error?.data,
    networkError: error?.error,
  })
}
