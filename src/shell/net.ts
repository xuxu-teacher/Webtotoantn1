/** Lỗi do mạng / máy chủ tạm thời (khác với lỗi nghiệp vụ như "Không có phòng thi…") */
export const isNetworkError = (m: string) => /mất kết nối|failed to fetch|networkerror|network request|load failed|fetch failed|timeout|timed out|gateway|service unavailable|aborted|^5\d\d/i.test(m)

export const NET_MSG = 'Mất kết nối với máy chủ — kiểm tra Wi-Fi/4G rồi thử lại.'

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Thử lại vài lần khi lỗi mạng; lỗi nghiệp vụ thì báo ngay */
export async function retryNet<T>(fn: () => Promise<T>, times = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (e) {
      if (i >= times - 1 || !isNetworkError((e as Error).message)) throw e
      await wait(700 * (i + 1))
    }
  }
}

/** Chép vào bộ nhớ tạm, có cách dự phòng cho trình duyệt cũ / trình duyệt trong Zalo */
export async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s)
    return true
  } catch {
    const t = document.createElement('textarea')
    t.value = s
    t.style.cssText = 'position:fixed;opacity:0'
    document.body.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}
