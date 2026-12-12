/** Hosted URLs from the API are shown as links: keep only well-formed https URLs, else "". */
export function httpsUrl(value: string): string {
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}
