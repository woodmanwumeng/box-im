import { ElMessage } from 'element-plus';

export interface PendingImage {
  id: string;
  name: string;
  dataUri: string;
  size: number;
}

export interface PendingFile {
  id: string;
  name: string;
  size: number;
  base64: string;
  mimeType: string;
}

export interface ImageAttachmentPayload {
  data: string;
}

export interface FileUploadPayload {
  data: string;
  file_name: string;
  file_size: number;
}

const MAX_IMAGES = 5;
const MAX_FILES = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

let seq = 0;
const nextId = () => `att-${Date.now()}-${++seq}`;

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const readAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });

export const addFilesToPending = async (
  rawFiles: FileList | File[],
  images: PendingImage[],
  files: PendingFile[]
): Promise<void> => {
  const list = Array.from(rawFiles);
  for (const file of list) {
    // SVG 本质是 XML 矢量文本，VLM 不支持 image/svg+xml，统一按文本文件附件处理
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    const isImg = !isSvg && (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name));
    if (isImg) {
      if (images.length >= MAX_IMAGES) {
        ElMessage.warning(`单次最多附加 ${MAX_IMAGES} 张图片`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        ElMessage.warning(`图片「${file.name || '截图'}」超过 10MB 限制`);
        continue;
      }
      const dataUri = await readAsDataUrl(file);
      images.push({
        id: nextId(),
        name: file.name || `截图-${images.length + 1}.png`,
        dataUri,
        size: file.size
      });
    } else {
      if (files.length >= MAX_FILES) {
        ElMessage.warning(`单次最多上传 ${MAX_FILES} 个文件`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        ElMessage.warning(`文件「${file.name}」超过 20MB 限制`);
        continue;
      }
      const dataUri = await readAsDataUrl(file);
      const comma = dataUri.indexOf(',');
      const base64 = comma >= 0 ? dataUri.slice(comma + 1) : dataUri;
      files.push({
        id: nextId(),
        name: file.name,
        size: file.size,
        base64,
        mimeType: file.type || 'application/octet-stream'
      });
    }
  }
};

export const handleClipboardPaste = async (
  e: ClipboardEvent,
  images: PendingImage[],
  files: PendingFile[]
): Promise<boolean> => {
  const items = e.clipboardData?.items;
  if (!items || !items.length) return false;
  const picked: File[] = [];
  for (const item of Array.from(items)) {
    if (item.kind === 'file') {
      const f = item.getAsFile();
      if (f) picked.push(f);
    }
  }
  if (!picked.length) return false;
  e.preventDefault();
  await addFilesToPending(picked, images, files);
  return true;
};

export const toAttachmentPayloads = (images: PendingImage[], files: PendingFile[]) => ({
  images: images.length ? images.map((i): ImageAttachmentPayload => ({ data: i.dataUri })) : undefined,
  attachment_uploads: files.length
    ? files.map((f): FileUploadPayload => ({ data: f.base64, file_name: f.name, file_size: f.size }))
    : undefined
});

export const formatAttachmentSummary = (images: PendingImage[], files: PendingFile[], query: string): string => {
  const parts: string[] = [];
  if (images.length) parts.push(`[图片×${images.length}]`);
  for (const f of files) {
    parts.push(`[附件: ${f.name}]`);
  }
  const prefix = parts.join(' ');
  const q = query.trim();
  if (!prefix) return q;
  return q ? `${prefix}\n${q}` : prefix;
};
