// Đường dẫn tài nguyên tương đối với nơi đặt ứng dụng (chạy được ở tên miền gốc hoặc thư mục con)
// Gói app/chunk nằm trong assets/, nên gốc ứng dụng là thư mục cha.
// Bản offline một tệp (mở bằng file://) không có thư mục tài nguyên.
declare const __OFFLINE_FILE__: boolean;
export const OFFLINE_FILE = typeof __OFFLINE_FILE__ !== 'undefined' && __OFFLINE_FILE__;
export const asset = (p: string) => OFFLINE_FILE ? new URL(p.replace(/^\//, ''), document.baseURI).href : new URL('../' + p.replace(/^\//, ''), import.meta.url).href;
