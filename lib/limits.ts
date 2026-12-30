export const MB = 1024 * 1024;
export const MAX_FILE = 10 * MB;
export const MAX_LIBRARY = 50 * MB;
export const PART = 900 * 1024; // sent as hex, so twice this must stay under the database's 2 MB
export const MAX_TEXT = 1_500_000;

/** The file types Mitra keeps, by extension. */
export const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};
export const extension = (name: string) => name.split(".").pop()!.toLowerCase();
export const TAG_COLOURS = ["#f6b3cd", "#a9e3dd", "#ffe08a", "#c9c3f5", "#ffc2a8", "#c5e3a4"];
export const size = (bytes: number) => (bytes < MB ? `${Math.ceil(bytes / 1024)} KB` : `${Math.round((bytes / MB) * 10) / 10} MB`);
/** Two tag names are the same tag when these match. The database only ignores capitals from A to Z, so this does too. */
export const tagKey = (name: string) => name.replace(/[A-Z]/g, (c) => c.toLowerCase());
